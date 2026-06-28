# Patungan Bot Dashboard

WhatsApp group cost-sharing bot dengan dashboard management — bot mengirim notifikasi harga per orang otomatis saat anggota masuk/keluar grup.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/dashboard run dev` — run dashboard frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- Bot: @whiskeysockets/baileys (unofficial WhatsApp)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Frontend: React + Vite + Tailwind

## Where things live

- `artifacts/api-server/src/bot-manager.ts` — core bot logic (Baileys integration, patungan feature)
- `artifacts/api-server/src/routes/` — REST API routes (bots, groups, stats)
- `artifacts/dashboard/src/` — React dashboard frontend
- `lib/api-spec/openapi.yaml` — API contract source of truth
- `sessions/` — WhatsApp session files (auto-created)

## Architecture decisions

- Bot state is in-memory (Map). Sessions persist via Baileys multi-file auth in `./sessions/` folder.
- Group prices persist in-memory; on restart bots reconnect via saved sessions and reload groups automatically.
- API server bundles Baileys via esbuild with `protobufjs` externalized (installed as explicit dep).
- Dashboard auto-refreshes every 10 seconds via React Query `refetchInterval`.
- Bot session folders named as `sessions/sesi_<nomor>` — on startup, scanned automatically to restore bots.

## Product

- Add multiple WhatsApp bot numbers via dashboard
- Pair bots using pairing code (no QR scan needed)
- Automatically notifies groups when members join/leave with updated per-person cost
- Commands in group: `!patungan` (show price + QRIS), `!setharga <amount>` (change group price)
- Dashboard shows: connected bots, all monitored groups, per-person prices, total members

## Gotchas

- Place `qris.jpg` in the project root for default QRIS image, or `qris_sesi_<nomor>.jpg` for bot-specific QRIS
- `SESSIONS_DIR` env var controls where session files are stored (default: `./sessions`)
- On Railway: set `PORT` env var; sessions folder must be persistent volume or bots will need re-pairing on each deploy
- Baileys is unofficial — WhatsApp may rate-limit or ban numbers if used excessively

## Railway Deploy

Environment variables needed:
- `PORT` — port to listen on (Railway sets this automatically)
- `SESSIONS_DIR` — path to persistent volume for sessions (e.g. `/data/sessions`)

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._
