import type { Express } from 'express';
import vHost from 'vhost';
import pidUsage from 'pidusage';
import { getURL } from '../request';
import { getDate } from '../utils';
import type { Configuration, Logger, ServerState } from '../types';

interface ChildUsage {
  url: string;
  stats?: pidUsage.Status;
}

interface Usages {
  overall: Partial<pidUsage.Status>;
  child: Record<string, ChildUsage>;
  /** with several front processes: the one that answers, whose numbers `overall` and `child` are */
  front?: number;
  /** and the usage of every one of them, by their number */
  fronts?: Record<string, pidUsage.Status>;
}

/** the front that answers, and the processes of all of them */
interface Fronts {
  front: number;
  list: () => Record<string, number>;
}

function refreshInstanceStats(usages: Usages, { instance, runtime }: ServerState) {
  const { child, appPid } = runtime;
  const url = instance.serverOptions?.url;
  // started by this process, or in a front by the primary
  const pid = child?.pid ?? appPid?.();

  if (!pid || !url) return;

  pidUsage(pid)
    .then((stats) => {
      usages.child[url] = { url, stats };
    })
    .catch((err) => console.error(err));
}

function refreshFrontStats(usages: Usages, { front, list }: Fronts) {
  const processes = Object.entries(list());
  if (!processes.length) return;

  // one that ended meanwhile is left out
  Promise.allSettled(processes.map(async ([number, pid]) => [number, await pidUsage(pid)] as const)).then((results) => {
    usages.front = front;
    usages.fronts = Object.fromEntries(results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])));
  });
}

/** the servers are asked for every time, as they change when the configuration is loaded again: one that is gone is not listed any more */
function refreshStats(usages: Usages, getInstances: () => ServerState[], fronts?: Fronts) {
  pidUsage(process.pid)
    .then((stats) => {
      usages.overall = stats;
    })
    .catch((err) => console.error(err));

  const instances = getInstances();
  const urls = new Set(instances.flatMap(({ instance }) => instance.serverOptions?.url ?? []));
  Object.keys(usages.child)
    .filter((url) => !urls.has(url))
    .forEach((url) => delete usages.child[url]);

  instances.forEach((state) => refreshInstanceStats(usages, state));
  if (fronts) refreshFrontStats(usages, fronts);
}

/** Answers on the stats domain with the usage of the processes. Returns the function that stops refreshing it, for a server that stops in a process that goes on. */
function setupStatsHandler(getInstances: () => ServerState[], httpApp: Express, Configuration: Partial<Configuration>, logger: Logger, fronts?: Fronts) {
  const { portHttp, statsDomain, statsRefreshInterval = 10000 } = Configuration;
  if (!statsDomain) return () => {};

  const usages: Usages = { overall: {}, child: {} };
  const refresh = () => refreshStats(usages, getInstances, fronts);
  refresh();
  const timer = setInterval(refresh, statsRefreshInterval);
  // the process may end while it waits
  timer.unref();

  httpApp.set('json spaces', 4);
  httpApp.use(
    vHost(statsDomain, (req, res) => {
      res.json(usages);
    })
  );

  logger.system(`[${getDate()}] Find stats on ${getURL('http', statsDomain, portHttp)}`);

  return () => clearInterval(timer);
}

export default setupStatsHandler;
