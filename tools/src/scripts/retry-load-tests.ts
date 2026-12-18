/**
 * Runs the load tests of a failed run again when the runner is to blame, for retry-load-tests.yml (tools/README.md#runners-that-fail).
 *
 * Usage: node retry-load-tests.js <run id>
 *
 * Environment:
 *  - GH_TOKEN, GITHUB_REPOSITORY: required, the token and the repository (`owner/name`)
 *  - GITHUB_API_URL: defaults to https://api.github.com
 */
import { retryLoadTests } from '../load-test';
import { readPullRequestTarget } from '../merge-queue';

retryLoadTests(readPullRequestTarget(process.env), process.argv[2])
  .then((message) => console.log(message))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
