import http from 'http';
import type { Socket } from 'net';
import retireAgent from './retire-agent';

describe('retireAgent', () => {
  it('destroys the connections that are idle already', () => {
    const idle = { destroy: jest.fn() } as unknown as Socket;
    const agent = Object.assign(new http.Agent(), { freeSockets: { 'localhost:80': [idle] } });

    retireAgent(agent);

    expect(idle.destroy).toHaveBeenCalledTimes(1);
  });

  it('destroys a connection once the request on it is answered, instead of keeping it for another', () => {
    const agent = new http.Agent();
    const busy = { destroy: jest.fn() } as unknown as Socket;
    const listeners = agent.listeners('free').length;

    retireAgent(agent);
    const [retire] = agent.listeners('free').slice(listeners);
    expect(busy.destroy).not.toHaveBeenCalled();
    retire(busy);

    expect(agent.listeners('free')).toHaveLength(listeners + 1);
    expect(busy.destroy).toHaveBeenCalledTimes(1);
  });
});
