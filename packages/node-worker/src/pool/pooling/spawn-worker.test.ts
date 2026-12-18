import spawnWorker from './spawn-worker';
import { encodeMessage } from '../channel';
import type { WorkerOutputEvent } from '../types';

jest.mock('../../index', () => {
  const { EventEmitter } = require('events');
  const { Duplex } = require('stream');

  class FakeWorker {
    static instances: FakeWorker[] = [];
    static noChannel = false;
    readonly socket = new Duplex({ read() {}, write: (_chunk: Buffer, _encoding: string, callback: () => void) => callback() });
    readonly instance = {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
      on: jest.fn(),
      stdio: [null, null, null, FakeWorker.noChannel ? null : this.socket] as unknown[],
    };
    readonly terminate = jest.fn();

    constructor(
      readonly command: string[],
      readonly options: { cwd?: string }
    ) {
      FakeWorker.instances.push(this);
    }
  }

  return { __esModule: true, default: FakeWorker };
});

const FakeWorker = jest.requireMock('../../index').default;

describe('spawnWorker', () => {
  beforeEach(() => {
    FakeWorker.instances.length = 0;
    FakeWorker.noChannel = false;
  });

  it('starts the command it is given', () => {
    spawnWorker({ workerPath: '/root/a.js', command: ['node', 'runner.js', '/root/a.js'], options: {}, onMessage: jest.fn() });

    expect(FakeWorker.instances[0].command).toEqual(['node', 'runner.js', '/root/a.js']);
  });

  it('gives the worker the stdio layout with the socket pair and the IPC channel, over the given options', () => {
    spawnWorker({ workerPath: '/root/a.js', command: [], options: { cwd: '/root', stdio: 'inherit' }, onMessage: jest.fn() });

    expect(FakeWorker.instances[0].options).toEqual({ cwd: '/root', stdio: ['pipe', 'pipe', 'pipe', 'overlapped', 'ipc'] });
  });

  it('builds the options only when they are a function, at spawn', () => {
    const options = jest.fn(() => ({ cwd: '/made' }));

    spawnWorker({ workerPath: '/root/a.js', command: [], options, onMessage: jest.fn() });

    expect([options.mock.calls.length, FakeWorker.instances[0].options.cwd]).toEqual([1, '/made']);
  });

  it('hands the messages of the worker to onMessage, with the worker they came from', async () => {
    const message = { requestId: 'r' } as never as WorkerOutputEvent;
    const received = new Promise<unknown[]>((resolve) =>
      spawnWorker({ workerPath: '/root/a.js', command: [], options: {}, onMessage: (...args) => resolve(args) })
    );

    FakeWorker.instances[0].socket.push(Buffer.concat(encodeMessage(message)));

    await expect(received).resolves.toEqual([message, FakeWorker.instances[0]]);
  });

  it('writes to the socket of the worker through the channel it returns', () => {
    const { channel } = spawnWorker({ workerPath: '/root/a.js', command: [], options: {}, onMessage: jest.fn() });
    const write = jest.spyOn(FakeWorker.instances[0].socket, 'write');

    const sent = channel.send({ requestId: 'r' } as never);

    expect([sent, write.mock.calls.length > 0]).toEqual([true, true]);
  });

  it('attaches the output listeners to stdout and stderr', () => {
    const onStdout = jest.fn();
    const onStderr = jest.fn();
    spawnWorker({ workerPath: '/root/a.js', command: [], options: {}, onMessage: jest.fn(), onStdout, onStderr });
    const { stdout, stderr } = FakeWorker.instances[0].instance;

    stdout.emit('data', Buffer.from('out'));
    stderr.emit('data', Buffer.from('err'));

    expect([onStdout.mock.calls, onStderr.mock.calls]).toEqual([[[Buffer.from('out')]], [[Buffer.from('err')]]]);
  });

  it('hands over the lines that wait for their line break of both streams when asked to, and once only', () => {
    const onStdoutLine = jest.fn();
    const onStderrLine = jest.fn();
    const { flushOutput } = spawnWorker({ workerPath: '/root/a.js', command: [], options: {}, onMessage: jest.fn(), onStdoutLine, onStderrLine });
    const { stdout, stderr } = FakeWorker.instances[0].instance;

    stdout.emit('data', Buffer.from('one\nlast words'));
    stderr.emit('data', Buffer.from('broken'));
    flushOutput();
    flushOutput();

    // before the output ends, which would hand over the line that waits as well
    expect([onStdoutLine.mock.calls, onStderrLine.mock.calls]).toEqual([[['one'], ['last words']], [['broken']]]);

    stdout.emit('end');
    stderr.emit('end');

    expect([onStdoutLine.mock.calls, onStderrLine.mock.calls]).toEqual([[['one'], ['last words']], [['broken']]]);
  });

  it('has nothing to hand over for an output that is not read line by line', () => {
    const { flushOutput } = spawnWorker({ workerPath: '/root/a.js', command: [], options: {}, onMessage: jest.fn(), onStdout: jest.fn() });

    expect(flushOutput).not.toThrow();
  });

  it('hands over what the worker writes line by line, each stream with lines of its own, up to what ends without a line break', () => {
    const onStdoutLine = jest.fn();
    const onStderrLine = jest.fn();
    spawnWorker({ workerPath: '/root/a.js', command: [], options: {}, onMessage: jest.fn(), onStdoutLine, onStderrLine });
    const { stdout, stderr } = FakeWorker.instances[0].instance;

    stdout.emit('data', Buffer.from('one\ntw'));
    stderr.emit('data', Buffer.from('bro'));
    stdout.emit('data', Buffer.from('o\nlast'));
    stderr.emit('data', Buffer.from('ken\n'));
    stdout.emit('end');

    expect([onStdoutLine.mock.calls, onStderrLine.mock.calls]).toEqual([[['one'], ['two'], ['last']], [['broken']]]);
  });

  it('hands the pieces to one listener and the lines to the other when both are given', () => {
    const onStdout = jest.fn();
    const onStdoutLine = jest.fn();
    spawnWorker({ workerPath: '/root/a.js', command: [], options: {}, onMessage: jest.fn(), onStdout, onStdoutLine });

    FakeWorker.instances[0].instance.stdout.emit('data', Buffer.from('a\nb\n'));

    expect([onStdout.mock.calls, onStdoutLine.mock.calls]).toEqual([[[Buffer.from('a\nb\n')]], [['a'], ['b']]]);
  });

  it('attaches no output listener when none is given', () => {
    spawnWorker({ workerPath: '/root/a.js', command: [], options: {}, onMessage: jest.fn() });
    const { stdout, stderr } = FakeWorker.instances[0].instance;

    expect([stdout.listenerCount('data'), stderr.listenerCount('data')]).toEqual([0, 0]);
  });

  it('terminates the worker and throws when it has no channel', () => {
    FakeWorker.noChannel = true;

    expect(() => spawnWorker({ workerPath: '/root/a.js', command: [], options: {}, onMessage: jest.fn() })).toThrow('The worker /root/a.js has no channel.');
    expect(FakeWorker.instances[0].terminate).toHaveBeenCalled();
  });
});
