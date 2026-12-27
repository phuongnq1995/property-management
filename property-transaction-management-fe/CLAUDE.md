# Frontend

React 18, TypeScript (strict), Vite 6, Tailwind CSS 3, Lucide icons, SheetJS, Axios.

## Commands
- Install: `npm install`
- Dev server: `npm run dev`
- Build: `npm run build`
- Type-check: `npx tsc -b` (Vite alone does not type-check)
- Check `package.json` for lint and test scripts; do not invent them.

## Conventions
- Functional components and hooks. React 18 only: no React 19 APIs.
- Follow the existing folder structure; reuse components before creating new ones.
- No `any`. API types must match the backend (`../openapi.yaml`, but see root CLAUDE.md on drift).
- All HTTP calls go through the existing Axios client. It adds `Authorization: Bearer <token>`
  and `X-User-Id`; do not set these per request.
- Never log tokens or bank data.
- Every data view handles loading, empty and error states.
- Errors from the API look like `{ status, message, timestamp }`; show `message`.

## UI
- Tailwind 3 syntax and config (not v4). Keep the emerald/slate theme.
- Responsive, mobile first. Wide tables scroll inside their own container.
- Icons from Lucide only.
- Accessible: labelled inputs, keyboard reachable, color is not the only signal
  (show a sign or label for credit vs debit).

## Domain behavior
- Format money by the record's currency (VND has no decimals). Do not assume USD.
- Treat API dates as calendar dates; avoid `new Date('yyyy-MM-dd')` timezone shifts.
- Category detection is async: poll the job, stop on completion, failure or unmount.
- SheetJS is for client-side preview only; the backend parse is the source of truth.
- The npm `xlsx` package is outdated; check how it is installed before changing versions.

## Build
- Keep the existing vendor chunk splitting; lazy-load heavy libraries such as `xlsx` if possible.

## Done means
Type-check and `npm run build` pass. For UI changes, say what you could not verify visually.
