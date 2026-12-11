---
name: geo-capsule-engineering
description: >-
  Use this skill before writing, refactoring, fixing or reviewing any code in the
  Geo Time Capsule repo (Go backend in backend/, Expo React Native app in src/).
  It gives the layer map, the per-change checklists (business logic, HTTP API,
  database schema, events/worker, mobile UI, GPS/media/notifications), the known
  pitfalls of this codebase and the verification script to run before reporting done.
---

# Geo Time Capsule — engineering workflow

The goal is code that is clean, follows the architecture and passes review on the first try. Follow these 5 steps in order.

## 1. Classify the change and identify the layers it touches

| Change type | Where to read first | Checklist |
|---|---|---|
| Business rules (unlock, validation, visibility) | `backend/internal/capsule/rules.go`, `service.go` | [A](references/change-checklists.md#a-business-logic) |
| HTTP endpoint / API contract | `backend/internal/transport/http.go`, `handlers.go`, `dto.go`, `backend/openapi.yaml`, `src/domain/capsule.ts`, `src/data/api.ts` | [B](references/change-checklists.md#b-api-contract) |
| PostgreSQL schema / queries | `backend/internal/store/schema.sql`, `postgres.go` | [C](references/change-checklists.md#c-database) |
| Events, outbox, worker, Redis, Kafka, Asynq | `backend/internal/store/events.go`, `backend/internal/worker/worker.go` | [D](references/change-checklists.md#d-events-and-worker) |
| Mobile screens / UI | `src/app/*`, `src/presentation/*` | [E](references/change-checklists.md#e-mobile-ui) |
| GPS, camera, audio, geofencing, notifications | `src/data/location.ts`, `src/data/nearby-alerts*.ts`, `src/app/create.tsx`, `src/app/capsule/[id].tsx` | [F](references/change-checklists.md#f-device-features) |

Read [architecture.md](references/architecture.md) if you do not yet know where a responsibility belongs. Read [known-pitfalls.md](references/known-pitfalls.md) before touching Expo/NativeWind, Docker Compose or the Windows build.

> **Sibling official Expo skills** vendored from `expo/skills@1223b9b2e3e2081f6728369472601990515d9c58`: `expo-router`, `expo-dev-client`, `expo-animation`, `expo-upgrade`. Use them for Expo SDK 58+ specifics; whenever they conflict with `AGENTS.md` or this skill, project rules win. (`expo-data-fetching` and `expo-ui` are intentionally omitted because they conflict with `src/data/api.ts`, `src/data/session.ts` and `src/presentation/ui.tsx`.)

## 2. Design inside the existing architecture

- Put the logic in the right layer (see `AGENTS.md`, Architecture rules 1–3). Pure business rules go in `internal/capsule` (Go) or `src/domain` (TS) so they can be unit tested without I/O.
- Reuse what exists: `capsule.Service`, `store.Postgres`, `transport.decode/send/fail`, `createAPI`, the schemas in `src/domain/capsule.ts`, the `Action/Field/Page/Problem` components in `src/presentation/ui.tsx`.
- Only add an interface when there is a second implementation or a test double that needs it. Do not create speculative `utils/`, `helpers/` or `services/` folders.
- Before coding, write down the invariants that must still hold. Check them against the list in [architecture.md](references/architecture.md#invariants).

## 3. Implement

- Go: domain error → `capsule.ErrX`; new error → add it to the table in `transport.fail` with the right status; context always flows from `r.Context()`; SQL uses placeholders `$n`, never string concatenation; multi-step writes use a transaction plus `defer tx.Rollback(ctx)`.
- TS: data from the network/storage/deep links enters as `unknown` → Zod; a new API field must be added to the schema; server state goes through TanStack Query (stable `queryKey`, invalidate after mutations); do not store server data in Zustand.
- Keep the diff tight: do not rename or reformat unrelated files.

## 4. Test and verify

1. Add or update tests according to the checklist for the change type:
   - Go unit tests: table-driven, next to the code (`*_test.go`), at least 1 success case plus the edge/error cases. See the pattern in `backend/internal/capsule/rules_test.go` and `service_test.go`.
   - Bug fix: write a regression test that fails before the fix and passes after it.
   - API flow changes: update `scripts/smoke.mjs` when the change adds a new end-to-end behaviour.
   - Mobile has no JS unit test runner yet: put pure logic in `src/domain` so it is testable. If a mobile test is really needed, propose adding `jest-expo` to the user before installing it.
2. Run the verification script from the repo root:

   ```powershell
   # static + unit checks for both backend and mobile
   powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1
   # add smoke test when the API flow changes (needs `docker compose up -d --wait` first)
   powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1 -Smoke
   # narrow scope: -Scope backend | mobile
   ```

   The script exits non-zero if any step fails. Do not report done while it is red.
3. GPS / media / notification / deep link changes: also check on Android (emulator or real APK). Record which cases still need a real device.

## 5. Report

Close with a short report:

```text
Change: <1–2 sentences on the behaviour that changed>
Files: <list>
Verification: <commands run → pass/fail>
Tests added: <test name → case covered>
Not yet verified: <e.g. background geofencing on a real device>
Compatibility: <API/DB/APK impact, or "none">
```

If the change completes a milestone, update `PROJECT_STATUS.md` with the evidence (commands and results).
