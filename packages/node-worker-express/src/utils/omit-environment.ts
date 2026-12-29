/** `env` without the variables of `names`. Windows does not tell the case of a name apart, so neither does this there. */
const omitEnvironment = (env: NodeJS.ProcessEnv, names: Iterable<string>, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv => {
  const normalize = (name: string) => (platform === 'win32' ? name.toUpperCase() : name);
  const omitted = new Set(Array.from(names, normalize));

  return Object.fromEntries(Object.entries(env).filter(([name]) => !omitted.has(normalize(name))));
};

export default omitEnvironment;
