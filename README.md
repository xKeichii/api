# Express TypeScript API

REST API starter built with Express 5 and TypeScript.

## Requirements

- Node.js 20 or newer
- npm

## Getting started

```bash
npm install
```

For direct development without Docker, provide the required environment variables to the Node.js process, then start the development server. The API applies any pending migrations before it starts listening:

```bash
npm run dev
```

The API listens on `http://localhost:8080` by default.

## API Documentation

Interactive Swagger UI is available at `http://localhost:8080/api-docs`. The OpenAPI 3.1 specification is maintained in [`docs/openapi.json`](docs/openapi.json) and can also be imported into tools such as Postman.

Human-readable instructions with ready-to-run PowerShell requests are in [`docs/API.md`](docs/API.md). The complete OpenAPI 3.1 specification, including request and response schemas, validation constraints, status codes, and Bearer JWT security, is in [`docs/openapi.json`](docs/openapi.json). The server URL for local development is `http://localhost:8080/api`.

## Docker

For an isolated local setup, create the private Docker environment file and run:

```powershell
Copy-Item .env.local.example .env.local
```

```bash
docker compose --env-file .env.local up --build
```

This starts the API and a local MariaDB container. At startup, the API applies numbered SQL files from `migrations/` that are not recorded in `schema_migrations`, then creates the two configured seed users if they do not already exist. Migration files that have been applied must not be edited or removed; add a new, higher-numbered file for each schema change. The database data persists in the `mariadb_data` volume. The API is available at `http://localhost:8080`, and MariaDB is available to host tools on port `3307` by default. Stop the containers with `docker compose down`; this keeps database data. To delete the local database data as well, use `docker compose down -v`.

The `.env.local.example` credentials are only for local development. Change them before use outside your machine. Never commit `.env.local` or use production database credentials in a local test stack.

To run only the API container against your existing remote MariaDB, create `.env.remote` and fill it with the server connection values:

```powershell
Copy-Item .env.remote.example .env.remote
```

```bash
docker compose --env-file .env.remote -f docker-compose.remote.yml up --build
```

The API applies pending migrations to the remote database on startup. The API container then uses the same database and data as your server. Ensure its firewall and database grants permit connections from your Docker host. Do not expose the database publicly just to make Docker connect; use a private network or VPN where possible. The local Compose setup creates a separate database with separate data; it does not copy or synchronize the server database.

Set `SEED_USER_1_EMAIL`, `SEED_USER_1_PASSWORD`, `SEED_USER_1_DISPLAY_NAME`, and the matching `SEED_USER_2_*` values in `.env.remote` to create two initial accounts. Use unique passwords; these accounts are added only once, and later startups do not reset their passwords.

`.env.local` and `.env.remote` are separate, ignored files. The local Compose command reads only `.env.local`; the remote Compose command reads only `.env.remote`. Your existing `.env` file is not used or changed by either Docker command.

## Authentication API

- `POST /api/auth/register` accepts `{ "email", "password", "displayName" }` and returns `201` with the created user. Passwords are stored as bcrypt hashes.
- `POST /api/auth/login` accepts `{ "email", "password" }` and returns a one-hour JWT in `token`, plus a rotating refresh token valid for 30 days.
- `POST /api/auth/refresh` accepts `{ "refreshToken" }` and returns a new JWT and refresh token. Each refresh token can be used once.
- `POST /api/auth/logout` requires `Authorization: Bearer <token>` and revokes that session in MariaDB.
- `GET /api/auth/me` requires a bearer token and returns the current profile.
- `PATCH /api/auth/me` requires a bearer token and accepts `displayName` and/or `bio`. Email is read-only.

## Products API

- `GET /api/products?page=1&limit=20` publicly returns a paginated product list (`items`, `page`, `limit`, `total`); `limit` is capped at 100.
- `GET /api/products/:id` publicly returns a product.
- `POST /api/products`, `PUT /api/products/:id`, and `DELETE /api/products/:id` require an administrator bearer token.
- Products contain `name`, `description`, `price`, `addedAt`, and `quantity`. The database sets `addedAt` when a product is created.

## WebSocket demo

The WebSocket endpoint is available at `ws://localhost:8080/ws` (use `wss://` behind HTTPS). Send a text JSON message to start the simulated long-running job:

```js
const socket = new WebSocket('ws://localhost:8080/ws');
socket.addEventListener('open', () => {
  socket.send(JSON.stringify({ type: 'long_task', requestId: 'request-1' }));
});
socket.addEventListener('message', (event) => {
  console.log(JSON.parse(event.data));
});
```

After 30 seconds, the server sends `{ "type": "job_completed", "requestId": "request-1", "result": { "message": "Long-running job completed." } }`. Invalid requests receive a `{ "type": "error", "error": "..." }` message, and each connection can run only one job at a time. This demo endpoint is not authenticated.

The delay uses `setTimeout`, which schedules a callback and returns control to Node.js immediately. It does not keep the JavaScript event loop busy, so the server can handle HTTP requests and other WebSocket clients while the timer is pending. Real asynchronous I/O should likewise use async APIs; CPU-intensive work would need a worker thread or separate job process so it does not block the event loop.

Registration constraints: valid email, password of 8-72 UTF-8 bytes, and display name of 1-80 characters. The profile description is limited to 280 characters. Validation errors return `400`, duplicate email returns `409`, and invalid or revoked credentials return `401`.

The JWT secret and database credentials are read from environment variables. Private `.env` files are excluded from version control; never put real credentials in an example env file or commit a private env file.

## Scripts

- `npm run dev` starts the API with reload on changes.
- `npm run build` compiles TypeScript into `dist/`.
- `npm start` runs the compiled API.
- `npm test` runs the API tests.

## Structure

```text
src/
	app.ts
	server.ts
	controllers/   HTTP request handlers
	middleware/    auth, logging, not-found, and error handling
	routes/        API route definitions
	services/      application logic and database access
	types/         shared application types
migrations/     MariaDB schema
```