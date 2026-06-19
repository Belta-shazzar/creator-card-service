# Creator Card Service

A Node.js microservice for managing creator cards — shareable profile pages that creators can use to showcase their links, service rates, and contact details.

## Features

- Create, retrieve, and soft-delete creator cards
- Public and private access control (private cards require a 6-character alphanumeric access code)
- Auto-generated or custom slugs for each card
- Support for links and service rates (multi-currency)
- Access codes are bcrypt-hashed at rest
- Structured JSON logging via Pino
- Custom validation DSL (`@app-core/validator`) for all request payloads

## Tech Stack

- **Runtime**: Node.js (CommonJS)
- **Framework**: Express.js
- **Database**: MongoDB via Mongoose
- **Access_Code hashing**: bcrypt
- **ID generation**: ULID
- **Logging**: Pino

## Project Structure

```
creator-card-service/
├── app.js                      # Express app setup and route registration
├── bootstrap.js                # Entry point — loads env, DB, and starts server
├── endpoints/creator-cards/    # Route handlers (create, get, delete)
├── services/creator-cards/     # Business logic
├── models/                     # Mongoose model definitions
├── repository/                 # Data access layer
├── messages/                   # Response message constants
├── middlewares/                # Express middlewares
└── core/                       # Internal shared packages
    ├── errors/                 # AppError factory and constants
    ├── express/                # Server factory and handler wrapper
    ├── logger/                 # Pino logger setup
    ├── mongoose/               # DB connection and model helpers
    ├── randomness/             # UUID, ULID, random bytes utilities
    ├── repository-factory/     # Generic CRUD repository factory
    ├── security/               # bcrypt hash helpers
    └── validator-vsl/          # Custom validation DSL
```

## Getting Started

### Prerequisites

- Node.js >= 18
- MongoDB (Atlas or local instance)

### Installation

```bash
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

| Variable      | Description                        | Example                                      |
|---------------|------------------------------------|----------------------------------------------|
| `PORT`        | Port the server listens on         | `3000`                                       |
| `MONGODB_URI` | MongoDB connection string          | `mongodb+srv://user:pass@cluster.mongodb.net/dbname` |

### Running the Service

```bash
# Start
npm start

# Development (same as start — no watch mode)
npm run dev
```

The server will start on `http://localhost:<PORT>`.

---

## API Reference

### Health

```
GET /health
```

**Response** `200 OK`

```json
{
    "message": "Creator Cards API is healthy",
    "status": "success",
    "data": {}
}
```


All endpoints are prefixed with `/creator-cards`.

### Create a Creator Card

```
POST /creator-cards
```

**Request Body**

| Field              | Type     | Required | Description                                                                  |
|--------------------|----------|----------|------------------------------------------------------------------------------|
| `title`            | string   | Yes      | Card title (3–100 characters)                                                |
| `description`      | string   | No       | Short description (max 500 characters)                                       |
| `slug`             | string   | No       | Custom URL slug (5–50 chars, letters/numbers/hyphens/underscores). Auto-generated from title if omitted. |
| `creator_reference`| string   | Yes      | External creator identifier (exactly 20 characters)                          |
| `links`            | array    | No       | List of link objects `{ title, url }`. URLs must start with `http://` or `https://`. |
| `service_rates`    | object   | No       | `{ currency: "NGN\|USD\|GBP\|GHS", rates: [{ name, description, amount }] }`. `amount` must be a positive integer. |
| `status`           | string   | Yes      | `draft` or `published`                                                       |
| `access_type`      | string   | No       | `public` (default) or `private`                                              |
| `access_code`      | string   | No       | Required when `access_type` is `private`. Must be exactly 6 alphanumeric characters. |

**Example Request**

```json
{
  "title": "My Creator Card",
  "description": "Hire me for video editing and design work.",
  "creator_reference": "01ABCDEFGHIJKLMNOPQR",
  "status": "published",
  "access_type": "private",
  "access_code": "ABC123",
  "links": [
    { "title": "Portfolio", "url": "https://example.com" }
  ],
  "service_rates": {
    "currency": "USD",
    "rates": [
      { "name": "Video Edit", "description": "Per minute of footage", "amount": 50 }
    ]
  }
}
```

**Response** `200 OK`

```json
{
  "message": "Creator Card Created Successfully.",
  "data": {
    "id": "01JABCDE...",
    "title": "My Creator Card",
    "slug": "my-creator-card",
    "access_code": "ABC123",
    ...
  }
}
```

> The `access_code` is returned in plain text only on creation. It is stored hashed and never returned again.

---

### Retrieve a Creator Card

```
GET /creator-cards/:slug
```

| Parameter     | Location     | Required | Description                                      |
|---------------|--------------|----------|--------------------------------------------------|
| `slug`        | Path         | Yes      | The card's slug                                  |
| `access_code` | Query string | Conditional | Required for `private` cards                  |

**Example**

```
GET /creator-cards/my-creator-card?access_code=ABC123
```

**Response** `200 OK`

```json
{
  "message": "Creator Card Retrieved Successfully.",
  "data": {
    "id": "01JABCDE...",
    "title": "My Creator Card",
    "slug": "my-creator-card",
    "status": "published",
    "access_type": "private",
    ...
  }
}
```

> Draft cards with `access_type: public` are not retrievable and return a 404.

---

### Delete a Creator Card

```
DELETE /creator-cards/:slug
```

**Request Body**

| Field               | Type   | Required | Description                            |
|---------------------|--------|----------|----------------------------------------|
| `creator_reference` | string | Yes      | Must match the card's creator reference |

**Example**

```
DELETE /creator-cards/my-creator-card
```

```json
{
  "creator_reference": "01ABCDEFGHIJKLMNOPQR"
}
```

**Response** `200 OK`

```json
{
  "message": "Creator Card Deleted Successfully.",
  "data": {
    "id": "01JABCDE...",
    "slug": "my-creator-card",
    "deleted": 1718800000000,
    ...
  }
}
```

> Deletion is a soft delete — the record is marked with a `deleted` timestamp and is no longer retrievable.

---

## Error Handling

Errors follow a consistent structure:

```json
{
  "message": "Human-readable error message",
  "code": "ERROR_CODE"
}
```

Common error codes:

| Code               | Meaning                                                   |
|--------------------|-----------------------------------------------------------|
| `AC01`             | `access_code` is required when `access_type` is `private` |
| `AC03`             | Access code is required to view this private card         |
| `AC04`             | Provided access code is invalid                           |
| `AC05`             | `access_code` cannot be set on a public card              |
| `NF01`             | Creator card not found                                    |
| `SL02`             | The provided slug is already taken                        |
| `SPCL_VALIDATION`  | Validation failed (slug format, URL format, amount, etc.) |

## Author

daniel-oguejiofor
