import createPermissionFlags from './create-permission-flags';

describe('createPermissionFlags', () => {
  const flagsOf = (flags: string[], prefix: string) => flags.filter((flag) => flag.startsWith(prefix));

  it('lets a process read everything and write only in the folders it is given', () => {
    const flags = createPermissionFlags({ read: '*', write: ['/tmp/a/tmp', '/tmp/a/storage'] });

    expect(flagsOf(flags, '--allow-fs-read')).toEqual(['--allow-fs-read=*']);
    expect(flagsOf(flags, '--allow-fs-write')).toEqual(['--allow-fs-write=/tmp/a/tmp', '--allow-fs-write=/tmp/a/storage']);
    expect(flags[0]).toMatch(/^--(experimental-)?permission$/);
  });

  it('gives each folder to read its own flag, so that a comma in a path is not a list', () => {
    const flags = createPermissionFlags({ read: ['/srv/a,b', '/srv/c'], write: [] });

    expect(flagsOf(flags, '--allow-fs-read')).toEqual(['--allow-fs-read=/srv/a,b', '--allow-fs-read=/srv/c']);
    expect(flagsOf(flags, '--allow-fs-write')).toEqual([]);
  });

  it('only uses flags that the running node knows', () => {
    createPermissionFlags({ read: ['/tmp/a'], write: ['/tmp/a'] }).forEach((flag) =>
      expect(process.allowedNodeEnvironmentFlags.has(flag.split('=')[0])).toBe(true)
    );
  });
});
