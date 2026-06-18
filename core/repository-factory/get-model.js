const models = require('@app/models');

function getModel(modelOrName) {
  if (typeof modelOrName === 'string') {
    const model = models[modelOrName];
    if (!model) {
      throw new Error(`Model not found for name: ${modelOrName}`);
    }
    return model;
  }
  return modelOrName;
}

module.exports = getModel;
