const validator = require('@app-core/validator');
const { throwAppError } = require('@app-core/errors');
const { appLogger } = require('@app-core/logger');
const CreatorCards = require('@app/repository/creator-cards');
const { CreatorCardMessages } = require('@app/messages');

const spec = `root {
  slug string<trim|minLength:1>
  creator_reference string<trim|length:20>
}`;

const parsedSpec = validator.parse(spec);

function serializeCard(card, includeAccessCode) {
  const { _id, access_code, deleted, ...rest } = card;
  const serialized = {
    id: _id,
    ...rest,
    description: rest.description || null,
    links: rest.links || [],
    service_rates: rest.service_rates || null,
    deleted: deleted && deleted !== 0 ? deleted : null,
  };
  if (includeAccessCode) {
    serialized.access_code = access_code || null;
  }
  return serialized;
}

async function deleteCreatorCard(serviceData, options = {}) {
  let response;
  const data = validator.validate(serviceData, parsedSpec);

  try {
    const card = await CreatorCards.findOne({ query: { slug: data.slug } });

    if (!card) {
      throwAppError(CreatorCardMessages.CARD_NOT_FOUND, 'NF01');
    }

    const deletedAt = Date.now();

    await CreatorCards.updateOne({
      query: { _id: card._id },
      updateValues: { deleted: deletedAt },
    });

    response = serializeCard({ ...card, deleted: deletedAt, updated: deletedAt }, true);
  } catch (error) {
    appLogger.errorX(error, 'delete-creator-card-error');
    throw error;
  }

  return response;
}

module.exports = deleteCreatorCard;
