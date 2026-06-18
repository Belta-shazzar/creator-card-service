function serializeCard(card, includeAccessCode) {
  // eslint-disable-next-line no-unused-vars
  const { _id, access_code, deleted, __v, ...rest } = card;
  const serialized = {
    id: _id,
    ...rest,
    description: rest.description !== undefined ? rest.description : null,
    links: rest.links || [],
    service_rates: rest.service_rates !== undefined ? rest.service_rates : null,
    deleted: deleted && deleted !== 0 ? deleted : null,
  };
  if (includeAccessCode) {
    serialized.access_code = access_code !== undefined ? access_code : null;
  }
  return serialized;
}

module.exports = serializeCard;
