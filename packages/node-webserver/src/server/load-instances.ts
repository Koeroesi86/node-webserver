import path from 'path';
import createInstanceHandler from './create-instance-handler';
import { applyAcmeFiles } from '../acme';
import { getEntryFiles, readFingerprint } from '../reload';
import { loadInstanceModule } from '../children';
import { FrontCountError, getFrontCount, splitServerLimits } from '../cluster';
import { reportProblems } from '../problems';
import { setupSecureContexts } from '../tls';
import { validateServers } from '../configuration';
import { readCrontabLines, resolveCrontabFile } from '../crontab';
import type { LambdaStats } from '@koeroesi86/node-lambda-invoke';
import type { WorkerBudget } from '@koeroesi86/node-worker-express';
import type { CompressionBudget, Configuration, FrontShare, LoadedInstance, Logger, ServerConfig, SharedApps, SharedTargets } from '../types';

type Candidate = Omit<LoadedInstance, 'handler' | 'close'> | LoadedInstance;

const isLoaded = (candidate: Candidate): candidate is LoadedInstance => 'handler' in candidate;

/**
 * the files of the workers and lambdas of a server, which run in other processes and are not in the require graph. None for settings of the wrong type,
 * which the check of the servers reports.
 */
const findEntryFiles = (instance: ServerConfig) => {
  try {
    return getEntryFiles(instance);
  } catch {
    return [];
  }
};

/** the lines of the crontab file that are installed, none for a file that cannot be read, which the check of the servers reports */
const readCrontab = ({ crontab }: ServerConfig) => {
  try {
    return typeof crontab === 'string' ? readCrontabLines(crontab).filter((line) => line.trim()) : undefined;
  } catch {
    return undefined;
  }
};

/** what tells a server that changed from one that did not: its crontab file is left out, as a change of the jobs leaves the server as it is */
const readServerFingerprint = ({ files, instance: { crontab } }: Pick<Candidate, 'files' | 'instance'>) =>
  readFingerprint(files.filter((file) => file !== crontab));

const withFingerprint = (candidate: Omit<Candidate, 'fingerprint' | 'runtime' | 'crontab'>): Candidate => {
  const { crontab } = candidate.instance;
  const files = typeof crontab === 'string' ? [...candidate.files, crontab] : candidate.files;

  return {
    ...candidate,
    files,
    runtime: {},
    crontab: readCrontab(candidate.instance),
    fingerprint: readServerFingerprint({ files, instance: candidate.instance }),
  };
};

/** the server of the entry as it is now: the one that runs when its files did not change, otherwise the definition loaded again, or nothing when its file is gone */
const findCandidate = (source: Configuration['servers'][number], previous: LoadedInstance[], configurationFile?: string): Candidate[] => {
  const running = previous.find((loaded) => loaded.source === source);

  if (running && readServerFingerprint(running) === running.fingerprint) {
    return [running];
  }

  // a definition in the configuration itself stays as it is, only its workers and lambdas can change
  if (typeof source !== 'string') {
    return [withFingerprint({ source, instance: resolveCrontabFile(applyAcmeFiles(source), source, configurationFile), files: findEntryFiles(source) })];
  }

  const loaded = loadInstanceModule(source);

  if (!loaded) {
    return [];
  }

  // the module as it is given, as it can be reached through a link
  const files = Array.from(new Set([path.resolve(source), ...loaded.files, ...findEntryFiles(loaded.instance)]));

  return [withFingerprint({ source, instance: resolveCrontabFile(applyAcmeFiles(loaded.instance), source), files })];
};

interface Shared {
  workerBudget?: WorkerBudget;
  lambdaStats?: LambdaStats;
  compressionBudget?: CompressionBudget;
  /** the settings the servers are checked against, as a few of them depend on the others (the stats domain) */
  configuration?: Partial<Configuration>;
  /** set in a front process, which runs its share of the limits of the servers */
  front?: FrontShare;
  sharedTargets?: SharedTargets;
  /** set in a front process: the applications of the `child` servers, which the primary runs */
  sharedApps?: SharedApps;
  /** the file the configuration was loaded from, which the paths of its own servers start at */
  configurationFile?: string;
  /** told the crontab files of the servers before they are checked, to watch also the ones that are refused */
  want?: (files: string[]) => void;
  /** gets the variables that hold a token, which workers and child applications do not get */
  hiddenEnv?: Set<string>;
}

const start = (candidate: Candidate, previous: LoadedInstance[], logger: Logger, shared: Shared): LoadedInstance => ({
  ...candidate,
  // the definition is kept as it is, the share of the limits is only for what is started
  ...createInstanceHandler(shared.front ? splitServerLimits(candidate.instance, shared.front) : candidate.instance, candidate.runtime, {
    logger,
    ...shared,
    fingerprint: candidate.fingerprint,
    previous: previous.find(({ source }) => source === candidate.source),
  }),
});

/** checks the servers, and in a front that they still run on as many fronts as the server was started with */
const check = (candidates: Candidate[], logger: Logger, { configuration = {}, front }: Shared) => {
  // all the problems at once, before a certificate is read or anything is started
  reportProblems(validateServers(candidates, configuration), logger);
  if (!front) return;

  const frontCount = getFrontCount(
    configuration,
    candidates.map(({ instance }) => instance)
  );
  if (frontCount !== front.count) throw new FrontCountError(frontCount, front.count);
};

/**
 * The servers of the configuration, keeping the ones of `previous` whose files did not change (the crontab file apart: they run on with its new jobs), with their workers, lambdas and child processes. A server defined in the configuration
 * itself changes with the files of its workers and lambdas.
 * Everything is loaded and checked before anything is started (an error lists every problem of the servers), and what was started is stopped again when a server fails to start: on an error
 * this throws, and the servers of `previous` are left as they are.
 */
const loadInstances = (servers: Configuration['servers'], previous: LoadedInstance[], logger: Logger, shared: Shared = {}): LoadedInstance[] => {
  const candidates = servers.flatMap((source) => findCandidate(source, previous, shared.configurationFile));
  shared.want?.(candidates.flatMap(({ instance: { crontab } }) => (typeof crontab === 'string' ? [crontab] : [])));
  check(candidates, logger, shared);
  // the jobs of a server that runs on are read again: its workers, lambdas and child processes have no use for them. Not before the check, which a crontab file with a refused line fails
  candidates.filter(isLoaded).forEach((loaded) => {
    loaded.crontab = readCrontab(loaded.instance);
  });
  // all of them before anything is started, as a worker of one server must not get the token of another one
  candidates.flatMap(({ instance }) => instance.proxyOptions?.dynamic?.tokenEnv ?? []).forEach((name) => shared.hiddenEnv?.add(name));
  // the certificates are read again for every server, the running ones too, as they are renewed without the definition changing
  setupSecureContexts(candidates);

  const started: LoadedInstance[] = [];
  try {
    return candidates.map((candidate) => (isLoaded(candidate) ? candidate : started[started.push(start(candidate, previous, logger, shared)) - 1]));
  } catch (error) {
    started.forEach(({ close }) => close(0));
    throw error;
  }
};

export default loadInstances;
