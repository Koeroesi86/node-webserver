import os from 'os';
import { until } from './helpers/reloaded-folder';
import { startServer } from './helpers/start-server';
import type { RunningServer } from './helpers/start-server';

const itWithSignals = process.platform === 'win32' ? it.skip : it;
// a single core runs one front, whatever is asked for
const itWithFronts = process.platform === 'win32' || os.availableParallelism() < 2 ? it.skip : it;

/** asks the lambda and the worker of the fixtures for a line that does not end */
const askLambda = async (server: RunningServer) => expect((await server.get('lambda.localhost', '/unfinished')).status).toBe(201);
const askWorker = async (server: RunningServer) => expect((await server.get('worker.localhost', '/?unfinished=1')).status).toBe(200);

const killAndStop = async (server: RunningServer) => {
  if (!server.hasExited()) server.signalAll('SIGKILL');
  await server.stop();
};

/** the lines of the output of a front, or of a server that runs without fronts */
const linesOf = (server: RunningServer, front = '') =>
  server
    .output()
    .split('\n')
    .filter((line) => line.includes(front));

/** the output comes over a pipe of its own, which may be behind the answer: the line before, of the same write, tells that the front has read both */
const hasRead = (server: RunningServer, front?: string) =>
  ['lambda has written', 'worker has written'].every((written) => linesOf(server, front).some((line) => line.includes(written)));

/** asks until every front has a line of its own that does not end: the fronts take the connections mostly in turns, but not strictly */
const askEveryFront = async (server: RunningServer, ask: typeof askLambda, written: string, fronts: string[], tries = 20): Promise<void> => {
  await ask(server);
  if (tries === 1 || fronts.every((front) => linesOf(server, front).some((line) => line.includes(written)))) return;

  await askEveryFront(server, ask, written, fronts, tries - 1);
};

/** the line that did not end is logged, and not only as the start of the line that a later request completed */
const hasLogged = (server: RunningServer, front?: string) =>
  ['lambda last words', 'worker last words'].every((words) => linesOf(server, front).some((line) => line.endsWith(words)));

describe('the server, when it ends at once while a worker or a lambda has a line that does not end', () => {
  const servers: RunningServer[] = [];
  const start = async (env: Record<string, string>) => {
    const server = await startServer({ INFO_LOGS: 'true', ...env }, { ownGroup: true });
    servers.push(server);

    return server;
  };

  // a case that fails before its signal leaves the server running, which keeps Jest from exiting
  afterEach(() => Promise.all(servers.splice(0).map(killAndStop)));

  // SIGUSR2 ends every process without stopping the workers softly, so nothing but the exit handler hands over the lines that wait
  itWithSignals('logs the line before it ends', async () => {
    const server = await start({});
    // the last line stays unfinished in the pool, as it has no newline
    await askLambda(server);
    await askWorker(server);
    await until(server, () => hasRead(server));

    server.signalAll('SIGUSR2');
    await server.exited;

    await until(server, () => hasLogged(server));
  });

  itWithFronts('logs the lines of every front before it ends', async () => {
    const fronts = ['[front-1]', '[front-2]'];
    const server = await start({ FRONT_PROCESSES: '2' });
    await askEveryFront(server, askLambda, 'lambda has written', fronts);
    await askEveryFront(server, askWorker, 'worker has written', fronts);
    await until(server, () => fronts.every((front) => hasRead(server, front)));

    server.signalAll('SIGUSR2');
    await server.exited;

    // the fronts may still be writing when the primary is gone
    await until(server, () => fronts.every((front) => hasLogged(server, front)));
  });
});
