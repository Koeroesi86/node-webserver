import { spawn } from 'child_process';
import { omitEnvironment } from '@koeroesi86/node-worker-express';
import type { ChildProcess } from 'child_process';
import { setupChildListener } from '../children';
import createPortPool from './create-port-pool';
import { getDate } from '../utils';
import type { AppRegistry, FrontServiceMessage, Logger, PortLookup, PrimaryMessage } from '../types';

interface Member {
  send: (message: PrimaryMessage) => void;
  /** the applications the servers of the front want */
  holds: Set<string>;
  /** whether it said what its servers are */
  serves?: boolean;
}

interface App {
  /** resolves with the port once it is known */
  port: Promise<number>;
  number?: number;
  /** set by the configuration, and not one of the pool */
  fixed: boolean;
  /** what to start once the port is free */
  waiting?: { hostname: string; command: string; args: string[]; omitEnv: string[] };
  child?: ChildProcess;
  /** a front said what to start, which the first one does */
  ordered?: boolean;
  /** no front wants it any more */
  removed?: boolean;
}

interface Dependencies {
  ports?: ReturnType<typeof createPortPool>;
  start?: typeof spawn;
}

/**
 * The applications of the `child` servers of a server with fronts: the primary starts each one once, on a port it picks, for all the fronts that want it, and stops it once none does.
 * An application that changed is another one, started next to it. Where both have the same port of the configuration, the new one starts once the old one ended.
 */
const createAppRegistry = (logger: Logger, { ports = createPortPool(), start = spawn }: Dependencies = {}): AppRegistry => {
  const members = new Set<Member>();
  const apps = new Map<string, App>();
  /** the ports of the applications that run */
  const busy = new Set<number>();
  /** the processes of the applications that run, the ones that are told to end too, with their key and what logs their unfinished lines */
  const started = new Map<ChildProcess, { key: string; flushOutput: () => void }>();
  let stopped = false;

  /** the processes that run, for the stats of the fronts, and for them to end should the primary be gone, which cannot end them then */
  const running = (): PrimaryMessage => ({
    nodeWebserver: 'apps',
    running: Array.from(started).flatMap(([{ pid }, { key }]) => (pid === undefined ? [] : [{ key, pid }])),
  });
  const tell = () => members.forEach(({ send }) => send(running()));

  const giveBack = ({ fixed, number }: App) => number !== undefined && !fixed && ports.give(number);

  /** some failures to start a process are thrown rather than emitted as its `error`, which would end the primary, and with it every server */
  const spawnApp = ({ hostname, command, args, omitEnv }: NonNullable<App['waiting']>) => {
    try {
      return start(command, args, { stdio: 'pipe', env: omitEnvironment(process.env, omitEnv) });
    } catch (error) {
      logger.error(`[${getDate()}] [${hostname}] ${command} could not be started:`, error);
      return undefined;
    }
  };

  const launch = (key: string, app: App, port: number, waiting: NonNullable<App['waiting']>) => {
    app.waiting = undefined;
    const child = spawnApp(waiting);
    // its port stays its own until no front wants it, as that of an application that ended does
    if (!child) return;

    busy.add(port);
    app.child = child;
    // reads what it writes, which would otherwise fill the pipe, and logs why it could not be started
    started.set(child, { key, flushOutput: setupChildListener(child, waiting.hostname, logger) });
    tell();
    child.once('close', () => {
      app.child = undefined;
      busy.delete(port);
      started.delete(child);
      tell();
      if (app.removed) giveBack(app);
      startWaiting();
    });
  };

  const startWaiting = () =>
    Array.from(apps).forEach(([key, app]) => {
      const { number, waiting } = app;
      if (!stopped && waiting && number !== undefined && !busy.has(number)) launch(key, app, number, waiting);
    });

  const remove = (key: string, app: App) => {
    apps.delete(key);
    app.removed = true;
    // the port is given back once nothing listens on it any more
    if (app.child) app.child.kill('SIGTERM');
    else giveBack(app);
    startWaiting();
  };

  /** stops what no front wants. Only once every front said what its servers are, as one that starts may want it, and not while there is none, as another one takes its place. */
  const prune = () => {
    const fronts = Array.from(members);
    if (fronts.length === 0 || fronts.some(({ serves }) => !serves)) return;

    Array.from(apps)
      .filter(([key]) => !fronts.some(({ holds }) => holds.has(key)))
      .forEach(([key, app]) => remove(key, app));
  };

  const create = (key: string, fixed: number | undefined, lookup?: PortLookup) => {
    const app: App = { port: fixed === undefined ? ports.take(lookup) : Promise.resolve(fixed), fixed: fixed !== undefined };
    apps.set(key, app);
    app.port.then(
      (number) => {
        app.number = number;
        if (app.removed) giveBack(app);
        else startWaiting();
      },
      (error) => {
        logger.error(`[${getDate()}] No port for an application:`, error);
        apps.delete(key);
      }
    );

    return app;
  };

  const claim = (member: Member, { key, port, lookup }: Extract<FrontServiceMessage, { nodeWebserver: 'app-claim' }>) => {
    member.holds.add(key);
    (apps.get(key) ?? create(key, port, lookup)).port.then(
      (number) => member.send({ nodeWebserver: 'app-port', key, port: number }),
      (error) => member.send({ nodeWebserver: 'app-port', key, error: String(error) })
    );
  };

  const order = ({ key, hostname, command, args, omitEnv }: Extract<FrontServiceMessage, { nodeWebserver: 'app-start' }>) => {
    const app = apps.get(key);
    if (!app || app.ordered) return;

    app.ordered = true;
    app.waiting = { hostname, command, args, omitEnv };
    startWaiting();
  };

  const receive = (member: Member, message: FrontServiceMessage) => {
    if (message.nodeWebserver === 'app-claim') return claim(member, message);
    if (message.nodeWebserver === 'app-start') return order(message);
    if (message.nodeWebserver !== 'app-release') return;

    member.holds.delete(message.key);
    prune();
  };

  return {
    join: (send) => {
      const member: Member = { send, holds: new Set() };
      members.add(member);

      return {
        hello: () => send(running()),
        receive: (message) => receive(member, message),
        serves: () => {
          member.serves = true;
          prune();
        },
        leave: () => {
          members.delete(member);
          prune();
        },
      };
    },
    /** ends all applications, for good */
    stop: () => {
      stopped = true;
      apps.forEach(({ child }) => child?.kill('SIGTERM'));
      // the process may end before their output does, that of the ones that were told to end earlier too
      started.forEach(({ flushOutput }) => flushOutput());
    },
  };
};

export default createAppRegistry;
