import { dirname } from 'path';
import { removeCrontab } from '@koeroesi86/node-webserver';
import { USAGE } from '../constants';
import getServiceScriptPath from './get-service-script-path';
import installService from './install-service';
import parseServiceArguments from './parse-service-arguments';
import removeService from './remove-service';
import { resolveConfigurationPath } from '../utils';
import validateServiceName from './validate-service-name';
import type { ServiceConfiguration, ServiceDefinition } from '../types';

const createDefinition = (configPath: string, userService: boolean): ServiceDefinition => {
  const configuration: ServiceConfiguration = require(configPath);
  const name = validateServiceName(configuration.serviceName);

  if (userService && configuration.serviceUser) {
    throw new Error('--user installs the service for the current user, remove serviceUser from the configuration.');
  }

  return {
    name,
    displayName: configuration.serviceDisplayName || name,
    nodePath: process.execPath,
    scriptPath: getServiceScriptPath(),
    configPath,
    workingDirectory: dirname(configPath),
    user: configuration.serviceUser,
    userService,
    logFolder: configuration.fileLogPath || undefined,
  };
};

const manageService = async (args: string[], environment: string | undefined = process.env.NODE_WEBSERVER_CONFIG): Promise<void> => {
  const { action, user, config } = parseServiceArguments(args);

  if (!action) {
    console.info('\x1b[32m%s\x1b[0m', USAGE);
    return;
  }

  if (action !== 'add' && action !== 'remove') {
    throw new Error(`Unknown service action ${JSON.stringify(action)}, use add or remove.`);
  }

  const definition = createDefinition(resolveConfigurationPath(config, environment), user);

  if (action === 'add') return installService(definition);
  await removeService(definition);
  // a server that was not stopped by the removal, as one that crashed, leaves its jobs in the crontab
  await removeCrontab(definition.configPath, definition.user);
};

export default manageService;
