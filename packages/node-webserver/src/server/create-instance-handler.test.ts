import { EventEmitter } from 'events';
import { Agent } from 'http';
import { middleware } from '@koeroesi86/node-worker-express';
import type { WorkerBudget } from '@koeroesi86/node-worker-express';
import { createLambdaStats } from '@koeroesi86/node-lambda-invoke';
import { lambda as lambdaMiddleware, sharedChild } from '../middlewares';
import createInstanceHandler from './create-instance-handler';
import createMockLogger from '../observability/mock-logger.test-helper';
import { retireAgent } from '../proxy';
import type { Request, Response } from 'express';
import type { LoadedInstance, ServerConfig, ServerRuntime } from '../types';

// the child process and the proxy are started by the middleware, one that leaves the request open is enough here
jest.mock('../middlewares/proxy', () => ({ __esModule: true, default: jest.fn(() => jest.fn()) }));
// in a front the primary starts the application
jest.mock('../middlewares/shared-child', () => ({ __esModule: true, default: jest.fn(() => ({ handler: jest.fn(), close: jest.fn(), pid: () => 4321 })) }));
// the agent of a target is checked by the test of the target store
jest.mock('../proxy/retire-agent', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../middlewares/lambda', () => ({
  __esModule: true,
  default: jest.fn(() => Object.assign(jest.fn(), { close: jest.fn(), flushOutput: jest.fn() })),
}));
jest.mock('@koeroesi86/node-worker-express', () => ({
  middleware: jest.fn(() => Object.assign(jest.fn(), { close: jest.fn(async () => {}), flushOutput: jest.fn() })),
}));

