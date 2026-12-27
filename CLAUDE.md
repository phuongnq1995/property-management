# CLAUDE.md

Real estate portfolio app: manage properties, import bank statements (Excel/CSV),
auto-categorize and review cash flows, query totals, and track property deals.

## Layout
- `property-transaction-management/` : backend (Spring Boot 4, Gradle, PostgreSQL on Supabase)
- `property-transaction-management-fe/` : frontend (React 18, TypeScript, Vite 6)
- `openapi.yaml` : API contract (read when needed)
- `property-transaction-management_postman_collection.json` : example requests

Each app folder has its own CLAUDE.md with commands and conventions.

## Run locally
- BE: `cd property-transaction-management && ./gradlew bootRun` (http://localhost:8080)
- FE: `cd property-transaction-management-fe && npm run dev`

## API contract: known drift
`openapi.yaml` is behind the Postman collection. Check the controllers before relying on either.
- Postman only: `POST /api/auth/login` (note: no `/v1`)
- Postman only: `/api/v1/detection/**` (async detection jobs, confirmation batches)
- Postman only: `GET /api/v1/properties`
- Import upload differs: spec says `file` + `request` (JSON string);
  Postman sends `fileName`, `bankName`, etc. as separate form fields
- Spec declares no security scheme, although the API uses JWT bearer tokens

When you verify or change an endpoint, update in the same task:
controller/DTO, `openapi.yaml`, Postman collection, FE types and API client.

## Domain language
- "Bank record": a row imported from a statement (`/api/v1/imports`, `/api/v1/transactions/query`)
- "Property transaction": a deal/offer on a property (`/api/v1/transactions`)
- Never mix the two; "transaction" alone is ambiguous.
- Deal status: PENDING, OFFER_ACCEPTED, UNDER_INSPECTION, FINANCING, CLOSING, COMPLETED, CANCELLED
- Amounts: positive = credit (money in), negative = debit (money out). Statements are often VND.
- Import flow: upload, async detection, poll job, user confirms or corrects, app learns.

## Security
- Users may only read or change their own data, including lookups by id.
- Never read, print or commit secrets (`.env`, DB credentials, JWT signing key).
- Real bank statements are private: never commit them; use anonymized fixtures.

## Working agreement
- For changes spanning BE and FE, propose a short plan first.
- Ask before adding dependencies, changing the DB schema or breaking the API.
- Before saying "done", run the checks listed in the app's CLAUDE.md and report results.
- Keep diffs focused; no unrelated refactors.

## Testing
After changing app source, run the verify-e2e skill before saying done.