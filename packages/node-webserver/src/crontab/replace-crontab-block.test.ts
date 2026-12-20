import replaceCrontabBlock from './replace-crontab-block';

describe('replaceCrontabBlock', () => {
  const sections = [{ server: 'a.localhost (http)', lines: ['@daily true'] }];
  const block = '# BEGIN node-webserver id\n# a.localhost (http)\n@daily true\n# END node-webserver id\n';

  it('adds the block after the entries of the user', () => {
    expect(replaceCrontabBlock('', 'id', sections)).toBe(block);
    expect(replaceCrontabBlock('PATH=/bin\n\n@daily mine\n', 'id', sections)).toBe(`PATH=/bin\n\n@daily mine\n${block}`);
  });

  it('replaces the block where it is, and leaves the ones of others', () => {
    const other = '# BEGIN node-webserver id2\n@daily other\n# END node-webserver id2\n';
    const crontab = `@daily before\n# BEGIN node-webserver id\n@daily old\n# END node-webserver id\n${other}`;

    expect(replaceCrontabBlock(crontab, 'id', sections)).toBe(`@daily before\n${block}${other}`);
  });

  it('takes the block out when there is no section', () => {
    expect(replaceCrontabBlock(`@daily mine\n${block}`, 'id', [])).toBe('@daily mine\n');
    expect(replaceCrontabBlock(block, 'id', [])).toBe('');
  });

  it('leaves a crontab without a block as it is when there is no section', () => {
    expect(replaceCrontabBlock('@daily mine', 'id', [])).toBe('@daily mine');
  });

  it('refuses a block without an end, as it cannot tell what is of it', () => {
    expect(() => replaceCrontabBlock('# BEGIN node-webserver id\n@daily mine\n', 'id', sections)).toThrow('without');
  });
});