describe('createInstanceHandler', () => {
  const logger = createMockLogger();

  const child = (): { instance: ServerConfig; runtime: ServerRuntime } => ({
    instance: { hostname: 'child.localhost', protocol: 'http', type: 'child' },
    runtime: {
      child: Object.assign(new EventEmitter(), { kill: jest.fn() }) as unknown as ServerRuntime['child'],
      proxy: { close: jest.fn() } as unknown as ServerRuntime['proxy'],
    },
  });

  it('stops a child server once it answered its requests', async () => {
    const { instance, runtime } = child();
    const { handler, close } = createInstanceHandler(instance, runtime, { logger });
    const response = new EventEmitter() as unknown as Response;
    handler({} as Request, response, jest.fn());
    const closed = jest.fn();

    close(60000).then(closed);
    await new Promise((resolve) => setImmediate(resolve));
    expect(runtime.child?.kill).not.toHaveBeenCalled();
    response.emit('close');
    await new Promise((resolve) => setImmediate(resolve));

    expect(runtime.child?.kill).toHaveBeenCalledWith('SIGTERM');
    expect(runtime.proxy?.close).toHaveBeenCalled();
    expect(closed).toHaveBeenCalled();
  });

  it('has the primary start the application of a child server in a front, and releases it', async () => {
    const { instance } = child();
    const sharedApps = { claim: jest.fn(), start: jest.fn(), release: jest.fn(), pid: jest.fn() };
    const runtime: ServerRuntime = {};
    const portLookup = { from: 1, to: 2, address: 'localhost' };

    const { close } = createInstanceHandler(instance, runtime, { logger, sharedApps, fingerprint: 'one', configuration: { portLookup } });
    await close(0);

    expect(sharedChild).toHaveBeenCalledWith(instance, { apps: sharedApps, fingerprint: 'one', portLookup, logger });
    expect(jest.mocked(sharedChild).mock.results[0].value.close).toHaveBeenCalled();
    // for the stats
    expect(runtime.appPid?.()).toBe(4321);
  });

  it('tells a worker server which variables its workers do not get, also ones named later', () => {
    const hiddenEnv = new Set<string>();
    createInstanceHandler({ hostname: 'worker.localhost', protocol: 'http', type: 'worker', options: { root: '/' } }, {}, { logger, hiddenEnv });
    hiddenEnv.add('LATER_TOKEN');

    const [[{ omitEnv }]] = jest.mocked(middleware).mock.calls.slice(-1);

    expect(Array.from(omitEnv?.() ?? [])).toEqual(['LATER_TOKEN']);
    // the other tests look at the first call
    jest.mocked(middleware).mockClear();
  });

  it('leaves the waiting for the requests of a worker server to its pool', async () => {
    const { close } = createInstanceHandler({ hostname: 'worker.localhost', protocol: 'http', type: 'worker', options: { root: '/' } }, {}, { logger });

    await close(1000);

    expect(jest.mocked(middleware).mock.results[0].value.close).toHaveBeenCalledWith(1000);
  });

  it.each([
    ['worker', () => jest.mocked(middleware).mock.results[0].value, { options: { root: '/' } }],
    ['lambda', () => jest.mocked(lambdaMiddleware).mock.results[0].value, { lambdaOptions: { lambda: '/a.js' } }],
  ] as const)('gives the runtime of a %s server what logs the lines its processes wrote without a line break', (type, made, config) => {
    jest.mocked(middleware).mockClear();
    jest.mocked(lambdaMiddleware).mockClear();
    const runtime: ServerRuntime = {};

    createInstanceHandler({ hostname: `${type}.localhost`, protocol: 'http', type, ...config }, runtime, { logger });
    runtime.flushWorkerOutput?.();

    expect(made().flushOutput).toHaveBeenCalledTimes(1);
  });

  describe('the output of the workers', () => {
    const start = (options: Partial<NonNullable<ServerConfig['options']>> = {}) => {
      jest.mocked(middleware).mockClear();
      createInstanceHandler({ hostname: 'worker.localhost', protocol: 'http', type: 'worker', options: { root: '/', ...options } }, {}, { logger });
      return jest.mocked(middleware).mock.calls[0][0];
    };

    beforeEach(() => {
      jest.mocked(logger.info).mockClear();
      jest.mocked(logger.error).mockClear();
      logger.isEnabled.mockImplementation(() => true);
    });

    it('is logged line by line with the time and the host in front, stderr as an error', () => {
      const options = start();

      options.onStdoutLine?.('out');
      options.onStderrLine?.('    at worker.js:1');

      expect(logger.info.mock.calls).toEqual([[expect.stringMatching(/^\[[\d :.-]+\] \[worker\.localhost\] out$/)]]);
      expect(logger.error.mock.calls).toEqual([[expect.stringMatching(/^\[[\d :.-]+\] \[worker\.localhost\]     at worker\.js:1$/)]]);
    });

    it('is still handed to the callbacks of the options, in pieces as it is read and line by line', () => {
      const callbacks = { onStdout: jest.fn(), onStderr: jest.fn(), onStdoutLine: jest.fn(), onStderrLine: jest.fn() };
      const options = start(callbacks);

      options.onStdout?.(Buffer.from('out\n'));
      options.onStderr?.(Buffer.from('err\n'));
      options.onStdoutLine?.('out');
      options.onStderrLine?.('err');

      expect(callbacks.onStdout).toHaveBeenCalledWith(Buffer.from('out\n'));
      expect(callbacks.onStderr).toHaveBeenCalledWith(Buffer.from('err\n'));
      expect(callbacks.onStdoutLine).toHaveBeenCalledWith('out');
      expect(callbacks.onStderrLine).toHaveBeenCalledWith('err');
      // the pieces are not logged, only the lines
      expect(logger.info).toHaveBeenCalledTimes(1);
      expect(logger.error).toHaveBeenCalledTimes(1);
    });

    it('is read without building lines for a level that is off', () => {
      logger.isEnabled.mockImplementation(() => false);

      const options = start();

      expect([options.onStdoutLine, options.onStderrLine]).toEqual([undefined, undefined]);
      expect([options.onStdout, options.onStderr]).toEqual([expect.any(Function), expect.any(Function)]);
    });

    it('is handed to the line callbacks of the options for a level that is off too, without logging it', () => {
      logger.isEnabled.mockImplementation(() => false);
      const onStdoutLine = jest.fn();

      start({ onStdoutLine }).onStdoutLine?.('out');

      expect(onStdoutLine).toHaveBeenCalledWith('out');
      expect(logger.info).not.toHaveBeenCalled();
    });
  });

  it('hands every worker server the same budget, so that their workers count together', () => {
    const workerBudget: WorkerBudget = {
      limit: 2,
      join: jest.fn(),
      leave: jest.fn(),
      hasRoom: jest.fn(),
      findIdleWorker: jest.fn(),
      wakeUp: jest.fn(),
      getStats: jest.fn(),
      close: jest.fn(),
    };
    jest.mocked(middleware).mockClear();

    ['one.localhost', 'two.localhost'].forEach((hostname) =>
      createInstanceHandler({ hostname, protocol: 'http', type: 'worker', options: { root: '/' } }, {}, { logger, workerBudget })
    );

    expect(jest.mocked(middleware).mock.calls.map(([options]) => options.workerBudget)).toEqual([workerBudget, workerBudget]);
  });

  it('hands every lambda server the same stats registry, so that their lambdas count together', () => {
    const lambdaStats = createLambdaStats();
    jest.mocked(lambdaMiddleware).mockClear();

    ['one.localhost', 'two.localhost'].forEach((hostname) =>
      createInstanceHandler({ hostname, protocol: 'http', type: 'lambda', lambdaOptions: { lambda: '/a.js' } }, {}, { logger, lambdaStats })
    );

    expect(jest.mocked(lambdaMiddleware).mock.calls.map(([, , stats]) => stats)).toEqual([lambdaStats, lambdaStats]);
  });

  describe('a proxy server', () => {
    const proxy = (hostname = 'proxy.localhost'): ServerConfig => ({
      hostname,
      protocol: 'https',
      type: 'proxy',
      proxyOptions: { dynamic: { token: 'secret-token' } },
    });
    /** a running proxy server that a service registered its target with */
    const register = (instance: ServerConfig): LoadedInstance => ({
      source: 'proxy.js',
      instance,
      runtime: {},
      files: [],
      handler: jest.fn(),
      close: jest.fn(),
      registeredTarget: () => ({ url: new URL('http://203.0.113.7:8080'), agent: new Agent(), setAt: 1 }),
    });

    it('keeps the target that was registered with the server it replaces', () => {
      const previous = register(proxy());

      const { registeredTarget } = createInstanceHandler(proxy(), {}, { logger, previous });

      expect(registeredTarget?.()).toMatchObject({ url: new URL('http://203.0.113.7:8080'), setAt: 1 });
    });

    it('does not take the target of a server of another host', () => {
      const previous = register(proxy('other.localhost'));

      expect(createInstanceHandler(proxy(), {}, { logger, previous }).registeredTarget?.()).toBeUndefined();
    });

    it('closes the connections to its target once their requests are answered', async () => {
      const previous = register(proxy());
      const { registeredTarget, close } = createInstanceHandler(proxy(), {}, { logger, previous });
      const agent = registeredTarget?.()?.agent;

      await close(1000);

      expect(retireAgent).toHaveBeenCalledWith(agent);
    });
  });
});
