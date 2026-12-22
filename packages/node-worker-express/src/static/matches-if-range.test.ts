import matchesIfRange from './matches-if-range';

const modified = Date.UTC(2026, 0, 2, 3, 4, 5, 678);

describe('matchesIfRange', () => {
  it('matches without the header', () => {
    expect(matchesIfRange(undefined, 'W/"a"', modified)).toBe(true);
  });

  it.each(['W/"a"', '"a"'])('matches the validator %s', (header) => {
    expect(matchesIfRange(header, 'W/"a"', modified)).toBe(true);
  });

  it('does not match another validator', () => {
    expect(matchesIfRange('"b"', 'W/"a"', modified)).toBe(false);
  });

  it('matches the modification date, to the second', () => {
    expect(matchesIfRange(new Date(modified).toUTCString(), 'W/"a"', modified)).toBe(true);
    expect(matchesIfRange(new Date(modified - 5000).toUTCString(), 'W/"a"', modified)).toBe(false);
  });

  it('matches the date of Last-Modified for a time in the last half millisecond of a second, which node shows as the next second', () => {
    const lateInSecond = 1000999.6;

    expect(matchesIfRange(new Date(Math.round(lateInSecond)).toUTCString(), 'W/"a"', lateInSecond)).toBe(true);
  });

  it('does not match what is neither', () => {
    expect(matchesIfRange('yesterday-ish', 'W/"a"', modified)).toBe(false);
  });
});
