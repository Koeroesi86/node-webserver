import { StaticOptionsEnv } from '../constants';
import createStaticWorkerOptions from './create-static-worker-options';

describe('createStaticWorkerOptions', () => {
  const inherited = () => ({ PATH: '/bin' });

  it('starts the worker in the current folder, with the environment it is given and nothing else', () => {
    // without one a process gets the whole environment of this one
    expect(createStaticWorkerOptions(undefined, inherited)()).toEqual({ cwd: process.cwd(), env: { PATH: '/bin' } });
  });

  it('hands the normalized options to the worker as JSON in its environment', () => {
    const { env } = createStaticWorkerOptions({ listDirectories: true }, inherited)();
    const options = JSON.parse(env?.[StaticOptionsEnv] ?? '');

    expect(options).toEqual(expect.objectContaining({ listDirectories: true }));
    expect(env).toEqual(expect.objectContaining({ PATH: '/bin' }));
  });

  it('throws for options that are not valid', () => {
    expect(() => createStaticWorkerOptions({ cacheControl: [{ value: '' }] }, inherited)).toThrow();
  });
});
