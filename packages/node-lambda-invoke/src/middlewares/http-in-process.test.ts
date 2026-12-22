import { EventEmitter } from 'events';
import type { IncomingMessage, ServerResponse } from 'http';
import { RequestBodyTooLargeError } from '../classes';
import { DEFAULT_TIMEOUT } from '../constants';
import { createWorkerRequestEvent } from '../event';
import { answerFailure, answerOutcome, createLabelledLogger, createLambdaPool, createLambdaStatsSource, invokeLambda } from '../lambda';
import { sweepWorkerFolders } from '@koeroesi86/node-worker/pool';
import type { LambdaStats, LambdaStatsSource } from '../types';
import createHttpMiddleware from './http';

// `http.test.ts` runs the middleware in a build of its own, with real lambdas, where this file cannot be measured: here the pool is mocked and the flow of one request is
jest.mock('../lambda');
jest.mock('@koeroesi86/node-worker/pool', () => ({ ...jest.requireActual('@koeroesi86/node-worker/pool'), sweepWorkerFolders: jest.fn() }));
jest.mock('../event');

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('httpMiddleware, in this process', () => {
  const source = { lambdaPath: 'source' } as LambdaStatsSource;
  let lease: { ready: jest.Mock; release: jest.Mock };
  let pool: { acquire: jest.Mock; dispose: jest.Mock };
  let log: jest.Mock;
  let stats: LambdaStats;
  let response: EventEmitter & { writableFinished: boolean };

  const request = (headers: IncomingMessage['headers'] = {}) => ({ headers }) as IncomingMessage;
  const create = (options: Partial<Parameters<typeof createHttpMiddleware>[0]> = {}) =>
    createHttpMiddleware({ lambdaPath: '/lambda.js', stats, logger: jest.fn(), ...options });
  const asResponse = () => response as unknown as ServerResponse;

  beforeEach(() => {
    jest.resetAllMocks();
    lease = { ready: jest.fn().mockResolvedValue(undefined), release: jest.fn() };
    pool = { acquire: jest.fn().mockResolvedValue(lease), dispose: jest.fn().mockResolvedValue(undefined) };
    stats = { add: jest.fn(), remove: jest.fn(), getStats: jest.fn() };
    response = Object.assign(new EventEmitter(), { writableFinished: false });
    log = jest.fn();
    jest.mocked(createLabelledLogger).mockReturnValue(log);
    jest.mocked(createLambdaPool).mockReturnValue(pool as never);
    jest.mocked(createLambdaStatsSource).mockReturnValue(source);
    jest.mocked(createWorkerRequestEvent).mockReturnValue({ event: true } as never);
    jest.mocked(invokeLambda).mockResolvedValue({ outcome: true } as never);
  });

  it('lists its lambdas for the stats and sweeps the folders of lambdas that an earlier process left', () => {
    create();

    expect(sweepWorkerFolders).toHaveBeenCalledTimes(1);
    expect(sweepWorkerFolders).toHaveBeenCalledWith('node-lambda-');
    expect(stats.add).toHaveBeenCalledWith(source);
  });

  it('logs the request with the label of its lambda', () => {
    const logger = jest.fn();
    create({ logger, label: 'api' }).handle(request(), asResponse());

    expect(createLabelledLogger).toHaveBeenCalledWith(logger, 'api');
    expect(log).toHaveBeenCalledWith('Invoking lambda', '/lambda.js#handler');
  });

  it('answers a request with what its lambda said, and gives the lambda back', async () => {
    const incoming = request();
    create({ limit: 3, timeout: 5000 }).handle(incoming, asResponse(), { id: '7' });
    await flush();

    expect(pool.acquire).toHaveBeenCalledWith('/lambda.js', {}, 3, expect.any(AbortSignal));
    expect(createWorkerRequestEvent).toHaveBeenCalledWith(expect.objectContaining({ request: incoming, pathParameters: { id: '7' } }));
    expect(invokeLambda).toHaveBeenCalledWith(expect.objectContaining({ lease, request: incoming, timeout: 5000, event: { event: true } }));
    expect(answerOutcome).toHaveBeenCalledWith({ outcome: { outcome: true }, request: incoming, response, lease });
    expect(lease.release).toHaveBeenCalledTimes(1);
    expect(answerFailure).not.toHaveBeenCalled();
  });

  it('answers a call as middleware without passing `next` or the path parameters on', async () => {
    create()(request(), asResponse(), jest.fn());
    await flush();

    expect(createWorkerRequestEvent).toHaveBeenCalledWith(expect.objectContaining({ pathParameters: undefined }));
  });

  it('keeps a limit of 0 from limiting the lambdas', async () => {
    create({ limit: 0 }).handle(request(), asResponse());
    await flush();

    expect(pool.acquire).toHaveBeenCalledWith('/lambda.js', {}, Number.MAX_SAFE_INTEGER, expect.any(AbortSignal));
  });

  it('refuses a body that its content length says is too large, before it takes a lambda', async () => {
    const incoming = request({ 'content-length': '11' });
    create({ limitRequestBody: 10 }).handle(incoming, asResponse());
    await flush();

    expect(pool.acquire).not.toHaveBeenCalled();
    expect(answerFailure).toHaveBeenCalledWith(expect.objectContaining({ error: expect.any(RequestBodyTooLargeError), request: incoming, response }));
  });

  it('lets a body through that is as large as the limit, and any when there is no limit', async () => {
    create({ limitRequestBody: 10 }).handle(request({ 'content-length': '10' }), asResponse());
    create({ limitRequestBody: 0 }).handle(request({ 'content-length': '99999999' }), asResponse());
    await flush();

    expect(pool.acquire).toHaveBeenCalledTimes(2);
    expect(answerFailure).not.toHaveBeenCalled();
  });

  it('gives the lambda back and answers the failure when the invocation fails', async () => {
    const error = new Error('the lambda broke');
    jest.mocked(invokeLambda).mockRejectedValue(error);
    create().handle(request(), asResponse());
    await flush();

    expect(lease.release).toHaveBeenCalledTimes(1);
    expect(answerOutcome).not.toHaveBeenCalled();
    expect(answerFailure).toHaveBeenCalledWith(expect.objectContaining({ error }));
  });

  it('answers the failure of a pool that gives no lambda, which there is nothing to give back of', async () => {
    const error = new Error('no lambda in time');
    pool.acquire.mockRejectedValue(error);
    create().handle(request(), asResponse());
    await flush();

    expect(lease.release).not.toHaveBeenCalled();
    expect(answerFailure).toHaveBeenCalledWith(expect.objectContaining({ error }));
  });

  it('leaves the line when the client goes away while it waits, and does not invoke a lambda for nobody', async () => {
    let signal: AbortSignal | undefined;
    pool.acquire.mockImplementation(async (_path: string, _options: unknown, _limit: number, abort: AbortSignal) => {
      signal = abort;
      response.emit('close');
      return lease;
    });
    create().handle(request(), asResponse());
    await flush();

    expect(signal?.aborted).toBe(true);
    expect(invokeLambda).not.toHaveBeenCalled();
    expect(lease.release).toHaveBeenCalledTimes(1);
  });

  it('does not count a response that was written to the end as a client that went away', async () => {
    let signal: AbortSignal | undefined;
    pool.acquire.mockImplementation(async (_path: string, _options: unknown, _limit: number, abort: AbortSignal) => {
      signal = abort;
      return lease;
    });
    // the response closes as the answer ends, while the request is still being handled
    jest.mocked(answerOutcome).mockImplementation(() => {
      response.writableFinished = true;
      response.emit('close');
    });
    create().handle(request(), asResponse());
    await flush();

    expect(signal?.aborted).toBe(false);
  });

  it('stops listening for the close of the response once the request is answered', async () => {
    create().handle(request(), asResponse());
    expect(response.listenerCount('close')).toBe(1);
    await flush();

    expect(response.listenerCount('close')).toBe(0);
  });

  it('gives the lambda the time that is left of its timeout as the deadline of the request', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
    create({ timeout: 5000 }).handle(request(), asResponse());
    await flush();
    now.mockRestore();

    expect(createWorkerRequestEvent).toHaveBeenCalledWith(expect.objectContaining({ deadline: 6000 }));
  });

  it('calls the handler `handler` unless told otherwise', () => {
    create();
    create({ handlerKey: 'main' });

    expect(jest.mocked(createLambdaPool).mock.calls.map(([{ handlerKey }]) => handlerKey)).toEqual(['handler', 'main']);
  });

  it('stops its lambdas once they answered when it is closed, and then leaves the stats', async () => {
    create().close();
    expect(pool.dispose).toHaveBeenCalledWith(DEFAULT_TIMEOUT);
    expect(stats.remove).not.toHaveBeenCalled();
    await flush();

    expect(stats.remove).toHaveBeenCalledWith(source);
  });
});
