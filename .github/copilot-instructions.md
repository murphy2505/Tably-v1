# Copilot Instructions — Tably v1

These instructions help AI coding agents work productively in this monorepo.

## Architecture
- Monorepo with three primary packages:
  - API: apps/api (Express + Prisma) on port 4002
  - Web: apps/web (React + Vite) on port 5173
  - DB: packages/db (Prisma schema, client, seeds)
- Optional local print service: tably-print-service (Express) on port 4010 for ESC/POS over TCP.
- Postgres via infra/docker-compose.yml (postgres:16). Default env: user/db/password `tably`.
- Tenant model is single-tenant by default, with dev fallback via `DEFAULT_TENANT_ID`. Production requires `x-tenant-id` on requests.

## Environment & Secrets
- Env loading order in API: root `.env` (base) → `apps/api/.env` (service secrets) → `packages/db/.env` (DB URL). See apps/api/src/index.ts.
- Dev fallback tenant: `DEFAULT_TENANT_ID` (from packages/db/.env). Header `x-tenant-id` overrides per request.
- CORS allows web origins matching `http://localhost|127.0.0.1|192.168.2.x:5173`. See apps/api/src/server.ts.

## Start & Verify (Local)
- Install and start services:
  - `npm install`
  - `npm run db:up` (docker-compose Postgres)
  - `npm run prisma:generate` and `npm run db:migrate`
  - `npm run db:seed`
  - `npm -w apps/api run dev` (API at :4002)
  - `npm -w apps/web run dev` (Web at :5173)
- Health endpoints:
  - API health: GET /health or /api/health
  - Readiness: GET /ready (Prisma connectivity)
  - Debug: GET /api/debug/tenant-summary (dev only)
- LAN config for iPad: set `apps/web/.env.local` with `VITE_API_ORIGIN=http://<LAN-IP>:4002` and `VITE_DEFAULT_TENANT_ID="cafetaria-centrum"`.

## Web ↔ API Communication
- Vite dev proxy rewrites and forwards requests to the API origin:
  - `/core/*` → API target
  - `/api/core/*` → rewritten to `/core/*`
  - `/api/*` → forwarded (except `/api/core` which is rewritten)
  - Configure via apps/web/vite.config.ts; set `VITE_API_ORIGIN` for LAN.
- Axios client base URL: `API_ORIGIN ? ${API_ORIGIN}/api : '/api'`. Tenant header `x-tenant-id` injected by interceptor reading localStorage and `VITE_DEFAULT_TENANT_ID`. See apps/web/src/services/http.ts.

## Key API Modules & Routes
- Server mounts duplicate routes under `/core/*` and `/api/*` to support axios base `/api`. See apps/api/src/server.ts.
- POS/Web examples:
  - GET `/core/menu/active-pos-menu` → grid DTO for POS
  - GET `/core/tax-rates` → vat/tax rates
- Printing (apps/api/src/routes/print.ts):
  - POST `/api/print/test` → generic ESC/POS TCP test via resolved printer route
  - POST `/api/print/receipt` → print specific order
  - POST `/api/print/receipt/last` → print latest paid/completed order
  - POST `/api/print/test-kind` → route-based test (`RECEIPT|QR_CARD|KITCHEN|BAR`)
  - POST `/api/print/epson/*` → Epson-specific test, counter, QR receipts
  - STAR drivers are routed via ESC/POS TCP fallback using env `STAR_PRINTER_IP`/`STAR_PRINTER_PORT`.
- Hardware (examples used by smoke):
  - GET `/api/hardware/printers`
  - GET `/api/hardware/print-routes`

## DB (Prisma)
- Schema and migrations in packages/db/prisma.
- Commands (from repo root):
  - `npx prisma validate --schema packages/db/prisma/schema.prisma`
  - `npx prisma generate --schema packages/db/prisma/schema.prisma`
  - `npx prisma migrate dev --schema packages/db/prisma/schema.prisma --name <name>`
  - `npm run -w packages/db prisma:seed`
  - `npx prisma studio --schema packages/db/prisma/schema.prisma`
- Keep migrations in VCS to avoid drift; use `npm run db:reset` if drift occurs.

## Printing Integration
- Frontend print API calls in apps/web/src/api/print.ts (`/print/test`, `/print/receipt`, etc.).
- Unified error mapping returns `{ error: { message, details } }` with HTTP status codes for common printer failures (timeouts, unreachable, unsupported).
- Local print service (tably-print-service) offers `/print/test` and `/health` for ESC/POS TCP.

## Conventions & Patterns
- Tenant resolution: `x-tenant-id` header or dev fallback via `DEFAULT_TENANT_ID`; `ensureTenant` upserts on first request.
- Avoid hardcoding API origins; use `VITE_API_ORIGIN` and axios proxy base `/api`.
- Prefer `/api/*` base in the frontend; server mirrors `/core/*` under `/api/core/*`.
- Ports: API 4002, Web 5173, Print 4010. Kill busy processes (`pkill -f 'node.*4002'` or `pkill -f 'vite'`) when needed.

## Diagnostics & Smoke Tests
- Script: scripts/smoke-api.sh performs health and print route checks under tenant `cafetaria-centrum`.
- VS Code task: API smoke test detach (PATCH `/api/pos/orders/TEST_ID`) is available via the Run Task panel.

## Useful References
- API bootstrap: apps/api/src/index.ts, apps/api/src/server.ts
- Tenant handling: apps/api/src/tenant.ts, apps/api/src/ensureTenant.ts
- Vite proxy: apps/web/vite.config.ts
- Axios & tenant injection: apps/web/src/services/http.ts
- Print routes: apps/api/src/routes/print.ts
- DB package: packages/db
- Infra: infra/docker-compose.yml

If any section feels unclear or incomplete, tell me which areas (e.g., POS routes, print drivers, LAN setup) you want expanded, and I’ll refine this guide.