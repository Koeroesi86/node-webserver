import type { CrontabSection, FrontListener, FrontSetOptions, PrimaryMessage } from '../types';
import createFrontServices from './create-front-services';
import createFrontSupervisor from './create-front-supervisor';
import createMetricsExchange from './create-metrics-exchange';
import createReloadRounds from './create-reload-rounds';

/** The fronts that serve one configuration, with their supervision and the reloads of their servers. A change of the configuration starts another set next to it. */
const createFrontSet = ({ plan, fork, logger, services, watch, onStale, onRecount, onCrontabs }: FrontSetOptions) => {
  const rounds = createReloadRounds({
    logger,
    send: (message, index) => supervisor.send(message, index),
    kill: (index) => supervisor.kill(index),
    watch: plan.settings.watchServers ? watch : undefined,
    onRecount,
  });
  let crontabs: CrontabSection[] = [];
  const note = (next: CrontabSection[]) => {
    crontabs = next;
    onCrontabs();
  };
  const listener: FrontListener = {
    serving: (index, report) => {
      rounds.serving(index, report);
      note(report.crontabs);
    },
    message: (index, message) => {
      rounds.message(index, message);
      if (message.nodeWebserver === 'files') note(message.crontabs);
    },
    exited: rounds.exited,
  };
  const supervisor = createFrontSupervisor({
    count: plan.frontCount,
    release: plan.release,
    fork,
    logger,
    // what the fronts learn of each other is between the ones of this set
    services: createFrontServices([services, createMetricsExchange()]),
    onStale,
    listener,
  });
  const stop = (message: PrimaryMessage, timeout: number) => {
    rounds.stop();
    return supervisor.stop(message, timeout);
  };

  return {
    /** resolves once all fronts serve, and rejects when one of them does not start, with all of them stopped */
    start: () =>
      supervisor.start().then(rounds.start, (error) => {
        rounds.stop();
        throw error;
      }),
    stop,
    reload: rounds.request,
    isEmpty: supervisor.isEmpty,
    getCrontabs: () => crontabs,
  };
};

export default createFrontSet;
