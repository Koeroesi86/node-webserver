import type { ServerPlan } from '../types';

/** the plan of a server with 2 fronts of the files `a` */
export const createPlan = (change: Partial<ServerPlan> = {}): ServerPlan => ({
  problems: [],
  frontCount: 2,
  balanced: true,
  release: { configuration: 'a', version: '1.0.0' },
  files: ['configuration.js'],
  filesFingerprint: 'a',
  crontabFiles: [],
  settings: { reloadOnSighup: false, shutdownTimeout: 100, watchServers: true },
  ...change,
});
