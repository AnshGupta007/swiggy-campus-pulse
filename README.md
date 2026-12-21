# Swiggy Campus Pulse — Phase 1

Monorepo foundation for **Swiggy Campus Pulse (Food for Thought 2.0)**. Phase 1 delivers:

- [`packages/contracts`](./packages/contracts) (`@campus-pulse/contracts`): Frozen TypeScript interfaces, Zod schemas, pricing calculator, OpenAPI 3.1 spec (`openapi.json`), and deterministic campus seed fixtures.
- [`services/wave-engine`](./services/wave-engine) (`@campus-pulse/wave-engine`, Port `4001`):
  - **Wave Countdown & Batching Engine**: 15-min wave windows (`13:00`, `17:30`, `20:30`, `22:30`, `00:00`), T-5 `NUDGE_FLOORMATES`, T-0 hard 3.0x gate (`FALLBACK_ECO` vs `LOCKED` with `<= 2` adjacent kitchens within `2.0 km`).
  - **Passive QR Thermal Drop-Rack Allocator**: Unique numbered cubbies (`1A`, `1B`, ..., `4B`, ...), HMAC-SHA256 tamper-evident QR bag seal tokens, rider drop photo URL + timestamp logging, and 15-min student OTP/QR unlock window.
  - **Optional Mess-Skip Credit Booster**: 2-hour pre-meal cutoff, 15 skips/month cap, `Rs 65` raw cost saved → `Rs 35` contractor net gain + `Rs 30` mess fund + `Rs 15` brand co-fund = `Rs 45` liquid CampusCredit (14-day expiry).
  - **Storage**: Built-in `node:sqlite` (`WAVE_ENGINE_STORE=auto|sqlite|memory`) with automatic fallback to in-memory storage on Node 20 runtimes.
  - **Mode Switch**: `SWIGGY_MCP_MODE=mock|live` (copy `.env.example` to `.env`).

## Quick Start

```bash
npm install
npm run build
npm test
npm run start:wave-engine
```

The Wave Engine listens on `http://localhost:4001`. Inspect the live OpenAPI 3.1 contract at `http://localhost:4001/openapi.json` and health status at `http://localhost:4001/health`.

## Key Phase 1 Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Service status, `SWIGGY_MCP_MODE`, active store backend |
| `GET` | `/openapi.json` | Shared OpenAPI 3.1 contract |
| `GET` | `/sites` | Seeded hostels & PG hubs (`Block B Main Gate`, `North Campus PG Hub`, etc.) |
| `GET` | `/catalog` | 99-Store & EatRight Wave Partner menus + Instamart night-drop SKUs |
| `POST` | `/waves/join` | Join or open a 15-min wave window |
| `GET` | `/waves/:siteId/active` | Active waves, upcoming windows, and countdowns |
| `GET` | `/waves/:waveId` | Wave detail, orders, events, and kitchen cluster metrics |
| `POST` | `/waves/:waveId/evaluate` | T-5 floormate nudge or T-0 lock / `FALLBACK_ECO` gate |
| `POST` | `/waves/:waveId/dispatch` | Transition `LOCKED` wave → `DISPATCHED` |
| `GET` | `/racks/:rackId` | Thermal rack cubby occupancy grid |
| `POST` | `/racks/:rackId/assign` | Assign unique cubbies, generate seal tokens & OTP, log rider drop photo |
| `POST` | `/racks/:rackId/unlock` | Verify OTP or tamper-evident QR seal token within 15 min |
| `POST` | `/mess/skip` | Record hostel meal skip and issue `Rs 45` liquid CampusCredit |
| `GET` | `/mess/credits/:studentId` | Wallet balance, monthly cap usage, and full credit ledger |
| `POST` | `/mess/credits/:creditId/redeem` | Mark an active credit as `REDEEMED` |
