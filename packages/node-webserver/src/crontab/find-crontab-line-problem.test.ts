import findCrontabLineProblem from './find-crontab-line-problem';

describe('findCrontabLineProblem', () => {
  it.each(['', '   ', '# a comment', '*/5 * * * * curl -fsS http://127.0.0.1/', '0 3 * jan sun echo a=b % input', '@reboot /usr/bin/true'])(
    'has nothing against %j',
    (line) => {
      expect(findCrontabLineProblem(line)).toBeUndefined();
    }
  );

  it.each([
    ['PATH=/usr/bin', 'sets a variable'],
    ['MAILTO = ""', 'sets a variable'],
    ['# END node-webserver /srv/configuration.js', 'looks like'],
    ['* * * * * echo \r* * * * * echo', 'control character'],
    ['60 * * * * true', 'no minute'],
    ['* * * * 8 true', 'no day of week'],
    ['* * * * *', 'no command'],
    ['@daily', 'no command'],
    ['@often true', 'starts with @often'],
    ['run this', 'no command'],
  ])('refuses %j', (line, reason) => {
    expect(findCrontabLineProblem(line)).toContain(reason);
  });
});
