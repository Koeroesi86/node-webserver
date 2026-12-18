import { createChannel } from '@koeroesi86/node-worker/pool';
import { loadCreateChannel } from './load-create-channel';

describe('loadCreateChannel', () => {
  it('is the channel of the pool that the server uses, not a copy of it', () => {
    expect(loadCreateChannel()).toBe(createChannel);
  });
});
