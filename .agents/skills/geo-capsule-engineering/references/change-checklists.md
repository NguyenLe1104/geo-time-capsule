# Checklists by change type

Tick through the relevant section before reporting done. A single change can match several sections.

## A. Business logic

- [ ] The rule lives in `internal/capsule` (pure function or `Service` method) and does no I/O beyond the interfaces.
- [ ] Input is validated in `Service` (lengths, ranges, enums, `ValidID`); invalid input returns `capsule.ErrInvalid`.
- [ ] Table-driven test in `internal/capsule/*_test.go`: success case, exact boundary (e.g. `distance + accuracy == radius`), just past the boundary, and each error code.
- [ ] Use a fixed time (`time.Date(...)`) in tests, never `time.Now()`.
- [ ] Re-check invariants 1–3 and 8 in [architecture.md](architecture.md#invariants).

## B. API contract

- [ ] Route uses Go 1.22+ `ServeMux` syntax (`"POST /v1/..."`), auth goes through `a.authorize` / `a.withID`.
- [ ] Body is decoded with `decode` (32 KB limit, `DisallowUnknownFields`); required coordinates use pointers so a missing field can be told apart from 0.
- [ ] Every new error is added to the table in `transport.fail` with the right status (400 invalid, 403 locked, 404 missing/not authorised, 409 conflict/too_early, 422 location/media).
- [ ] `backend/openapi.yaml` updated (path, schema, error responses).
- [ ] Matching Zod schema in `src/domain/capsule.ts` + method in `createAPI` + Vietnamese message in `messages` (`src/data/api.ts`) for new error codes.
- [ ] Backward compatible: only add optional fields; do not rename or remove fields an installed APK still uses. If you must break compatibility, add a `/v2` route or write down the affected APK version.
- [ ] Update `scripts/smoke.mjs` if the end-to-end flow gains a behaviour; run `verify.ps1 -Smoke`.

## C. Database

- [ ] Change goes in `backend/internal/store/schema.sql`, idempotent (`CREATE ... IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`), and runs inside the migration transaction with an advisory lock.
- [ ] New columns are nullable or have a `DEFAULT` so existing data stays valid; backfill in a separate statement if needed.
- [ ] Do not drop/rename columns the running code still reads (expand → migrate → contract across 2 releases).
- [ ] Indexes for new query patterns (GiST for geography, partial index with `WHERE sealed_at IS NOT NULL` when the query has that condition).
- [ ] Test on existing data: `docker compose run --rm migrate` against the current volume, then `docker compose run --rm seed` and `verify.ps1 -Smoke`.
- [ ] Map new PostgreSQL error codes in `store.translate` if needed.

## D. Events and worker

- [ ] New event: added to the outbox in the same transaction as the state change; the `kind` is in the consumer's `valid` check (`worker.consume`); event `version` is preserved.
- [ ] Consumers/jobs are idempotent: `ON CONFLICT`, stable `asynq.TaskID`, safe to run twice.
- [ ] No long network calls inside a DB transaction without a timeout (`context.WithTimeout`).
- [ ] Metric for the new background job if it matters for operations (Prometheus naming `capsule_<thing>_<unit>`), registered in `init()`.
- [ ] Rehearse failure when the change touches the event path: `node scripts/recovery.mjs`.

## E. Mobile UI

- [ ] Screens in `src/app` stay thin; reuse `Page`, `Title`, `Copy`, `Action`, `Field`, `Group`, `Problem`, `Loading`.
- [ ] Server data goes through `useQuery`/`useMutation`; errors are shown with `<Problem error=... />`; loading uses `<Loading />`.
- [ ] Do not pass a function to `style` on `Pressable` (NativeWind drops it); see [known-pitfalls.md](known-pitfalls.md).
- [ ] Vietnamese text matches the existing tone; accessibility: `accessibilityRole`, `accessibilityLabel` for inputs.
- [ ] New route: file in `src/app`, title added to `Stack.Screen` in `_layout.tsx`; deep links handled in `src/app/+native-intent.tsx`.
- [ ] `npx.cmd tsc --noEmit` and `npx.cmd expo lint` pass (the verify script runs both).

## F. Device features

- [ ] Request the minimum permissions, at the moment of use; handle the denied case with a clear message.
- [ ] Location sent to unlock includes `accuracy_m` and `observed_at` from the device; never fake accuracy.
- [ ] Media: photo is JPEG ≤ 8 MB (resize to 1600 px), audio is M4A ≤ 3 MB / 30 s; the server must still check.
- [ ] Geofencing: at most 20 regions, notification radius ≥ 150 m, 24 h dedupe; pin capsules only (radar capsules have no center).
- [ ] New native modules → rebuild the dev client/APK (Continuous Native Generation, never edit `android/` by hand).
- [ ] Verify on the emulator (`adb emu geo fix <lng> <lat>`) and **write down the cases still waiting for a real device** (screen off, force-stop, weak GPS).
