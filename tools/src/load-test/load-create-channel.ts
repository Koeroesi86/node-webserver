/** The channel of the built worker pool of node-worker, the one the server and its workers use, so it is measured as it is and not a copy of it. Needs `pnpm build`. */
export const loadCreateChannel = (): typeof import('@koeroesi86/node-worker/pool').createChannel => require('@koeroesi86/node-worker/pool').createChannel;
