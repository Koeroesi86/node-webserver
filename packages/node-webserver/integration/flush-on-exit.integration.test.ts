import { startServer } from './helpers/start-server';

const itWithSignals = process.platform === 'win32' ? it.skip : it;

describe('the server, when it ends at once while a worker or a lambda has a line that does not end', () => {
  // SIGUSR2 ends every process without stopping the workers softly, so nothing but the exit handler hands over the lines that wait
  itWithSignals('logs the line before it ends', async () => {
    const server = await startServer({ INFO_LOGS: 'true' }, { ownGroup: true });
    // the line stays unfinished in the pool, as it has no newline
    expect((await server.get('lambda.localhost', '/unfinished')).status).toBe(201);
    expect((await server.get('worker.localhost', '/?unfinished=1')).status).toBe(200);

    server.signalAll('SIGUSR2');
    await server.exited;

    expect(server.output()).toContain('lambda last words');
    expect(server.output()).toContain('worker last words');
  });
});
