const logClient = require('./log-client');
const { LOG_TYPE } = require('./constants');

const SENSITIVE_FIELDS = new Set(['password', 'authorization', 'token', 'access_code', 'apikey']);

function redactSensitiveFields(data) {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.map(redactSensitiveFields);

  const result = {};
  Object.keys(data).forEach((key) => {
    if (SENSITIVE_FIELDS.has(key.toLowerCase())) {
      result[key] = '********';
    } else if (data[key] && typeof data[key] === 'object') {
      result[key] = redactSensitiveFields(data[key]);
    } else {
      result[key] = data[key];
    }
  });
  return result;
}

function _log(type, data, optionalKey = 'APP-LOG') {
  const safeData = redactSensitiveFields(data);
  logClient[type](safeData, String(optionalKey));
}

const logger = (data, optionalKey) => _log(LOG_TYPE.LOG, data, optionalKey);

logger.info = (data, optionalKey) => _log(LOG_TYPE.INFO, data, optionalKey);
logger.warn = (data, optionalKey) => _log(LOG_TYPE.WARN, data, optionalKey);
logger.error = (data, optionalKey) => _log(LOG_TYPE.ERROR, data, optionalKey);
logger.errorX = (data, optionalKey) =>
  _log(
    LOG_TYPE.ERROR,
    { errorMessage: data.message, errorStack: data.stack, _raw: data },
    optionalKey
  );

module.exports = logger;
