import resolveRegisteredTarget from './resolve-registered-target';

describe('resolveRegisteredTarget', () => {
  const resolve = (body: unknown) => resolveRegisteredTarget(body, '203.0.113.7', { port: 8080 });

  it.each([
    ['nothing', undefined],
    ['null', JSON.parse('null')],
    ['a list', ['http://203.0.113.7']],
    ['a string', 'http://203.0.113.7'],
    ['a number', 8080],
  ])('refuses %s as a body', (_, body) => {
    expect(resolve(body)).toEqual({ status: 400, error: 'The body must be a JSON object.' });
  });

  it.each(['http://user@203.0.113.7', 'http://user:password@203.0.113.7', 'http://:password@203.0.113.7'])('refuses the credentials of %s', (target) => {
    expect(resolve({ target })).toEqual({ status: 400, error: 'The target must not hold credentials.' });
  });
});
