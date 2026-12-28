import { setTimeout } from 'node:timers/promises';
import { startFakeGithub } from '../test-helpers/fake-github';
import { createGithubRequest } from './create-github-request';

jest.mock('node:timers/promises', () => ({ setTimeout: jest.fn() }));

describe('createGithubRequest', () => {
  let github: Awaited<ReturnType<typeof startFakeGithub>>;

  beforeAll(async () => {
    github = await startFakeGithub(({ path }) => {
      if (path === '/empty') return { status: 201, body: undefined };

      return path === '/missing' ? { status: 404, body: { message: 'Not Found' } } : { body: { behind_by: 1 } };
    });
  });

  afterAll(() => github.stop());

  it('sends the token, the method and the body, and gives the parsed answer', async () => {
    await expect(createGithubRequest('secret', github.url)('/repos/a/b', { method: 'PUT', body: '{}' })).resolves.toEqual({ behind_by: 1 });
    expect(github.calls).toContainEqual({ method: 'PUT', path: '/repos/a/b', authorization: 'Bearer secret', body: '{}' });
  });

  it('takes an answer without a body as an empty one', async () => {
    await expect(createGithubRequest('secret', github.url)('/empty')).resolves.toEqual({});
  });

  it('fails for a status that is not ok, with the method, the status and the answer', async () => {
    await expect(createGithubRequest('secret', github.url)('/missing')).rejects.toThrow('GET /missing answered 404: {"message":"Not Found"}');
    await expect(createGithubRequest('secret', github.url)('/missing', { method: 'DELETE' })).rejects.toThrow('DELETE /missing answered 404');
  });
});

describe('createGithubRequest with too many requests', () => {
  const tooMany = (headers?: Record<string, string>) => new Response('slow down', { status: 429, headers });
  const fetchMock = jest.spyOn(globalThis, 'fetch');

  beforeEach(() => jest.clearAllMocks());

  afterAll(() => fetchMock.mockRestore());

  it('makes the call again after the time of retry-after, or a default one, and not longer than the limit', async () => {
    fetchMock
      .mockResolvedValueOnce(tooMany({ 'retry-after': '2' }))
      .mockResolvedValueOnce(tooMany())
      .mockResolvedValueOnce(tooMany({ 'retry-after': '3600' }))
      .mockResolvedValueOnce(new Response('{"behind_by":1}'));

    await expect(createGithubRequest('secret', 'http://github')('/repos/a/b')).resolves.toEqual({ behind_by: 1 });
    expect(jest.mocked(setTimeout).mock.calls).toEqual([[2000], [5000], [60000]]);
  });

  it('fails when every attempt is answered with 429', async () => {
    fetchMock.mockImplementation(async () => tooMany());

    await expect(createGithubRequest('secret', 'http://github')('/repos/a/b')).rejects.toThrow('GET /repos/a/b answered 429: slow down');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
