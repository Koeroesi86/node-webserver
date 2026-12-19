import type { WorkerRequestEvent } from '@koeroesi86/node-worker/pool';
import fs from 'fs/promises';
import serveDirectory from './serve-directory';

describe('serveDirectory', () => {
  afterEach(() => jest.restoreAllMocks());

  it('answers 404 for a folder that cannot be read, without saying why', async () => {
    jest.spyOn(fs, 'readdir').mockRejectedValue(new Error('EACCES: permission denied'));
    const callback = jest.fn();

    await serveDirectory({ path: '/closed/', httpMethod: 'GET' } as WorkerRequestEvent, '/root/closed', 'no-cache', callback);

    expect(callback).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 404 }));
    expect(JSON.stringify(callback.mock.calls)).not.toContain('EACCES');
  });
});
