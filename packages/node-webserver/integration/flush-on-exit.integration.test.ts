import { until } from './helpers/reloaded-folder';
import { startServer } from './helpers/start-server';

const itWithSignals = process.platform === 'win32' ? it.skip : it;

describe('the server, when it ends at once while a worker or a lambda has a line that does not end', () => {
  // SIGUSR2 ends every process without stopping the workers softly, so nothing but the exit handler hands over the lines that wait
  itWithSignals('logs the line before it ends', async () => {
    const server = await startServer({ INFO_LOGS: 'true' }, { ownGroup: true });
    // the last line stays unfinished in the pool, as it has no newline
    expect((await server.get('lambda.localhost', '/unfinished')).status).toBe(201);
    expect((await server.get('worker.localhost', '/?unfinished=1')).status).toBe(200);

    // the output comes over a pipe of its own, which may be behind the answer: the line before, of the same write, tells that the server has read both
    while (!['lambda has written', 'worker has written'].every((line) => server.output().includes(line))) await new Promise((done) => setTimeout(done, 20));

    server.signalAll('SIGUSR2');
    await server.exited;

    // only the primary is known to be gone: the front that logs the lines may still be writing
    await until(server, () => ['lambda last words', 'worker last words'].every((words) => server.output().includes(words)));
  });
});
