import createCrontabInstaller from './create-crontab-installer';

/** takes out of the crontab what a server of the configuration file installed, for one that no longer runs to do it itself */
const removeCrontab = (configurationFile: string, user?: string): Promise<void> =>
  createCrontabInstaller({ id: configurationFile, user, logger: { error: console.error, system: console.info } }).remove();

export default removeCrontab;
