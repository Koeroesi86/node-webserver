import { mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/**
 * The folders of one worker process: `tmp` is the only place it can write to (its `/tmp`), in a `root` that goes with it.
 * They are named after the server that made them and the id of the worker, so that another server never touches them (see `sweepWorkerFolders`).
 * They are made before the worker starts: it cannot be told when it will want to write.
 */
const createWorkerFolder = ({ prefix, id, base = tmpdir() }: { prefix: string; id: string; base?: string }) => {
  const root = join(base, `${prefix}${process.pid}-${id}`);
  const tmp = join(root, 'tmp');
  // for its user only, as the folder of the system is shared (what mkdtemp gave the lambdas before)
  mkdirSync(tmp, { recursive: true, mode: 0o700 });

  return { root, tmp };
};

export default createWorkerFolder;
