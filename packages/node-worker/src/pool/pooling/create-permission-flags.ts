import type { PermissionFolders } from '../types';

const has = (flag: string) => process.allowedNodeEnvironmentFlags.has(flag);

/**
 * The flags that make a process read-only except for the folders it is given, with the permission model of node: the way the code of a function on AWS is read-only and only `/tmp` is writable.
 * A flag for each folder, not one with a list, as a comma is a separator in a list and a path may have one. It may start child processes, workers and addons as it can on AWS.
 * Nothing when the node running does not have the permission model.
 */
const createPermissionFlags = ({ read, write }: PermissionFolders) => {
  const permission = ['--permission', '--experimental-permission'].find(has);

  if (permission === undefined) return [];

  return [
    permission,
    ...[read].flat().map((folder) => `--allow-fs-read=${folder}`),
    ...write.map((folder) => `--allow-fs-write=${folder}`),
    ...['--allow-child-process', '--allow-worker', '--allow-addons'].filter(has),
    // these flags make node warn on every start of a process
    ...['--disable-warning'].filter(has).map((flag) => `${flag}=SecurityWarning`),
  ];
};

export default createPermissionFlags;
