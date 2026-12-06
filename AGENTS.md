This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Project handoff

Read [PROJECT_PLAN.md](PROJECT_PLAN.md) and [PROJECT_STATUS.md](PROJECT_STATUS.md) before resuming project work. The plan records the product scope and architecture for the Expo app and Go backend. The status file records completed checks and the next acceptance milestone. Use [README.md](README.md) for setup and test commands.

## Engineering rules (always apply)

Before changing code, read the skill [geo-capsule-engineering](.agents/skills/geo-capsule-engineering/SKILL.md) and follow its procedure. The short rules below are mandatory for every change.

**Precedence:** `AGENTS.md` and `geo-capsule-engineering` override any external or general skill (including the vendored official Expo skills in `.agents/skills/`). If a general skill conflicts with project conventions (for example, bypassing `createAPI`/Zod, changing token storage, or altering the folder layout), follow the project rules.

### Architecture
1. **Dependencies point toward the business core.** `backend/internal/capsule` holds entities, rules (`CanUnlock`), use cases (`Service`) and the `Repository`/`ObjectStorage`/`GeoIndex` interfaces. It must not import `transport`, `store`, `worker`, pgx, redis, aws or net/http. `transport` decodes HTTP and calls use cases; `store` implements the interfaces; `cmd/capsule/main.go` is the only place that wires things together.
2. **Mobile layers:** `src/app` handles screens and navigation only; `src/presentation` holds UI and display state; `src/domain` holds Zod schemas, types and pure functions; `src/data` handles the API client, session and device integration (location, notifications, storage). Screens call the API only through `useCapsuleSession().api`, never `fetch` directly. Every response is parsed with a Zod schema from `src/domain`.
3. **The backend is the source of truth.** Read access, unlock time (`clock_timestamp()` in PostgreSQL) and distance (PostGIS) are always decided on the server. The mobile app only displays state. Redis GEO, Kafka and Asynq are auxiliary: if they go down, results may be slower or stale but must never be wrong.

### Data and security invariants
4. Every business state change that emits an event writes the outbox **in the same transaction**. Every consumer and job must be idempotent (`ON CONFLICT`, stable `TaskID`) because delivery is at-least-once.
5. Do not leak private data: a user who is not the recipient gets `404`; radar responses never contain `center`; distance and bearing stay rounded; media is read only through short-lived presigned URLs, issued after an unlock is recorded. Never log tokens, precise coordinates or message content.
6. Secrets live only in `.env` (gitignored). Never put secrets in `EXPO_PUBLIC_*`. Access tokens stay in memory and refresh tokens in SecureStore.

### Code
7. TypeScript stays `strict`; external data enters as `unknown` and goes through Zod; do not use `any` or `as` to silence errors. Go: `gofmt`; pass `context.Context` from the request down to queries; return domain errors (`capsule.ErrX`) and map them to HTTP only in `transport.fail`; wrap errors with `%w` when adding context.
8. Name things after the business: `CanUnlock`, `radiusM`, `unlock_at`. Reuse the existing service, schema and API client. Only add an interface or module when it serves a concrete boundary (for example, testing a use case without PostgreSQL).
9. Keep changes small: no unrelated refactors, do not edit `android/`, `ios/`, `.expo/` (generated), and do not add a dependency without a stated reason (mobile: `npx expo install`).

### Compatibility and verification
10. When the API contract changes, update `backend/openapi.yaml`, the Zod schema, the `messages` table in `src/data/api.ts` (for new error codes) and the related tests in the same change. Schema changes must be additive and idempotent in `schema.sql` (`IF NOT EXISTS`, nullable/default) and must run on existing data. If an old APK breaks, state which version and how to upgrade.
11. Business logic changes need tests for the success case plus edge and error cases; bug fixes need a regression test at the right layer. Run `.agents/skills/geo-capsule-engineering/scripts/verify.ps1` (add `-Smoke` when the API flow changes) before reporting done. GPS, media and background notification changes must be confirmed on a real Android APK; list any cases still waiting for a device.
12. The final report must list: files changed, commands run with results, cases not yet verified, and any compatibility impact.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
