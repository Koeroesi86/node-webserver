import isCronField from './is-cron-field';

describe('isCronField', () => {
  const month = { min: 1, max: 12, names: ['jan', 'feb', 'mar'] };

  it.each(['*', '*/5', '1', '12', '1-3', '1-12/2', '1,3,5-7', 'JAN', 'jan-mar'])('takes %s', (value) => {
    expect(isCronField(value, month)).toBe(true);
  });

  it.each(['0', '13', '3-1', '*/0', '5/2', 'april', '1-', '-1', '', '1,', 'a*'])('does not take %j', (value) => {
    expect(isCronField(value, month)).toBe(false);
  });
});
