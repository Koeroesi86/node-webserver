import omitEnvironment from './omit-environment';

describe('omitEnvironment', () => {
  const env = { PATH: '/bin', Secret_Token: 'x' };

  it('leaves out the named variables', () => {
    expect(omitEnvironment(env, ['Secret_Token', 'NOT_SET'], 'linux')).toEqual({ PATH: '/bin' });
  });

  it('tells the case of a name apart, except on Windows', () => {
    expect(omitEnvironment(env, ['SECRET_TOKEN'], 'linux')).toEqual(env);
    expect(omitEnvironment(env, ['SECRET_TOKEN'], 'win32')).toEqual({ PATH: '/bin' });
  });
});
