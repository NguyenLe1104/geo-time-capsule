# Architecture and invariants

## Backend (Go module `geotimecapsule`)

```text
cmd/capsule/main.go        composition root: reads env, builds pgxpool/redis/s3/oidc, wires adapters
internal/capsule           CORE: entity.go, errors.go, rules.go, ports.go, service.go (zero infra imports)
internal/transport         HTTP adapter: http.go, auth.go, dto.go, handlers.go (JWT verify, DTOs, calls Service)
internal/store             infra adapter: postgres.go (repository + readyz), events.go (outbox), redis.go, s3.go
internal/worker            background adapter: worker.go, consumer.go (outbox relay → Kafka, consumers, Asynq)
```

Allowed import direction:

```mermaid
flowchart LR
  main["cmd/capsule"] --> transport
  main --> worker
  main --> store
  main --> capsule
  transport --> capsule
  store --> capsule
  worker --> capsule
```

- `capsule` imports only the stdlib and small pure libraries (`uuid`). Enforced mechanically by both `depguard` in `backend/.golangci.yml` and the `go list -deps` check in `verify.ps1`.
- `transport` and `worker` never import `store` (enforced by `depguard` in `backend/.golangci.yml`). All business reads/writes go through `capsule.Service` or narrow consumer-side port interfaces (`transport.ReadinessChecker`, `worker.Store`, `worker.GeoCache`).
- Interfaces are declared on the consumer side (`capsule`, `transport`, `worker`), not in `store`.

## Mobile (Expo SDK 58, Expo Router, `src/`)

Layer boundaries, `@typescript-eslint/no-explicit-any`, no direct `fetch`/`expo-secure-store` outside `src/data`, and no function-style `Pressable` `style` are enforced mechanically in `eslint.config.js`.

| Folder | Responsibility | Must not |
|---|---|---|
| `src/app` | Routes/screens, compose components, navigation (`router`), wire queries/mutations | Call `fetch` directly, hold access-control logic |
| `src/presentation` | Shared UI (`ui.tsx`), `AuthGate`, map, display state (`discovery-state` Zustand) | Know API URLs or token storage |
| `src/domain` | Zod schemas, types, pure functions (`parseLocalDate`) | Import React Native or the network |
| `src/data` | `createAPI` (fetch + Zod + map error codes), session/refresh token, location, geofencing, MMKV | Render UI |
| `src/core/config/env.ts` | Read and validate `EXPO_PUBLIC_*` | Hold secrets |

Platform split uses file suffixes: `*.native.ts(x)` for native, the bare file is the web fallback (for example `capsule-map.tsx` vs `capsule-map.native.tsx`).

## Invariants

Every change must keep these true. If a change breaks one of them, stop and tell the user.

1. **Double lock:** unlock only when `clock_timestamp() >= unlock_at` **and** `distance + accuracy_m <= radius_m`; a GPS sample older than 30 s or more than 5 s in the future is rejected. Logic lives in `capsule.CanUnlock`, distance comes from PostGIS.
2. **One unlock per (capsule, user):** `unlocks` PK + `ON CONFLICT DO NOTHING`; a retried request returns the existing record.
3. **Privacy:** a user who is not the recipient → `404` (do not reveal that the capsule exists); `radar` mode never returns `center`; distance is rounded to 10 m and bearing to 10°.
4. **Media:** presigned POST 5 minutes with `content-length-range` + content-type; publish verifies magic bytes and pins `version_id`; read URLs expire after 60 s and are only issued once an unlock exists.
5. **Outbox:** a state change and its event share one transaction; the relay uses `FOR UPDATE SKIP LOCKED`; consumers commit offsets manually after handling succeeds and stay idempotent.
6. **Cache is not the source of truth:** Redis GEO only narrows down public candidates; when it fails, is not `ready`, or returns 200 results, fall back to full PostGIS. Private capsules are always queried from PostgreSQL.
7. **Identity:** an account is bound to `(issuer, subject)`; `username` is unique and lowercase; JWTs are checked for issuer, audience `capsule-api` and `typ=Bearer`.
8. **Draft immutability:** after `sealed_at`, content, location and time cannot change; repeating `SaveDraft` with identical data is idempotent, otherwise it returns `409`.
