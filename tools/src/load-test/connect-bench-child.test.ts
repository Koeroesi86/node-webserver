import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { connectBenchChild } from './connect-bench-child';
import { loadCreateChannel } from './load-create-channel';

jest.mock('./load-create-channel');

describe('connectBenchChild', () => {
  const answered = jest.fn();

  describe('over the IPC of node', () => {
    const create = () => {
      const child = Object.assign(new EventEmitter(), { send: jest.fn() });
      return { child, send: connectBenchChild(child as unknown as ChildProcess, 'ipc', answered) };
    };

    it('sends a request whose body is base64, and passes the answers on', () => {
      const { child, send } = create();

      send('7', Buffer.from('abc'));
      child.emit('message', { requestId: '7' });

      expect(child.send).toHaveBeenCalledWith({ type: 'REQUEST', requestId: '7', event: expect.objectContaining({ inlineBody: 'YWJj' }) });
      expect(answered).toHaveBeenCalledWith({ requestId: '7' });
    });

    it('sends no body for a request without one', () => {
      const { child, send } = create();

      send('8', undefined);

      expect(child.send.mock.calls[0][0].event).not.toHaveProperty('inlineBody');
    });
  });

  describe('over the socket pair of the server', () => {
    it('sends the body as it is through the channel it made of the socket', () => {
      const socket = new PassThrough();
      const channel = { send: jest.fn() };
      const createChannel = jest.fn(() => channel);
      jest.mocked(loadCreateChannel).mockReturnValue(createChannel as never);

      const send = connectBenchChild({ stdio: [null, null, null, socket] } as unknown as ChildProcess, 'socket', answered);
      send('1', Buffer.from('abc'));
      send('2', undefined);

      expect(createChannel).toHaveBeenCalledWith(socket, answered);
      expect(channel.send).toHaveBeenNthCalledWith(1, { type: 'REQUEST', requestId: '1', event: expect.objectContaining({ body: Buffer.from('abc') }) });
      expect(channel.send.mock.calls[1][0].event).not.toHaveProperty('body');
    });

    it('fails when the child has no channel', () => {
      expect(() => connectBenchChild({ stdio: [null, null, null, null] } as unknown as ChildProcess, 'socket', answered)).toThrow('The child has no channel.');
    });
  });
});
