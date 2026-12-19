import createConsoleBatcher from './create-console-batcher';

describe('createConsoleBatcher', () => {
  let consoleLog: jest.SpyInstance;

  beforeEach(() => {
    // a test that leaves a line waiting would otherwise have it written during the next one
    jest.useFakeTimers();
    consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('writes nothing before the turn of the event loop is over', () => {
    createConsoleBatcher().log(['a']);

    expect(consoleLog).not.toHaveBeenCalled();
  });

  it('writes the lines of a turn in one write, in order', () => {
    const batcher = createConsoleBatcher();

    batcher.log(['a']);
    batcher.log(['b', 1]);
    jest.runAllTimers();

    expect(consoleLog).toHaveBeenCalledTimes(1);
    expect(consoleLog).toHaveBeenCalledWith('a\nb 1');
  });

  it('puts the prefix in front of every line, after its placeholders are filled', () => {
    const batcher = createConsoleBatcher('[a] ');

    batcher.log(['%s is %i', 'one', 1]);
    batcher.log(['two']);
    batcher.flush();

    expect(consoleLog).toHaveBeenCalledWith('[a] one is 1\n[a] two');
  });

  it('writes the lines of the next turn in another write', () => {
    const batcher = createConsoleBatcher();

    batcher.log(['a']);
    jest.runAllTimers();
    batcher.log(['b']);
    jest.runAllTimers();

    expect(consoleLog).toHaveBeenNthCalledWith(1, 'a');
    expect(consoleLog).toHaveBeenNthCalledWith(2, 'b');
  });

  it('writes what waits when flushed, and not again afterwards', () => {
    const batcher = createConsoleBatcher();

    batcher.log(['a']);
    batcher.flush();
    jest.runAllTimers();
    batcher.flush();

    expect(consoleLog).toHaveBeenCalledTimes(1);
  });
});
