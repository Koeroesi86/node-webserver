import { StaticOptionsEnv } from '../constants';
import type { StaticOptions } from '../types';
import normalizeStaticOptions from './normalize-static-options';

/** The spawn options of the static worker, which reads its own options from the environment as JSON. Invalid ones throw, so that nothing was started yet. */
const createStaticWorkerOptions = (staticOptions: StaticOptions | undefined, inheritedEnv: () => NodeJS.ProcessEnv) => {
  const serialized = staticOptions && JSON.stringify(normalizeStaticOptions(staticOptions));

  // the environment is always given, as a process started without one gets all of it
  return () => ({ cwd: process.cwd(), env: { ...inheritedEnv(), ...(serialized && { [StaticOptionsEnv]: serialized }) } });
};

export default createStaticWorkerOptions;
