import path from 'path';
import type { Configuration, ServerConfig } from '../types';

/**
 * The server with the path of its crontab file made absolute: relative to the file the server comes from, its own or the one of the configuration.
 * A server without a usable one is left as it is, for the checks to name.
 */
const resolveCrontabFile = (instance: ServerConfig, source: Configuration['servers'][number], configurationFile?: string): ServerConfig => {
  if (typeof instance.crontab !== 'string') return instance;

  const file = typeof source === 'string' ? source : configurationFile;

  return { ...instance, crontab: path.resolve(file ? path.dirname(path.resolve(file)) : '.', instance.crontab) };
};

export default resolveCrontabFile;
