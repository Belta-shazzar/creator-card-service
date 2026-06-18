/* eslint-disable no-empty */
/* eslint-disable global-require */
/* eslint-disable no-await-in-loop */
/* eslint-disable no-continue */
/* eslint-disable no-restricted-syntax */
const expressEnums = require('./enums');

function Server(serverConfig = {}) {
  const express = require('express');
  const { appLogger } = require('@app-core/logger');
  const { ERROR_STATUS_CODE_MAPPING } = require('@app-core/errors');
  const cors = require('cors');
  const { getClientIp } = require('request-ip');
  const app = express();

  const errorCodeMappings = ERROR_STATUS_CODE_MAPPING;

  function sanitizeInputObject(inputObject) {
    let objectClone = {};
    try {
      objectClone = JSON.parse(JSON.stringify(inputObject || {}));
    } catch (e) {}
    const sanitizableFields = ['authorization', 'authorisation', 'password', 'access_code'];
    sanitizableFields.forEach((s) => {
      if (objectClone[s]) {
        objectClone[s] = '*****masked******';
      }
    });
    return objectClone;
  }

  function createRequestLog(request) {
    return {
      requestURL: request.originalUrl,
      body: sanitizeInputObject(request.body),
      query: sanitizeInputObject(request.query),
    };
  }

  const {
    port = 3000,
    JSONLimit = '10mb',
    enableCors = false,
  } = serverConfig;

  if (enableCors) {
    app.use(cors());
  }

  app.use(express.json({ limit: JSONLimit }), (err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      res.status(400).json({
        status: 'error',
        message: 'Malformed JSON in request body. Please check your payload and try again.',
      });
    } else {
      next();
    }
  });

  const handlerHelpers = {};
  handlerHelpers.http_statuses = expressEnums.HTTPStatusCode;

  function addHandler(handlerConfiguration) {
    const { method, path } = handlerConfiguration;
    app[method](path, async (expressRequest, expressResponse) => {
      const requestComponents = {
        body: {},
        query: {},
        params: {},
        headers: {},
        meta: {},
        props: handlerConfiguration.props || {},
        properties: {},
      };

      const responseComponents = {
        statusCode: 0,
        body: {
          message: '',
          status: '',
        },
      };

      try {
        const middlewares = handlerConfiguration.middlewares || [];
        const { body, query, params, headers } = expressRequest;
        const meta = {};

        const properties = {};
        properties.IP = getClientIp(expressRequest);
        properties.method = expressRequest.method;
        properties.requestURL = expressRequest.originalUrl;

        requestComponents.body = body;
        requestComponents.query = query;
        requestComponents.params = params;
        requestComponents.headers = headers;
        requestComponents.meta = meta;
        requestComponents.properties = properties;

        let middlewareExecutionContext = {};
        for (const middleware of middlewares) {
          if (middlewareExecutionContext.shouldSkipOtherMiddlewares) {
            middlewareExecutionContext.shouldSkipOtherMiddlewares = false;
            break;
          }

          if (middlewareExecutionContext.shouldSkipNextMiddleware) {
            middlewareExecutionContext.shouldSkipNextMiddleware = false;
            continue;
          }

          middlewareExecutionContext = {};

          const middlewareExecutionResult = await middleware.handler(
            requestComponents,
            handlerHelpers
          );

          if (middlewareExecutionResult.skipOtherMiddlewares) {
            middlewareExecutionContext.shouldSkipOtherMiddlewares = true;
          }

          if (middlewareExecutionResult.skipNextMiddleware) {
            middlewareExecutionContext.shouldSkipNextMiddleware = true;
          }

          const middlewareAugments = middlewareExecutionResult.augments || {};
          if (middlewareAugments.meta) {
            requestComponents.meta = { ...requestComponents.meta, ...middlewareAugments.meta };
          }
          if (middlewareAugments.body) {
            requestComponents.body = { ...requestComponents.body, ...middlewareAugments.body };
          }
          if (middlewareAugments.query) {
            requestComponents.query = { ...requestComponents.query, ...middlewareAugments.query };
          }
          if (middlewareAugments.params) {
            requestComponents.params = { ...requestComponents.params, ...middlewareAugments.params };
          }

          if (middlewareExecutionResult.endHandlerChain) {
            middlewareExecutionContext.shouldEndRequest = true;
            middlewareExecutionContext.result = middlewareExecutionResult;
            break;
          }
        }

        let result;
        if (!middlewareExecutionContext.shouldEndRequest) {
          result = await handlerConfiguration.handler(requestComponents, handlerHelpers);
        } else {
          result = middlewareExecutionContext.result;
        }

        responseComponents.statusCode = result.status || 200;
        responseComponents.body.status = 'success';
        responseComponents.body.message = result.message;
        responseComponents.body.data = result.data || {};

        expressResponse.status(responseComponents.statusCode).json(responseComponents.body);
      } catch (error) {
        const statusCode = !error.isApplicationError
          ? 500
          : errorCodeMappings[error.errorCode] || 400;

        const requestLog = createRequestLog(expressRequest);
        requestLog.errorCode = error.errorCode;
        requestLog.errorMessage = error.message;

        appLogger.error(requestLog, `error: ${statusCode} ${method} ${path}`);

        responseComponents.statusCode = statusCode;
        responseComponents.body.status = 'error';
        responseComponents.body.message = error.isApplicationError
          ? error.message
          : 'An unexpected error occurred.';

        if (error.isApplicationError && error.errorCode) {
          responseComponents.body.code = error.errorCode;
        }

        if (error.details) {
          responseComponents.body.errors = error.details;
        }

        expressResponse.status(responseComponents.statusCode).json(responseComponents.body);
      } finally {
        if (typeof handlerConfiguration.onResponseEnd === 'function') {
          try {
            handlerConfiguration.onResponseEnd(requestComponents, responseComponents);
          } catch (e) {
            appLogger.error({ message: e.message }, 'onResponseEnd-error');
          }
        }
      }
    });
  }

  function startServer() {
    app.use((_, res) => {
      res.status(404).json({
        status: 'error',
        message: 'Route not found.',
      });
    });
    app.use((err, _, res) => {
      appLogger.error({ message: err.message, stack: err.stack }, 'global-500-error');
      res.status(500).json({
        status: 'error',
        message: 'An unexpected error occurred.',
      });
    });
    app.listen(port, () => {
      appLogger({ port }, 'server-started');
    });
  }

  return {
    startServer,
    addHandler,
  };
}
module.exports = Server;
