/** what one of the five time fields of a job can hold */
export interface CronField {
  min: number;
  max: number;
  /** names that stand for the numbers from `min` on */
  names?: string[];
}

const toNumber = (value: string, { min, names = [] }: CronField): number => {
  if (/^\d+$/.test(value)) return Number(value);

  const index = names.indexOf(value.toLowerCase());

  return index < 0 ? Number.NaN : min + index;
};

const isInRange = (value: number, { min, max }: CronField) => value >= min && value <= max;

/** `*`, a value or a range, the first and the last of them with a step */
const isPart = (part: string, field: CronField): boolean => {
  const [, star, first, last, step] = /^(?:(\*)|(\w+)(?:-(\w+))?)(?:\/(\d+))?$/.exec(part) ?? [];
  if (step !== undefined && (Number(step) === 0 || (!star && last === undefined))) return false;
  if (star) return true;
  if (first === undefined) return false;

  const from = toNumber(first, field);
  const to = last === undefined ? from : toNumber(last, field);

  return isInRange(from, field) && isInRange(to, field) && from <= to;
};

/** whether cron takes the value of a time field: a list of parts */
const isCronField = (value: string, field: CronField): boolean => value.split(',').every((part) => isPart(part, field));

export default isCronField;
