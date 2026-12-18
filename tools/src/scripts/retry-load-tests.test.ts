import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { startFakeGithub } from '../test-helpers/fake-github';

const script = resolve(__dirname, '../../dist/scripts/retry-load-tests.js');

describe('retry-load-tests script', () => {
  let github: Awaited<ReturnType<typeof startFakeGithub>>;

  beforeAll(async () => {
    github = await startFakeGithub(() => ({ body: { status: 'completed', conclusion: 'success' } }));
  });

  afterAll(() => github.stop());

  // not spawnSync, which would block the server that answers the script
  const run = (env: NodeJS.ProcessEnv) =>
    promisify(execFile)('node', [script, '7'], { env: { ...process.env, GITHUB_REPOSITORY: 'owner/name', GITHUB_API_URL: github.url, ...env } });

  it('looks at the run it is given and says what it did', async () => {
    await expect(run({ GH_TOKEN: 'secret' })).resolves.toMatchObject({ stdout: 'Run 7 has not failed, nothing to do\n' });
    expect(github.calls).toContainEqual(expect.objectContaining({ path: '/repos/owner/name/actions/runs/7', authorization: 'Bearer secret' }));
  });

  it('fails without a token', async () => {
    await expect(run({ GH_TOKEN: '' })).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('GH_TOKEN is not set') });
  });
});
