import translateCronLine from './translate-cron-line';

describe('translateCronLine', () => {
  it.each([
    ['*/5 * * * * run it', ['/sc', 'minute', '/mo', '5']],
    ['30 * * * * run it', ['/sc', 'hourly', '/mo', '1', '/st', '00:30']],
    ['5 3 * * * run it', ['/sc', 'daily', '/st', '03:05']],
    ['0 4 * * 1 run it', ['/sc', 'weekly', '/d', 'MON', '/st', '04:00']],
    ['0 4 * * sun run it', ['/sc', 'weekly', '/d', 'SUN', '/st', '04:00']],
    ['0 4 * * 7 run it', ['/sc', 'weekly', '/d', 'SUN', '/st', '04:00']],
    ['15 2 10 * * run it', ['/sc', 'monthly', '/d', '10', '/st', '02:15']],
    ['@reboot run it', ['/sc', 'onstart']],
    ['@daily run it', ['/sc', 'daily', '/st', '00:00']],
    ['@weekly run it', ['/sc', 'weekly', '/d', 'SUN', '/st', '00:00']],
  ])('translates %s', (line, schedule) => {
    expect(translateCronLine(line)).toEqual({ task: { schedule, command: 'run it' } });
  });

  it('keeps the spaces of the command', () => {
    expect(translateCronLine('@daily  node  script.js --a  b')).toMatchObject({ task: { command: 'node  script.js --a  b' } });
  });

  it.each(['0 4 * * 1-5 run it', '0 4,16 * * * run it', '0 4 * 6 * run it', '0 4 1 * 1 run it', '*/5 3 * * * run it', '@yearly run it', '@annually run it'])(
    'says which times it cannot take: %s',
    (line) => {
      expect(translateCronLine(line)).toEqual({ problem: expect.stringContaining('Task Scheduler') });
    }
  );

  it('refuses a percent sign and a command that is too long', () => {
    expect(translateCronLine('@daily date +%Y')).toEqual({ problem: expect.stringContaining('%') });
    expect(translateCronLine(`@daily ${'a'.repeat(300)}`)).toEqual({ problem: expect.stringContaining('longer') });
  });

  it('has nothing for a comment and a blank line', () => {
    expect(translateCronLine('# nightly')).toBeUndefined();
    expect(translateCronLine('  ')).toBeUndefined();
  });
});
