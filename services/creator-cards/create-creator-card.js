const validator = require('@app-core/validator');
const { throwAppError } = require('@app-core/errors');
const { appLogger } = require('@app-core/logger');
const { randomBytes } = require('@app-core/randomness');
const CreatorCards = require('@app/repository/creator-cards');
const { CreatorCardMessages } = require('@app/messages');
const serializeCard = require('./serialize-card');
const { hash } = require('@app-core/security')

const spec = `root {
  title string<trim|minLength:3|maxLength:100>
  description? string<trim|maxLength:500>
  slug? string<trim|lengthBetween:5,50>
  creator_reference string<trim|length:20>
  links[]? {
    title string<trim|minLength:1|maxLength:100>
    url string<trim|maxLength:200>
  }
  service_rates? {
    currency string(NGN|USD|GBP|GHS)
    rates[] {
      name string<trim|minLength:3|maxLength:100>
      description string<trim|maxLength:250>
      amount number<min:1>
    }
  }
  status string(draft|published)
  access_type? string(public|private)
  access_code? string<trim>
}`;

const parsedSpec = validator.parse(spec);

function isValidSlugChar(char) {
  return (
    (char >= 'a' && char <= 'z') ||
    (char >= 'A' && char <= 'Z') ||
    (char >= '0' && char <= '9') ||
    char === '-' ||
    char === '_'
  );
}

function sanitizeSlug(str) {
  let result = '';
  for (const char of str) {
    if (isValidSlugChar(char)) result += char;
  }
  return result;
}

function isAlphanumeric(str) {
  for (const char of str) {
    if (
      !(char >= 'a' && char <= 'z') &&
      !(char >= 'A' && char <= 'Z') &&
      !(char >= '0' && char <= '9')
    ) {
      return false;
    }
  }
  return true;
}

function generateSlugFromTitle(title) {
  let result = '';
  for (const char of title.toLowerCase()) {
    const isWhitespace = char === ' ' || char === '\t' || char === '\n' || char === '\r';
    result += isWhitespace ? '-' : char;
  }
  return sanitizeSlug(result);
}

function generateSuffix() {
  return randomBytes(3);
}

async function isSlugTaken(slug) {
  const existing = await CreatorCards.findOne({ query: { slug } });
  return !!existing;
}

async function createCreatorCard(serviceData, options = {}) {
  let response;
  const data = validator.validate(serviceData, parsedSpec);

  try {
    const effectiveAccessType = data.access_type || 'public';

    if (effectiveAccessType === 'private' && !data.access_code) {
      throwAppError(CreatorCardMessages.ACCESS_CODE_REQUIRED_FOR_PRIVATE, 'AC01');
    }

    if (effectiveAccessType === 'public' && data.access_code) {
      throwAppError(CreatorCardMessages.ACCESS_CODE_NOT_ALLOWED_ON_PUBLIC, 'AC05');
    }

    if (data.access_code) {
      if (data.access_code.length !== 6 || !isAlphanumeric(data.access_code)) {
        throwAppError(CreatorCardMessages.INVALID_ACCESS_CODE_FORMAT, 'SPCL_VALIDATION');
      }
    }

    for (const link of data.links ?? []) {
      if (!link.url.startsWith('http://') && !link.url.startsWith('https://')) {
        throwAppError(CreatorCardMessages.INVALID_URL, 'SPCL_VALIDATION');
      }
    }

    for (const rate of data.service_rates?.rates ?? []) {
      if (!Number.isInteger(rate.amount) || rate.amount < 1) {
        throwAppError(CreatorCardMessages.INVALID_AMOUNT, 'SPCL_VALIDATION');
      }
    }

    let slug;
    if (data.slug) {
      if (sanitizeSlug(data.slug) !== data.slug) {
        throwAppError(CreatorCardMessages.INVALID_SLUG_FORMAT, 'SPCL_VALIDATION');
      }
      if (await isSlugTaken(data.slug)) {
        throwAppError(CreatorCardMessages.SLUG_TAKEN, 'SL02');
      }
      slug = data.slug;
    } else {
      let generated = generateSlugFromTitle(data.title);
      if (generated.length < 5 || (await isSlugTaken(generated))) {
        generated = `${generated}-${generateSuffix()}`;
      }
      while (await isSlugTaken(generated)) {
        generated = `${generateSlugFromTitle(data.title)}-${generateSuffix()}`;
      }
      slug = generated;
    }

    const accessCode = data.access_code ? await hash.createBHash(data.access_code) : null;

    const created = await CreatorCards.create({
      title: data.title,
      description: data.description || null,
      slug,
      creator_reference: data.creator_reference,
      links: data.links || [],
      service_rates: data.service_rates || null,
      status: data.status,
      access_type: effectiveAccessType,
      access_code: accessCode,
    });

    response = serializeCard({ ...created, access_code: data.access_code || null }, true);
  } catch (error) {
    appLogger.errorX(error, 'create-creator-card-error');
    throw error;
  }

  return response;
}

module.exports = createCreatorCard;
