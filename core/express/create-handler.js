function createExpressHandler(handlerConfiguration) {
  return {
    path: handlerConfiguration.path,
    method: handlerConfiguration.method,
    middlewares: handlerConfiguration.middlewares,
    props: handlerConfiguration.props,
    handler: handlerConfiguration.handler,
    onResponseEnd: handlerConfiguration.onResponseEnd,
  };
}
module.exports = createExpressHandler;
