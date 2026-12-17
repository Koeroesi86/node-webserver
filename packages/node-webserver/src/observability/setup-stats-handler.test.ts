import express from 'express';
import http from 'http';
import type net from 'net';
import pidUsage from 'pidusage';
import setupStatsHandler from './setup-stats-handler';
import createMockLogger from './mock-logger.test-helper';
import type { ServerState } from '../types';

jest.mock('pidusage', () => ({ __esModule: true, default: jest.fn(async (pid: number) => ({ pid, cpu: 1 })) }));

describe('setupStatsHandler', () => {
  it('answers on the stats domain with the usage of the fronts and of the applications of the child servers, also of one that the primary runs', async () => {
    const child = (url: string, runtime: ServerState['runtime']): ServerState => ({
      instance: { hostname: 'child.localhost', protocol: 'http', type: 'child', serverOptions: { protocol: 'http', url } },
      runtime,
    });
    const instances = [child('own.localhost', { child: { pid: 11 } as never }), child('shared.localhost', { appPid: () => 22 })];
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    const app = express();
    jest.mocked(pidUsage).mockImplementation((async (pid: number) => {
      if (pid === 33) throw new Error('no such process');
      return { pid, cpu: 1 };
    }) as never);
    const fronts = { front: 2, list: () => ({ 1: 31, 2: 32, 3: 33 }) };
    setupStatsHandler(() => instances, app, { statsDomain: 'stats.localhost', statsRefreshInterval: 1000 }, createMockLogger(), fronts);
    await new Promise((resolve) => setImmediate(resolve));
    jest.useRealTimers();
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));

    const body = await new Promise<string>((resolve, reject) =>
      http
        .get({ port: (server.address() as net.AddressInfo).port, headers: { Host: 'stats.localhost' }, agent: false }, (response) => {
          let text = '';
          response.on('data', (part: Buffer) => (text += part));
          response.on('end', () => resolve(text));
        })
        .on('error', reject)
    );
    server.close();

    expect(pidUsage).toHaveBeenCalledWith(22);
    expect(JSON.parse(body)).toMatchObject({ front: 2, fronts: { 1: { pid: 31 }, 2: { pid: 32 } } });
    expect(JSON.parse(body).fronts).not.toHaveProperty('3');
    expect(JSON.parse(body).child).toEqual({
      'own.localhost': { url: 'own.localhost', stats: { pid: 11, cpu: 1 } },
      'shared.localhost': { url: 'shared.localhost', stats: { pid: 22, cpu: 1 } },
    });
  });
  describe('while it runs', () => {
    const child = (url: string, pid: number): ServerState => ({
      instance: { hostname: 'child.localhost', protocol: 'http', type: 'child', serverOptions: { protocol: 'http', url } },
      runtime: { appPid: () => pid },
    });
    const setup = (instances: () => ServerState[]) => {
      const app = express();
      const stop = setupStatsHandler(instances, app, { statsDomain: 'stats.localhost', statsRefreshInterval: 1000 }, createMockLogger());
      return { stop };
    };
    /** the stats the app answers with, over a real connection, which the fake timers leave alone */
    const read = async (app: express.Express) => {
      const server = app.listen(0);
      await new Promise((resolve) => server.once('listening', resolve));
      const text = await new Promise<string>((resolve, reject) =>
        http
          .get({ port: (server.address() as net.AddressInfo).port, headers: { Host: 'stats.localhost' }, agent: false }, (response) => {
            let body = '';
            response.on('data', (part: Buffer) => (body += part));
            response.on('end', () => resolve(body));
          })
          .on('error', reject)
      );
      server.close();
      return text;
    };
    const flush = () => new Promise((resolve) => setImmediate(resolve));

    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      jest.mocked(pidUsage).mockClear();
    });
    afterEach(() => jest.useRealTimers());

    it('refreshes on the interval until it is stopped', async () => {
      const { stop } = setup(() => [child('own.localhost', 11)]);
      await flush();
      jest.mocked(pidUsage).mockClear();

      jest.advanceTimersByTime(2000);
      await flush();
      expect(pidUsage).toHaveBeenCalledWith(11);
      expect(pidUsage).toHaveBeenCalledTimes(4);

      stop();
      jest.mocked(pidUsage).mockClear();
      jest.advanceTimersByTime(5000);
      expect(pidUsage).not.toHaveBeenCalled();
    });

    it('does not list a server that a reload took away', async () => {
      let instances = [child('kept.localhost', 11), child('gone.localhost', 12)];
      const app = express();
      const stop = setupStatsHandler(() => instances, app, { statsDomain: 'stats.localhost', statsRefreshInterval: 1000 }, createMockLogger());
      await flush();
      const answer = async () => JSON.parse(await read(app));
      expect(Object.keys((await answer()).child)).toEqual(['kept.localhost', 'gone.localhost']);

      instances = [child('kept.localhost', 11)];
      jest.advanceTimersByTime(1000);
      await flush();

      expect(Object.keys((await answer()).child)).toEqual(['kept.localhost']);
      stop();
    });

    it('does nothing without a stats domain', () => {
      const app = express();
      const stop = setupStatsHandler(() => [], app, {}, createMockLogger());

      expect(pidUsage).not.toHaveBeenCalled();
      expect(stop).not.toThrow();
    });
  });
});
