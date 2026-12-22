import cluster from 'cluster';
import path from 'path';
import createServerPlan from './create-server-plan';
import {
  connectLauncher,
  createAppRegistry,
  createFrontServices,
  createFrontSet,
  createFrontsManager,
  createPrimaryCertificates,
  createTargetRegistry,
  forkFront,
  readServerVersion,
  requestPlan,
  watchRelease,
} from '../cluster';
import { createCrontabInstaller } from '../crontab';
import { getLauncherMode } from '../launcher';
import { setupPrimaryHooks } from '../lifecycle';
import { reportProblems } from '../problems';
import { readFingerprint, watchFiles } from '../reload';
import { FRONT_STOP_MARGIN, RESTART_EXIT_CODE } from '../constants';
import { getDate } from '../utils';
import type { Cluster, ClusterOptions, Configuration, CrontabSection, Logger, PrimaryMessage } from '../types';

/**
 * The primary of a server: it owns the ports, starts the fronts, supervises them and takes them through the changes of the configuration, and serves no request itself.
 * With one front the front accepts the connections itself, which costs nothing per connection. With several, and on Windows, the primary does (see `createServerPlan`).
 */
const startPrimary = async (
  configuration: Partial<Configuration>,
  logger: Logger,
  { processHooks = true, configurationFile }: ClusterOptions
): Promise<Cluster> => {
  // everything that is wrong is said once, before a front is started
  const plan = createServerPlan(configuration, configurationFile);
  reportProblems(plan.problems, logger);

  // handed to the fronts in turn, left to the system they would pile up on a few of several. Set before the first front, also for Windows, and for as long as the primary runs
  cluster.schedulingPolicy = plan.balanced ? cluster.SCHED_RR : cluster.SCHED_NONE;
  const launcher = getLauncherMode() ? connectLauncher() : undefined;
  const apps = createAppRegistry(logger);
  // also when the process ends for a reason of its own, as when its launcher is gone
  if (processHooks) process.on('exit', apps.stop);
  const exit = (code: number) => {
    apps.stop();
    logger.flush();
    process.exit(code);
  };
  const certificates = createPrimaryCertificates({ logger, reload: () => manager.reloadFronts() });
  // one for all the sets of fronts, so that new ones have what was registered with the ones they replace. The targets last, as a front starts once it has them.
  const services = createFrontServices([certificates.service, apps, createTargetRegistry(logger)]);
  // the script stands for a program that does not say where its configuration is
  const crontab = createCrontabInstaller({ id: path.resolve(configurationFile ?? process.argv[1]), logger });
  /** what the block holds, a part of which stays when the server stops */
  let installed: CrontabSection[] = [];
  const manager = createFrontsManager({
    logger,
    install: (sections) => {
      installed = sections;
      return crontab.install(sections);
    },
    version: plan.release.version,
    createSet: (next, events) => createFrontSet({ plan: next, fork: forkFront, logger, services, watch: watchFiles, ...events }),
    requestPlan,
    watch: watchFiles,
    fingerprint: readFingerprint,
    restart: launcher && (() => exit(RESTART_EXIT_CODE)),
    onLost: () => {
      logger.error(`[${getDate()}] No front is left to serve.`);
      apps.stop();
      logger.flush();
      process.exitCode = 1;
      // with an error, so that a service manager starts the server again
      if (processHooks) process.exit();
    },
  });
  const settings = () => (manager.getPlan() ?? plan).settings;
  let unwatchRelease = () => {};
  const shutDown = (message: PrimaryMessage, timeout: number) => {
    unwatchRelease();
    certificates.stop();
    // the applications end after the fronts, which still have requests to answer with them
    return manager.stop(message, timeout).then(apps.stop);
  };
  // the jobs go first, as they may call a server that stops. Not for a restart, or a start that failed: another run of the server can have the same block
  const stop = (message: PrimaryMessage, timeout: number) =>
    Promise.all([crontab.remove(installed.filter(({ keep }) => keep)), shutDown(message, timeout)]).then(() => undefined);
  const removeProcessHooks = setupPrimaryHooks(processHooks, {
    signals: launcher?.signals,
    settings,
    logger,
    reload: manager.reload,
    stop,
  });

  logger.system(`[${getDate()}] Starting the front processes: ${plan.frontCount}`);
  await manager.start(plan).catch(async (error) => {
    await shutDown({ nodeWebserver: 'stop' }, FRONT_STOP_MARGIN);
    removeProcessHooks();
    logger.flush();
    throw error;
  });
  certificates.start();
  await launcher?.serving();
  // only a launcher can start the server anew, which another version takes
  if (launcher) {
    unwatchRelease = watchRelease({
      running: plan.release.version,
      read: readServerVersion,
      onChange: () => {
        if (!settings().watchServers) return;

        logger.system(`[${getDate()}] Another version of the server is installed, checking it`);
        void manager.check();
      },
    });
  }

  return {
    role: 'primary',
    get frontCount() {
      return (manager.getPlan() ?? plan).frontCount;
    },
    reload: manager.reload,
    stop: () => stop({ nodeWebserver: 'stop' }, settings().shutdownTimeout + FRONT_STOP_MARGIN),
    removeProcessHooks,
  };
};

export default startPrimary;
