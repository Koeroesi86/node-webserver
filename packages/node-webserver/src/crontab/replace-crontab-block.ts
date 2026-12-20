import type { CrontabSection } from '../types';

/**
 * The crontab with the block of `id` holding the sections, where it was before, or at the end. No section takes the block out.
 * Everything else is left as it is. Throws for a block without an end, as there is no telling which lines are of it then.
 */
const replaceCrontabBlock = (crontab: string, id: string, sections: CrontabSection[]): string => {
  const begin = `# BEGIN node-webserver ${id}`;
  const end = `# END node-webserver ${id}`;
  const lines = crontab
    .replace(/\n$/, '')
    .split('\n')
    .filter((line, index, all) => all.length > 1 || line);
  const first = lines.indexOf(begin);

  if (first < 0 && !sections.length) return crontab;

  const last = first < 0 ? -1 : lines.indexOf(end, first);
  if (first >= 0 && last < 0) throw new Error(`the crontab has "${begin}" without "${end}", remove the line`);

  const block = sections.length ? [begin, ...sections.flatMap(({ server, lines: jobs }) => [`# ${server}`, ...jobs]), end] : [];
  const result = first < 0 ? [...lines, ...block] : [...lines.slice(0, first), ...block, ...lines.slice(last + 1)];

  return result.map((line) => `${line}\n`).join('');
};

export default replaceCrontabBlock;
