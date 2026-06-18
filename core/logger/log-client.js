const pino = require('pino');

const customLevels = {
  debug: 10,
  log: 20,
  info: 30,
  warn: 40,
  error: 50,
};

const pinoConfig = {
  level: process.env.PINO_LOG_LEVEL || 'log',
  customLevels,
  useOnlyCustomLevels: true,
  formatters: {
    level: (label) => ({ level: label.toUpperCase() }),
  },
  messageKey: 'label',
  nestedKey: 'data',
};

module.exports = pino(pinoConfig);
