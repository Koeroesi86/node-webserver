import { once } from 'events';
import http from 'http';
import http2 from 'http2';
import net from 'net';
import createGracefulStop from './create-graceful-stop';

jest.mock('@koeroesi86/node-worker-express', () => ({ closeWebSockets: jest.fn() }));

const { closeWebSockets } = jest.requireMock('@koeroesi86/node-worker-express');

describe('createGracefulStop', () => {
  let server: http.Server;
  let port: number;
  let release: Array<() => void>;
  let arrived: () => void;
  let requestArrived: Promise<void>;
  const agents: http.Agent[] = [];

  beforeEach(async () => {
    release = [];
    requestArrived = new Promise<void>((resolve) => (arrived = resolve));
    server = http.createServer((request, response) => {
      if (request.url === '/hold') {
        response.writeHead(200, { 'Content-Length': '2' });
        response.write('o');
        release.push(() => response.end('k'));
        arrived();
        return;
      }
      response.end('ok');
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    port = (server.address() as net.AddressInfo).port;
    jest.mocked(closeWebSockets).mockClear();
  });

  afterEach(() => {
    agents.splice(0).forEach((agent) => agent.destroy());
    server.closeAllConnections();
    server.close();
  });

  const get = (path: string, agent?: http.Agent) =>
    new Promise<{ status: number | undefined; body: string; connection: string | undefined; socket: net.Socket | null }>((resolve, reject) => {
      const outgoing = http.get({ host: '127.0.0.1', port, path, agent: agent ?? false }, (response) => {
        const parts: Buffer[] = [];
        response.on('data', (part: Buffer) => parts.push(part));
        response.on('error', reject);
        response.on('close', () =>
          resolve({ status: response.statusCode, body: Buffer.concat(parts).toString(), connection: response.headers.connection, socket: outgoing.socket })
        );
      });
      outgoing.on('error', reject);
    });

  it('answers the request in flight, stops the listener, closes the websockets and then stops what is behind', async () => {
    const order: string[] = [];
    const stopBehind = jest.fn(async () => {
      order.push('behind');
    });
    const stop = createGracefulStop([server], stopBehind);
    const reply = get('/hold');
    await requestArrived;

    server.once('close', () => order.push('closed'));
    const stopped = stop(60000).then(() => order.push('stopped'));
    expect(closeWebSockets).toHaveBeenCalled();
    expect(stopBehind).not.toHaveBeenCalled();
    release.forEach((done) => done());

    const answered = await reply;
    await stopped;
    expect(answered).toMatchObject({ status: 200, body: 'ok', connection: 'close' });
    expect(order).toEqual(['closed', 'behind', 'stopped']);
  });

  it('refuses new connections once it started', async () => {
    const stop = createGracefulStop([server], async () => {});

    await stop(60000);

    await expect(get('/')).rejects.toMatchObject({ code: 'ECONNREFUSED' });
  });

  it('closes a connection that is idle', async () => {
    const stop = createGracefulStop([server], async () => {});
    const agent = new http.Agent({ keepAlive: true });
    agents.push(agent);
    const { socket } = await get('/', agent);
    const closed = once(socket as net.Socket, 'close');

    await stop(60000);

    await closed;
  });

  it('cuts what is left after the timeout, and stops what is behind with the time that is left', async () => {
    const stopBehind = jest.fn(async () => {});
    const stop = createGracefulStop([server], stopBehind);
    const reply = get('/hold');
    const failed = expect(reply).rejects.toThrow();
    await requestArrived;

    await stop(50);

    await failed;
    const [timeLeft] = stopBehind.mock.calls[0] as unknown as [number];
    // the request held it for the whole timeout, so what is left is what the wait did not use
    expect(timeLeft).toBeLessThan(50);
    expect(timeLeft).toBeGreaterThanOrEqual(0);
  });
  it('closes an HTTP/2 session once its streams are done, instead of waiting for the client', async () => {
    const secured = http2.createServer((request, response) => response.end('ok'));
    secured.listen(0, '127.0.0.1');
    await once(secured, 'listening');
    const stop = createGracefulStop([secured], async () => {});
    const session = http2.connect(`http://127.0.0.1:${(secured.address() as net.AddressInfo).port}`);
    await once(session, 'connect');
    const closed = once(session, 'close');

    await stop(60000);
    await closed;

    expect(session.closed).toBe(true);
    secured.close();
  });

  it('destroys an HTTP/2 session that is still busy after the timeout', async () => {
    const hold: http2.Http2ServerResponse[] = [];
    const secured = http2.createServer((request, response) => {
      hold.push(response);
    });
    secured.listen(0, '127.0.0.1');
    await once(secured, 'listening');
    const stop = createGracefulStop([secured], async () => {});
    const session = http2.connect(`http://127.0.0.1:${(secured.address() as net.AddressInfo).port}`);
    session.on('error', () => undefined);
    await once(session, 'connect');
    session.request({ ':path': '/hold' }).on('error', () => undefined);
    await new Promise((resolve) => secured.once('request', resolve));

    const closed = once(session, 'close');

    await stop(100);
    await closed;

    expect(session.destroyed).toBe(true);
    secured.close();
  });

  it('stops sweeping the idle connections once it is done, and does not keep the process alive for the sweep', async () => {
    const setIntervalSpy = jest.spyOn(global, 'setInterval');
    const clearIntervalSpy = jest.spyOn(global, 'clearInterval');

    await createGracefulStop([server], async () => {})(1000);

    const sweep = setIntervalSpy.mock.results[setIntervalSpy.mock.calls.findIndex(([, interval]) => interval === 50)].value;
    setIntervalSpy.mockRestore();
    const cleared = clearIntervalSpy.mock.calls.some(([timer]) => timer === sweep);
    clearIntervalSpy.mockRestore();
    expect(sweep.hasRef()).toBe(false);
    expect(cleared).toBe(true);
  });

  describe('the header that tells a client to move on', () => {
    /** a server that is not listening, asked to stop, and a request that it is handed after that */
    const requestAfterStop = (request: object) => {
      const idle = http.createServer();
      const response = { headersSent: false, setHeader: jest.fn() };
      createGracefulStop([idle], async () => {})(1000);
      idle.emit('request', request, response);

      return response;
    };

    it('is set on a request of HTTP/1.1, whose connection stays open', () => {
      expect(requestAfterStop({ httpVersionMajor: 1 }).setHeader).toHaveBeenCalledWith('Connection', 'close');
    });

    it('is left out for HTTP/2, which forbids it', () => {
      expect(requestAfterStop({ httpVersionMajor: 2 }).setHeader).not.toHaveBeenCalled();
    });

    it('is left out once the headers of the response are sent', () => {
      const idle = http.createServer();
      const response = { headersSent: true, setHeader: jest.fn() };
      createGracefulStop([idle], async () => {})(1000);

      idle.emit('request', { httpVersionMajor: 1 }, response);

      expect(response.setHeader).not.toHaveBeenCalled();
    });
  });
});
