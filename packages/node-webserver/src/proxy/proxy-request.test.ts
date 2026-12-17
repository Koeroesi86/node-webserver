import express from 'express';
import http from 'http';
import net from 'net';
import proxyRequest from './proxy-request';

describe('proxyRequest', () => {
  const servers: net.Server[] = [];
  const sockets = new Set<net.Socket>();

  const listen = async (server: net.Server) => {
    servers.push(server);
    server.on('connection', (socket) => sockets.add(socket));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return (server.address() as net.AddressInfo).port;
  };

  afterEach(async () => {
    sockets.forEach((socket) => socket.destroy());
    await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
  });

  /** a proxy to the raw server at `target`, which answers the way the test wants it to */
  const startProxy = async (target: net.Server) => {
    const url = new URL(`http://127.0.0.1:${await listen(target)}`);
    const app = express().use((request, response) => proxyRequest(request, response, { url, agent: new http.Agent(), setAt: 0 }, { timeout: 5000 }));
    return listen(http.createServer(app));
  };

  const connect = async (proxyPort: number, head: string) => {
    const client = net.connect(proxyPort, '127.0.0.1');
    let received = '';
    client.on('data', (data: Buffer) => (received += data.toString('utf8')));
    client.write(head);
    await new Promise((resolve) => client.once('close', resolve));
    return received;
  };

  it('cuts the connection of the client when the target breaks off an answer that is on its way, as there is no status left to give', async () => {
    const proxyPort = await startProxy(
      net.createServer((socket) => {
        socket.on('data', () => {
          socket.write('HTTP/1.1 200 OK\r\nContent-Length: 10\r\n\r\nabc');
          setImmediate(() => socket.destroy());
        });
      })
    );

    const received = await connect(proxyPort, 'GET / HTTP/1.1\r\nHost: app.localhost\r\n\r\n');

    expect(received).toMatch(/^HTTP\/1.1 200 OK/);
    expect(received).not.toContain('502');
  });

  it('does not treat an upgrade header without the upgrade token of the connection as a websocket', async () => {
    const seen: Array<string | undefined> = [];
    const proxyPort = await startProxy(
      http.createServer((request, response) => {
        seen.push(request.headers.upgrade);
        response.end('plain');
      })
    );

    const received = await connect(proxyPort, 'GET / HTTP/1.1\r\nHost: app.localhost\r\nUpgrade: websocket\r\nConnection: close\r\n\r\n');

    expect(received).toContain('plain');
    expect(seen).toEqual([undefined]);
  });

  it('hands the client the bytes the target sent right behind its answer to an upgrade', async () => {
    const proxyPort = await startProxy(
      net.createServer((socket) => {
        socket.once('data', () => socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\nfirst-frame'));
      })
    );
    const client = net.connect(proxyPort, '127.0.0.1');
    let received = '';
    const arrived = new Promise<void>((resolve) =>
      client.on('data', (data: Buffer) => {
        received += data.toString('utf8');
        if (received.endsWith('first-frame')) resolve();
      })
    );
    client.write('GET /socket HTTP/1.1\r\nHost: app.localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');

    await arrived;
    client.destroy();

    expect(received).toMatch(/^HTTP\/1.1 101 Switching Protocols\r\n/);
  });

  it('closes the connection to the target when the client of a websocket goes away', async () => {
    const targetSockets: net.Socket[] = [];
    const proxyPort = await startProxy(
      net.createServer((socket) => {
        targetSockets.push(socket);
        socket.once('data', () => socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n'));
      })
    );
    const client = net.connect(proxyPort, '127.0.0.1');
    await new Promise<void>((resolve) => {
      client.on('data', () => resolve());
      client.write('GET /socket HTTP/1.1\r\nHost: app.localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n');
    });
    const closed = new Promise((resolve) => targetSockets[0].once('close', resolve));

    client.destroy();

    await closed;
    expect(targetSockets[0].destroyed).toBe(true);
  });
});
