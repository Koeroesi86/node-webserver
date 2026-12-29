import fs from 'fs';
import os from 'os';
import path from 'path';
import tls from 'tls';
import createInstanceHandler from './create-instance-handler';
import loadInstances from './load-instances';
import createMockLogger from '../observability/mock-logger.test-helper';
import type { ServerConfig } from '../types';

// a server starts processes, a handler that remembers whether it was stopped is enough here
// the files of the certificates are no real ones here, an empty context stands in for theirs
jest.mock('../problems/find-certificate-problems', () => ({ __esModule: true, default: () => [] }));
// a crontab is a problem on Windows, where the tests also run: they are about the files it loads
jest.mock('../problems/find-crontab-problems', () => {
  const actual = jest.requireActual('../problems/find-crontab-problems');
  return { __esModule: true, default: (server: object, name: string) => actual.default(server, name, 'linux') };
});
jest.mock('./create-instance-handler', () => ({ __esModule: true, default: jest.fn(() => ({ handler: jest.fn(), close: jest.fn() })) }));

describe('loadInstances', () => {
  let folder: string;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'load-instances-'));
    jest.mocked(createInstanceHandler).mockClear();
  });

  afterEach(() => {
    fs.rmSync(folder, { recursive: true, force: true });
    jest.restoreAllMocks();
  });

  // the tests have a module registry of their own, which keeps the modules whatever node does with its cache, and knows nothing of the modules a module loaded:
  // it is emptied here, as the server empties the cache of node. The integration test loads a server again in node itself, with a module it loads.
  const write = (name: string, content: string) => {
    jest.resetModules();
    const file = path.join(folder, name);
    fs.writeFileSync(file, content);
    return file;
  };
  const server = (name: string, hostname: string) => write(name, `module.exports = { hostname: '${hostname}', protocol: 'http' };`);

  it('collects the variables that hold a token before it starts any server', () => {
    const first = server('first.js', 'first.localhost');
    const proxy = write(
      'proxy.js',
      "module.exports = { hostname: 'b.localhost', protocol: 'http', type: 'proxy', proxyOptions: { dynamic: { tokenEnv: 'LOAD_TEST_TOKEN' } } };"
    );
    process.env.LOAD_TEST_TOKEN = 'secret';
    const hiddenEnv = new Set<string>();
    const hiddenAtStart: string[][] = [];
    jest.mocked(createInstanceHandler).mockImplementationOnce(() => {
      hiddenAtStart.push(Array.from(hiddenEnv));
      return { handler: jest.fn(), close: jest.fn() };
    });

    loadInstances([first, proxy], [], createMockLogger(), { hiddenEnv });
    delete process.env.LOAD_TEST_TOKEN;

    // the first server is started first, the one that names the variable after it
    expect(hiddenAtStart).toEqual([['LOAD_TEST_TOKEN']]);
  });

  it('reads the crontab of a server next to its file, and keeps the server that runs when only the crontab file changes', () => {
    write('jobs.crontab', '# nightly\n\n@daily true\n');
    const source = write('server.js', "module.exports = { hostname: 'a.localhost', protocol: 'http', crontab: './jobs.crontab' };");
    const file = path.join(folder, 'jobs.crontab');

    const first = loadInstances([source], [], createMockLogger());

    expect(first[0].instance.crontab).toBe(file);
    expect(first[0].crontab).toEqual(['# nightly', '@daily true']);
    expect(first[0].files).toContain(file);
    expect(loadInstances([source], first, createMockLogger())[0]).toBe(first[0]);

    fs.writeFileSync(file, '@hourly true');

    const second = loadInstances([source], first, createMockLogger());

    // the server runs on, only its jobs are others
    expect(second[0]).toBe(first[0]);
    expect(second[0].crontab).toEqual(['@hourly true']);
  });

  it('starts the path of a server of the configuration at the folder of its file, and says which crontab files to watch also when they are refused', () => {
    const want = jest.fn();
    const servers: ServerConfig[] = [{ hostname: 'a.localhost', protocol: 'http', crontab: 'missing.crontab' }];

    expect(() => loadInstances(servers, [], createMockLogger(), { want, configurationFile: path.join(folder, 'configuration.js') })).toThrow();

    expect(want).toHaveBeenCalledWith([path.join(folder, 'missing.crontab')]);
  });

  it('loads the servers of the files and the ones of the configuration', () => {
    const inline: ServerConfig = { hostname: 'inline.localhost', protocol: 'http' };

    const loaded = loadInstances([server('a.js', 'a.localhost'), inline], [], createMockLogger());

    expect(loaded.map(({ instance }) => instance.hostname)).toEqual(['a.localhost', 'inline.localhost']);
    expect(createInstanceHandler).toHaveBeenCalledTimes(2);
  });

  it('gives an acme server the files of its certificate, and loads it before the certificate is there', () => {
    const acme = { email: 'admin@example.com', storagePath: path.join(folder, 'acme') };
    const definition: ServerConfig = { hostname: 'secure.example.com', protocol: 'https', acme };

    const [loaded] = loadInstances([definition], [], createMockLogger());

    expect(loaded.instance).toMatchObject({
      key: path.join(acme.storagePath, 'secure.example.com', 'privkey.pem'),
      cert: path.join(acme.storagePath, 'secure.example.com', 'fullchain.pem'),
    });
    expect(loaded.runtime.secureContext).toBeUndefined();
    expect(definition.key).toBeUndefined();
  });

  it('leaves out a file that does not exist', () => {
    expect(loadInstances([path.join(folder, 'missing.js')], [], createMockLogger())).toEqual([]);
  });

  it('keeps a server whose files did not change, with what it started', () => {
    const inline: ServerConfig = { hostname: 'inline.localhost', protocol: 'http' };
    const servers = [server('a.js', 'a.localhost'), inline];
    const previous = loadInstances(servers, [], createMockLogger());

    const loaded = loadInstances(servers, previous, createMockLogger());

    expect(loaded).toEqual(previous);
    expect(loaded[0]).toBe(previous[0]);
    expect(loaded[1]).toBe(previous[1]);
    expect(createInstanceHandler).toHaveBeenCalledTimes(2);
  });

  it('picks up a changed file, and leaves stopping the old server to the caller', () => {
    const file = server('a.js', 'a.localhost');
    const previous = loadInstances([file], [], createMockLogger());
    server('a.js', 'b.localhost');

    const loaded = loadInstances([file], previous, createMockLogger());

    expect(loaded[0].instance.hostname).toBe('b.localhost');
    expect(loaded[0]).not.toBe(previous[0]);
    expect(previous[0].close).not.toHaveBeenCalled();
  });

  it('loads a server again when a link on the way to its worker root or lambda points to another release', () => {
    const releases = ['one', 'two'].map((name) => {
      fs.mkdirSync(path.join(folder, name));
      fs.writeFileSync(path.join(folder, name, 'main.js'), 'same');
      return path.join(folder, name);
    });
    const link = path.join(folder, 'build');
    fs.symlinkSync(releases[0], link, 'dir');
    const file = write(
      'a.js',
      `module.exports = [
        { hostname: 'w.localhost', protocol: 'http', type: 'worker', options: { root: ${JSON.stringify(link)} } },
      ][0];`
    );
    const lambda = write(
      'b.js',
      `module.exports = { hostname: 'l.localhost', protocol: 'http', type: 'lambda', lambdaOptions: { lambda: ${JSON.stringify(path.join(link, 'main.js'))} } };`
    );
    const previous = loadInstances([file, lambda], [], createMockLogger());

    expect(loadInstances([file, lambda], previous, createMockLogger())).toEqual(previous);

    fs.rmSync(link);
    fs.symlinkSync(releases[1], link, 'dir');
    const loaded = loadInstances([file, lambda], previous, createMockLogger());

    expect(loaded[0]).not.toBe(previous[0]);
    expect(loaded[1]).not.toBe(previous[1]);
  });

  it('loads a server again when the file of its lambda changes, also without a link', () => {
    const handler = path.join(folder, 'handler.js');
    fs.writeFileSync(handler, 'one');
    const file = write(
      'a.js',
      `module.exports = { hostname: 'l.localhost', protocol: 'http', type: 'lambda', lambdaOptions: { lambda: ${JSON.stringify(handler)} } };`
    );
    const previous = loadInstances([file], [], createMockLogger());
    fs.writeFileSync(handler, 'two');

    expect(loadInstances([file], previous, createMockLogger())[0]).not.toBe(previous[0]);
  });

  it('loads a server again when an index file under its worker root changes, without a route naming it', () => {
    const root = path.join(folder, 'site');
    fs.mkdirSync(path.join(root, 'api'), { recursive: true });
    fs.writeFileSync(path.join(root, 'api', 'index.js'), 'one');
    const file = write(
      'a.js',
      `module.exports = { hostname: 'w.localhost', protocol: 'http', type: 'worker', options: { root: ${JSON.stringify(root)}, index: ['index.js'] } };`
    );
    const previous = loadInstances([file], [], createMockLogger());

    expect(loadInstances([file], previous, createMockLogger())[0]).toBe(previous[0]);

    fs.writeFileSync(path.join(root, 'api', 'index.js'), 'two');

    expect(loadInstances([file], previous, createMockLogger())[0]).not.toBe(previous[0]);
  });

  it('drops a server whose file was removed', () => {
    const file = server('a.js', 'a.localhost');
    const previous = loadInstances([file, server('b.js', 'b.localhost')], [], createMockLogger());
    fs.rmSync(file);

    const loaded = loadInstances([file, path.join(folder, 'b.js')], previous, createMockLogger());

    expect(loaded.map(({ instance }) => instance.hostname)).toEqual(['b.localhost']);
  });

  it('throws for a broken file, without starting anything', () => {
    const file = server('a.js', 'a.localhost');
    const previous = loadInstances([file, server('b.js', 'b.localhost')], [], createMockLogger());
    write('b.js', 'module.exports = {');
    server('a.js', 'c.localhost');

    expect(() => loadInstances([file, path.join(folder, 'b.js')], previous, createMockLogger())).toThrow('Unexpected');
    expect(createInstanceHandler).toHaveBeenCalledTimes(2);
  });

  it('throws for a file that does not export a server', () => {
    expect(() => loadInstances([write('a.js', `module.exports = { hostname: 'a.localhost' };`)], [], createMockLogger())).toThrow('does not export a server');
  });

  it('stops the servers it started when another one fails to start', () => {
    const close = jest.fn();
    jest
      .mocked(createInstanceHandler)
      .mockReturnValueOnce({ handler: jest.fn(), close })
      .mockImplementationOnce(() => {
        throw new Error('options are required');
      });

    expect(() => loadInstances([server('a.js', 'a.localhost'), server('b.js', 'b.localhost')], [], createMockLogger())).toThrow('options are required');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('reads the certificates again for the servers that are kept, and starts nothing when one cannot be read', () => {
    const key = write('key.pem', 'key');
    const cert = write('cert.pem', 'one');
    const file = write('a.js', `module.exports = { hostname: 'a.localhost', protocol: 'https', key: ${JSON.stringify(key)}, cert: ${JSON.stringify(cert)} };`);
    const emptyContext = tls.createSecureContext();
    const createSecureContext = jest.spyOn(tls, 'createSecureContext').mockReturnValue(emptyContext);
    const previous = loadInstances([file], [], createMockLogger());
    write('cert.pem', 'two');

    const loaded = loadInstances([file], previous, createMockLogger());
    fs.rmSync(cert);

    expect(loaded[0]).toBe(previous[0]);
    expect(createSecureContext).toHaveBeenLastCalledWith(expect.objectContaining({ cert: 'two' }));
    expect(() => loadInstances([file], loaded, createMockLogger())).toThrow('cert is not a file');
    expect(createInstanceHandler).toHaveBeenCalledTimes(1);
  });

  it('throws with the problems of all the servers before it starts any, and logs the warnings of the ones that start', () => {
    const logger = createMockLogger();
    const valid: ServerConfig = { hostname: 'a.localhost', protocol: 'http' };

    expect(() =>
      loadInstances([valid, { ...valid, hostname: 'b.localhost', typo: 1 }, { ...valid, hostname: 'c.localhost', typo: 1 }] as ServerConfig[], [], logger)
    ).toThrow(/typo is not a setting\nerror: http:\/\/c.localhost typo is not a setting/);
    expect(createInstanceHandler).not.toHaveBeenCalled();

    loadInstances([valid], [], logger, { configuration: { statsDomain: 'a.localhost' } });
    expect(logger.warning).toHaveBeenCalledWith(expect.stringContaining('statsDomain'));
  });
});

