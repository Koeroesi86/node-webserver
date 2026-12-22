import path from 'path';
import type { Express } from 'express';
import createServer from './create-server';
import type { RunningServer } from './create-server';
import { getRequestedFronts } from '../cluster';
import { hydrateConfiguration } from '../configuration';
import { createCrontabInstaller } from '../crontab';
import { createLogger } from '../observability';
import { getDate } from '../utils';
import type { Configuration, Logger } from '../types';

export interface StartOptions {
  /** whether the server stops softly on the signals, stops its children and workers when the process ends and flushes the logger then. Defaults to true. False leaves all of it to the caller. */
  processHooks?: boolean;
  /**
   * whether the crontab files of the servers are installed in the crontab of the user, as `startCluster` does, and followed through the reloads. Defaults to false, as a server that
   * starts for a moment (a test) must not write to the crontab of whoever runs it. Taken out again by `stop`, not when the process is ended by a signal: the next start replaces it.
   */
  installCrontab?: boolean;
  /** what names the block of the crontab, the path of the script (`process.argv[1]`) by default */
  configurationFile?: string;
}

/** Starts a server in this process, with one front whatever `frontProcesses` says: `startCluster` starts several. */
const startServer = async (
  configuration: Partial<Configuration>,
  logger?: Logger,
  { processHooks = true, installCrontab = false, configurationFile }: StartOptions = {}
): Promise<{ httpApp: Express; httpsApp: Express; reload: () => void; removeProcessHooks: () => void; stop: () => Promise<void> }> => {
  const hydratedConfiguration = hydrateConfiguration(configuration);
  const log = logger ?? createLogger(hydratedConfiguration);

  // only for one that was set: `auto`, the default, is what `startCluster` runs
  if (configuration.frontProcesses !== undefined && getRequestedFronts(hydratedConfiguration) > 1) {
    log.warning(
      `[${getDate()}] frontProcesses is ${hydratedConfiguration.frontProcesses}, but startServer runs one front process: use startCluster to run several.`
    );
  }

  const crontab = installCrontab ? createCrontabInstaller({ id: path.resolve(configurationFile ?? process.argv[1]), logger: log }) : undefined;
  let started: RunningServer | undefined;
  const install = () => (started ? crontab?.install(started.report().crontabs) : undefined);

  const server = await createServer(configuration, log, {
    processHooks,
    // the connections are tracked to stop softly, which only a server that is stopped needs
    stoppable: installCrontab,
    installsCrontab: installCrontab,
    onLoaded: install,
  });
  started = server;
  await install();

  const { httpApp, httpsApp, reload, removeProcessHooks } = server;

  return {
    httpApp,
    httpsApp,
    reload,
    removeProcessHooks,
    // the jobs go first, as they may call a server that stops
    stop: async () => {
      await crontab?.remove();
      if (installCrontab) await server.stop();
    },
  };
};

export default startServer;
