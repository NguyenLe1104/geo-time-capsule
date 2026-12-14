---
name: github-pr-autopilot
description: >-
  Autonomous GitHub Pull Request lifecycle for Geo Time Capsule: commit & push to a
  feature branch, open/reuse a PR, run an independent review + read GitHub feedback
  and CI logs, fix findings and re-push in a bounded loop, and squash-merge into
  master automatically once CI ('mobile' + 'backend') and review gates pass.
  Use whenever asked to push, open a PR/MR, address PR review feedback, or auto-merge.
---

# GitHub PR Autopilot

Standardizes the automated `branch -> PR -> independent review -> fix -> re-push -> squash-merge` workflow across **Antigravity**, **Codex**, and **GitHub Actions**.

## Prerequisites (one-time per machine/repo)

1. Install and authenticate GitHub CLI:
   ```powershell
   winget install --id GitHub.cli
   gh auth login
   ```
2. Run the idempotent repository setup script once:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/setup-github-autopilot.ps1
   ```
3. Ensure `.github/workflows/auto-pr.yaml` and `.github/workflows/auto-merge.yaml` are merged on `master` (GitHub only fires `workflow_run` workflows defined on the default branch).

## Safety Invariants

- **Never push directly to `master`.** Always work on a branch (`feat/...`, `fix/...`, `chore/...`, `docs/...`, `refactor/...`).
- **No self-approval without independent review.** The review pass must run in an independent context (the other agent in 2-agent mode, or a fresh read-only review subagent / session inspecting only `AGENTS.md`, `TASK-xxx.md`, and the PR diff).
- **Bounded fix loop (max 3 rounds).** If blocking review findings or CI failures still remain after 3 fix-and-push iterations, stop, add the `do-not-merge` label (`gh pr edit --add-label do-not-merge`), and report the exact blockers to the user.
- **Respect manual brakes.** Never override or remove `do-not-merge` or un-draft a `wip/*` PR unless explicitly instructed by the user.
- **Stale review invalidation.** Every new push to an open PR automatically strips `ai-reviewed` via `.github/workflows/auto-merge.yaml`, so every new commit must pass review before merging.

## End-to-End Autopilot Procedure

### Step 1 — Local Verification & Commit
1. Confirm you are on a feature branch (not `master`) and check `git status --short`.
2. Run the repo verification gate before pushing:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .agents/skills/geo-capsule-engineering/scripts/verify.ps1
   # Add -Smoke if API, DB, or worker flows changed (with Docker Compose running)
   ```
3. Stage only task-scoped files and commit with a clear conventional commit message (`feat:`, `fix:`, `chore:`, `refactor:`, `docs:`).

### Step 2 — Push & Open / Reuse Pull Request
Run:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action ensure-pr
```
This pushes the branch, opens a PR to `master` if none exists (or reuses the open PR), and ensures the `automerge` label is attached.

*(If you push via plain `git push` without running `ensure-pr`, `.github/workflows/auto-pr.yaml` automatically opens the PR on GitHub with the `automerge` label.)*

### Step 3 — Independent Review -> Fix -> Re-push Loop (max 3 rounds)
Repeat up to **3 rounds**:

1. **Collect GitHub feedback & CI state:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action feedback -Json
   ```
   This retrieves unresolved inline review threads (from Copilot Code Review, CodeRabbit, Qodo, human, or peer agent), PR reviews/comments, and failed CI job log excerpts.

2. **Run Independent Review Pass:**
   - **2-agent mode:** Hand off the PR number/diff and `TASK-xxx.md` to the non-owner agent (Codex or Antigravity).
   - **1-agent mode (Antigravity):** Invoke a fresh read-only `research` subagent (Role: `Independent PR Reviewer`) given **only** the PR diff (`git diff origin/master...HEAD`), `AGENTS.md`, and `TASK-xxx.md` (if applicable). Instruct it to return:
     - `VERDICT: APPROVED` or `VERDICT: CHANGES_REQUESTED`
     - Concrete `P0` / `P1` blockers (architecture boundary violations, security/privacy leaks, missing Zod parsing, missing outbox transaction, broken backward compatibility, missing tests, bugs) with file/line references.
     - Non-blocking `P2` suggestions (do not block merge).

3. **Act on Findings:**
   - **If there are ANY `P0`/`P1` findings, unresolved GitHub review threads, or failed CI checks:**
     1. Record the findings on the PR:
        ```powershell
        powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action request-changes -Comment "<structured findings>"
        ```
     2. Fix every blocking issue and CI failure cleanly; add a regression test where appropriate.
     3. Re-run `verify.ps1` locally until green.
     4. Commit (`fix: address PR review feedback`) and `git push`.
     5. Resolve only the GitHub review threads you actually addressed:
        ```powershell
        powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action resolve-threads -ThreadIds <id1>,<id2>
        ```
     6. Start the next round (check feedback + independent review again on the new head SHA).
   - **If `VERDICT: APPROVED` with 0 `P0`/`P1` findings and 0 unresolved threads:**
     1. Post the clean review summary and apply the `ai-reviewed` + `automerge` labels:
        ```powershell
        powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action mark-reviewed -Comment "<!-- review-verdict: APPROVED -->`nIndependent review passed (0 blockers, 0 unresolved threads)."
        ```
     2. Proceed to Step 4.

### Step 4 — Wait for CI & Auto-Merge into `master`
Run:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/pr-autopilot.ps1 -Action merge -Watch -SyncMaster
```
- Watches GitHub Actions `Checks` (`mobile` + `backend`).
- If CI fails while watching, return to Step 3 (`-Action feedback`) to inspect failed logs, fix, push, and re-review (within the 3-round limit).
- Once `Checks` is green and `ai-reviewed` + `automerge` are present with 0 unresolved threads, either `.github/workflows/auto-merge.yaml` or `pr-autopilot.ps1` squash-merges the PR into `master` and deletes the feature branch.
- `-SyncMaster` fast-forwards local `master` and removes the merged local branch.

## Labels Reference

| Label | Meaning |
|---|---|
| `automerge` | Eligible for automatic squash-merge into `master` once all gates pass |
| `ai-reviewed` | Independent review passed for the current head commit (auto-removed on new push) |
| `changes-requested` | Blocking review findings exist; author must fix and push |
| `do-not-merge` | Manual pause switch; stops auto-merge until removed |
