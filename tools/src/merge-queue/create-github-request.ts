import { setTimeout } from 'node:timers/promises';
import { RATE_LIMIT_ATTEMPTS, RATE_LIMIT_DELAY_SECONDS, RATE_LIMIT_MAX_DELAY_SECONDS } from '../constants/merge-queue';
import type { GithubRequest, GithubRequestOptions } from '../types/merge-queue';

/** requests to the api of GitHub with the token, made again after a wait when GitHub answers that there are too many */
export const createGithubRequest = (token: string, apiUrl: string): GithubRequest => {
  const send = async <T>(path: string, options: GithubRequestOptions | undefined, attempt: number): Promise<T> => {
    const response = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });

    if (response.status === 429 && attempt < RATE_LIMIT_ATTEMPTS) {
      const seconds = Number(response.headers.get('retry-after')) || RATE_LIMIT_DELAY_SECONDS;
      await setTimeout(Math.min(seconds, RATE_LIMIT_MAX_DELAY_SECONDS) * 1000);

      return send<T>(path, options, attempt + 1);
    }

    if (!response.ok) {
      throw new Error(`${options?.method ?? 'GET'} ${path} answered ${response.status}: ${await response.text()}`);
    }

    // rerun-failed-jobs may answer with no body
    return JSON.parse((await response.text()) || '{}');
  };

  return <T>(path: string, options?: GithubRequestOptions) => send<T>(path, options, 1);
};