describe('a server defined in the configuration', () => {
  let folder: string;

  beforeEach(() => (folder = fs.mkdtempSync(path.join(os.tmpdir(), 'inline-server-'))));
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  const lambdaServer = () => {
    const lambda = path.join(folder, 'lambda.js');
    fs.writeFileSync(lambda, 'exports.handler = async () => ({ statusCode: 200 });');
    const server: ServerConfig = { hostname: 'inline.localhost', protocol: 'http', type: 'lambda', lambdaOptions: { lambda } };
    return { server, lambda };
  };

  it('is kept while the files of its workers and lambdas stay as they are', async () => {
    const { server } = lambdaServer();
    const running = loadInstances([server], [], createMockLogger());

    expect(loadInstances([server], running, createMockLogger())).toEqual(running);
    await running[0].close(0);
  });

  it('is loaded again when the file of its lambda changes', async () => {
    const { server, lambda } = lambdaServer();
    const running = loadInstances([server], [], createMockLogger());

    fs.writeFileSync(lambda, 'exports.handler = async () => ({ statusCode: 201 });');
    const [next] = loadInstances([server], running, createMockLogger());

    expect(next).not.toBe(running[0]);
    expect(next.files).toEqual([lambda]);
    await Promise.all([running[0].close(0), next.close(0)]);
  });

  it('reports settings of the wrong type as problems of the server', () => {
    const server: ServerConfig = {
      hostname: 'wrong.localhost',
      protocol: 'http',
      type: 'worker',
      options: JSON.parse('{ "root": ".", "routes": 5 }'),
    };

    expect(() => loadInstances([server], [], createMockLogger())).toThrow('The configuration has problems');
  });
});

describe('the servers of a front', () => {
  const lambda: ServerConfig = {
    hostname: 'lambda.localhost',
    protocol: 'http',
    type: 'lambda',
    lambdaOptions: { lambda: __filename, limit: 2 },
  };

  beforeEach(() => jest.spyOn(os, 'availableParallelism').mockReturnValue(8));
  afterEach(() => jest.restoreAllMocks());

  it('load when they run on the fronts the server was started with, and keep their definition as it is', async () => {
    const [loaded] = loadInstances([lambda], [], createMockLogger(), { configuration: { frontProcesses: 2 }, front: { index: 0, count: 2 } });

    await loaded.close(0);
    expect(loaded.instance.lambdaOptions?.limit).toBe(2);
  });

  it('are refused when their limits would run them on another number of fronts', () => {
    const shared = { configuration: { frontProcesses: 4 }, front: { index: 0, count: 4 } };

    expect(() => loadInstances([lambda], [], createMockLogger(), shared)).toThrow('2 front processes instead of 4, which takes new ones');
  });
});
