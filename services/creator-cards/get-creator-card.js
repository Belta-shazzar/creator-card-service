const validator = require('@app-core/validator');
const { throwAppError } = require('@app-core/errors');
const { appLogger } = require('@app-core/logger');
const CreatorCards = require('@app/repository/creator-cards');
const { CreatorCardMessages } = require('@app/messages');
const serializeCard = require('./serialize-card');
const { hash } = require('@app-core/security')

const spec = `root {
  slug string<trim|minLength:1>
  access_code? string<trim>
}`;

const parsedSpec = validator.parse(spec);

async function getCreatorCard(serviceData, options = {}) {
  let response;
  const data = validator.validate(serviceData, parsedSpec);

  try {
    const card = await CreatorCards.findOne({ query: { slug: data.slug } });

    if (!card) {
      throwAppError(CreatorCardMessages.CARD_NOT_FOUND, 'NF01');
    }

    if (card.access_type === 'public' && card.status === 'draft') {
      throwAppError(CreatorCardMessages.CARD_NOT_FOUND, 'NF02');
    }

    if (card.access_type === 'private') {
      if (!data.access_code) {
        throwAppError(CreatorCardMessages.ACCESS_CODE_REQUIRED, 'AC03');
      }
      if (!(await hash.validateBHash(data.access_code, card.access_code))) {
        throwAppError(CreatorCardMessages.INVALID_ACCESS_CODE, 'AC04');
      }
    }

    response = serializeCard(card);
  } catch (error) {
    appLogger.errorX(error, 'get-creator-card-error');
    throw error;
  }

  return response;
}

module.exports = getCreatorCard;
