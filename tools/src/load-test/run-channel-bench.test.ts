import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { connectBenchChild } from './connect-bench-child';
import { runChannelBench } from './run-channel-bench';

jest.mock('node:child_process');
jest.mock('./connect-bench-child');

describe('runChannelBench', () => {
  let sent: Array<Buffer | undefined>;
  let child: EventEmitter & { kill: jest.Mock };

  beforeEach(() => {
    sent = [];
    jest.mocked(spawn).mockReset();
    // the child ends after it was told to, not before the bench waits for it
    child = Object.assign(new EventEmitter(), { kill: jest.fn(() => void Promise.resolve().then(() => child.emit('close'))) });
    jest.mocked(spawn).mockReturnValue(child as never);
    // the echo of the child comes right after the message
    jest.mocked(connectBenchChild).mockImplementation((_child, _mode, answered) => (requestId, body) => {
      sent.push(body);
      Promise.resolve().then(() => answered({ requestId }));
      return true;
    });
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'hrtime'] });
  });

  afterEach(() => jest.useRealTimers());

  const run = async (...args: Parameters<typeof runChannelBench>) => {
    const results = runChannelBench(...args);
    // the wait for the child to be up
    await jest.advanceTimersByTimeAsync(300);
    return results;
  };

  it('measures every case after a warm up, with the number of messages that the scale gives, and stops the child', async () => {
    const results = await run('socket', 0.5, [
      { name: 'small', messages: 10, inFlight: 2, bodySize: 0 },
      { name: 'big', messages: 5, inFlight: 1, bodySize: 8 },
    ]);

    expect(results.map(({ name }) => name)).toEqual(['small', 'big']);
    // 5000 of the warm up at half the scale, then 5 and 3 (2.5 rounds up)
    expect(sent).toHaveLength(2500 + 5 + 3);
    expect(sent.slice(2500, 2505).every((body) => body === undefined)).toBe(true);
    expect(sent.slice(2505).every((body) => body?.length === 8)).toBe(true);
    expect(results[1].bodyMegabytesPerSecond).toBeGreaterThan(0);
    expect(results[0].bodyMegabytesPerSecond).toBe(0);
    expect(results[0].messagesPerSecond).toBeGreaterThan(0);
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it('sends at least one message of a case and one of the warm up, however small the scale', async () => {
    const results = await run('ipc', 0.00001, [{ name: 'tiny', messages: 3, inFlight: 1, bodySize: 0 }]);

    expect(results).toHaveLength(1);
    expect(sent).toHaveLength(1 + 1);
  });

  it('starts the child with the mode and the pipe that fits it', async () => {
    await run('ipc', 0.00001, []);
    await run('socket', 0.00001, []);

    expect(jest.mocked(spawn).mock.calls.map(([, args, options]) => [args?.[1], options?.stdio?.[3]])).toEqual([
      ['ipc', 'ipc'],
      ['socket', 'overlapped'],
    ]);
  });

  it('stops the child also when the bench fails', async () => {
    jest.mocked(connectBenchChild).mockImplementation(() => () => {
      throw new Error('the channel is broken');
    });

    const failing = expect(runChannelBench('socket', 1)).rejects.toThrow('the channel is broken');
    await jest.advanceTimersByTimeAsync(300);

    await failing;
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it('works out the figures of a case per message and per second from the time and the processor time it took', async () => {
    // two seconds for the four messages of the case, in which two travel at a time, and 1.5 ms of processor time
    jest.spyOn(process.hrtime, 'bigint').mockReturnValueOnce(0n).mockReturnValueOnce(2_000_000_000n);
    jest.spyOn(process, 'cpuUsage').mockReturnValue({ user: 1000, system: 500 });

    const [result] = await run('socket', 1, [{ name: 'timed', messages: 4, inFlight: 2, bodySize: 1000 }]);
    jest.restoreAllMocks();

    expect(result).toEqual({
      name: 'timed',
      messagesPerSecond: 2,
      bodyMegabytesPerSecond: 0.002,
      parentCpuMicroseconds: 375,
      latencyMicroseconds: 1_000_000,
    });
  });

  it('returns once the child is gone, not when it was told to go', async () => {
    let gone = false;
    child.kill = jest.fn(() => {
      setImmediate(() => {
        gone = true;
        child.emit('close');
      });
    });

    await run('socket', 0.00001, []);

    expect(gone).toBe(true);
  });
});
