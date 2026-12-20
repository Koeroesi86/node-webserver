import path from 'path';
import resolveCrontabFile from './resolve-crontab-file';
import type { ServerConfig } from '../types';

describe('resolveCrontabFile', () => {
  const server: ServerConfig = { hostname: 'a.localhost', protocol: 'http', crontab: 'jobs.crontab' };

  it('starts a relative path at the folder of the file of the server', () => {
    expect(resolveCrontabFile(server, '/srv/a/server.js', '/srv/configuration.js').crontab).toBe(path.resolve('/srv/a/jobs.crontab'));
  });

  it('starts it at the folder of the configuration for a server defined there, and at the working folder without one', () => {
    expect(resolveCrontabFile(server, server, '/srv/configuration.js').crontab).toBe(path.resolve('/srv/jobs.crontab'));
    expect(resolveCrontabFile(server, server).crontab).toBe(path.resolve('jobs.crontab'));
  });

  it('leaves a server without a crontab as it is', () => {
    const plain: ServerConfig = { hostname: 'a.localhost', protocol: 'http' };

    expect(resolveCrontabFile(plain, plain)).toBe(plain);
  });
});
