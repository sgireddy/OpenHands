---
name: customize-canvas
description: >
  This skill should be used when the user asks to "customize Agent Canvas",
  "enable integrations in local Canvas", "unlock Connect Repo / git provider UI
  for the local backend", "apply my Canvas customizations", "sync my OpenHands
  fork and re-apply customizations", or "build a customized Canvas image". It
  owns the fork-and-reconcile workflow for sgireddy/OpenHands: keep `main` equal
  to upstream OpenHands/OpenHands, keep customizations isolated on `integration`,
  cut a per-version release branch, apply + validate changes end to end, build
  hardened images via the openhands-deployment repo, and (after human sign-off)
  open a PR back into `integration`.
triggers:
- /customize-canvas
- customize canvas
- enable integrations
- sync fork and re-apply
---

# Customize Agent Canvas (fork-and-reconcile)

Agent Canvas (`@openhands/agent-canvas`, **MIT**) is fully open source and lives
in the fork **`sgireddy/OpenHands`** (the 1.x monorepo; `src/` is the React
frontend, `bin/agent-canvas` the server entry). Because it is MIT, we customize
at the **real TypeScript source level** — never by patching the minified bundle
inside a published image.

This skill exists to make customizations **permanent but reconcilable**: upstream
ships fast, so every customization must re-apply cleanly on top of a newer
upstream without hand-editing twice.

## The two repos this skill connects

| Repo | Mac path | Role |
|------|----------|------|
| `sgireddy/OpenHands` (fork of `OpenHands/OpenHands`) | `~/projects/OpenHands` | Canvas **source**. Carries the branch model below. |
| `sgireddy/openhands-deployment` | `~/projects/openhands-deployment` | **Hardening/build**: overlays, CVE pins, `POLICY_MAX_CRITICAL=0`, multi-arch build/scan/push. Read its `AGENTS.md` before building. |

Git auth: use the operator-provided GitHub credential — the injected
`GITHUB_TOKEN` secret, or a token file configured out-of-repo by the operator
(never commit tokens or their paths). SSH push works once the operator key is set.

## Branch model (do not deviate)

```
main                         == upstream OpenHands/OpenHands main (never customized)
integration                  == customization MAIN; LOCKED/protected; PR-only
customization-release_<ver>  == per-version working branch; apply + validate here
```

- **`main`** is a mirror of source. Only ever updated by syncing upstream.
- **`integration`** is the canonical home of our customizations. It is
  **protected** (see "Lock integration" below) so changes land only through a
  reviewed PR after end-to-end human verification.
- **`customization-release_<ver>`** is where work happens for a given upstream
  version `<ver>` (e.g. `customization-release_1.54.0`). It is branched from
  `integration`, rebased onto a freshly-synced `main`, then the customizations
  are applied/validated. When the human signs off, it is PR'd into `integration`.

## The repeatable procedure

1. **Sync `main` with source.**
   ```bash
   cd ~/projects/OpenHands
   git fetch upstream --tags --quiet          # upstream = OpenHands/OpenHands
   git checkout main && git merge --ff-only upstream/main
   git push origin main
   ```
   Confirm `git rev-list --left-right --count main...upstream/main` is `0  0`.
   Record the version: `git describe --tags main` (e.g. `v1.54.0-...`).

2. **Create the release branch and rebase our customizations onto the new source.**
   ```bash
   VER=$(git describe --tags --abbrev=0 main | sed 's/^v//')
   git checkout -B "customization-release_${VER}" integration
   git rebase main        # replays integration's customization commits onto new source
   ```
   Resolve conflicts here — this is the reconcile step. If `integration` only
   carries this skill (first run), there is nothing to rebase yet; apply the
   customizations fresh (step 3) and they become the first customization commits.

3. **Apply the customizations (source-level, minimal).**
   The headline customization is **enable Integrations + Connect-Repo for the
   LOCAL backend**. In upstream these are gated to a cloud backend. Relevant
   source (verified present in 1.54.0):
   - `src/components/features/settings/integrations-settings-link.tsx`
   - `src/components/features/home/repo-selection-form.tsx`
   - `src/hooks/query/use-native-git-integrations.ts`
   - `src/hooks/query/use-cloud-integrations-config.ts`
   - `src/api/cloud/git-providers-service.api.ts`, `git-service.api.ts`
   - the `getActiveCloudBackend()` / `kind !== "cloud"` guards under `src/api/cloud/`
   The LOCAL backend ALREADY serves git (`/api/git/repositories/search`,
   clone/push over HTTPS with `GITHUB_TOKEN`). So the customization is to let the
   gated UI render against the local backend's existing git routes — the SMALLEST
   change that does so. Keep each change as a focused commit with a clear message.
   **Minimal-change rule:** touch only what's needed; prefer feature-flag/branch
   edits over broad refactors so rebases stay cheap.

4. **Validate end to end (live, like a user).**
   Use the fork's own `verify-openhands` skill / `control-openhands` tooling, or
   the deployment Canvas launcher.
   Build the frontend from source and run it; confirm in the real UI that:
   - "Integrations" appears in Settings and lists GitHub.
   - "Connect Repo" appears in New Conversation and lists real repos.
   - Clicking through performs a **real clone** end to end (no 401, no cloud 404).
   Capture before/after evidence (screenshots or API traces). Do not proceed on
   "the route rendered" — prove the user-visible behavior.

5. **Build hardened images via the deployment repo.**
   Switch to `~/projects/openhands-deployment` (its `AGENTS.md` is authoritative):
   - Point the Canvas overlay build at the customized source image/tag.
   - Apply CVE fixes exactly as the deployment flow does: `PIP_UPGRADES_*`, apt
     live-mirror repoint, emSign/eMudhra strip, Option-B toolchain strip.
   - Enforce `POLICY_MAX_CRITICAL=0`; build multi-arch (amd64+arm64); Trivy
     re-scan **BY DIGEST** from the registry; accept only the documented
     unfixable floor (libxml2 CVE for browser-capable images).
   - Update `examples/oh-canvas.sh` + launcher digest pin + `AGENTS.md` tags
     table. Keep sh+ps1 parity for any script change.

6. **Human verification gate, then PR into `integration`.**
   Only after the human confirms the built image works end to end:
   ```bash
   cd ~/projects/OpenHands
   git push origin "customization-release_${VER}"
   # open PR: customization-release_<ver>  ->  integration
   ```
   Do NOT push to `integration` directly and do NOT self-merge. The PR is the
   audit trail of what customization landed for which upstream version.

## Lock / protect the `integration` branch

Protect it so it only changes via reviewed PR (GitHub branch protection). Via API
(run on the Mac with a REST-scoped token):
```bash
cd ~/projects/OpenHands
TOKEN=<a REST-scoped PAT with repo admin>
curl -X PUT \
  -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/sgireddy/OpenHands/branches/integration/protection \
  -d '{
    "required_status_checks": null,
    "enforce_admins": false,
    "required_pull_request_reviews": {"required_approving_review_count": 1},
    "restrictions": null,
    "allow_force_pushes": false,
    "allow_deletions": false
  }'
```
Or in the GitHub UI: **Settings -> Branches -> Add branch ruleset/protection
rule** for `integration` -> require a pull request before merging, block force
pushes and deletions. (The fine-grained Canvas git token typically can't call
the protection API — use a REST-scoped PAT or the UI.)

## Guardrails

- NEVER customize `main`; it must stay byte-equal to upstream.
- Keep customizations as small, well-labeled commits so `git rebase main` is cheap.
- If upstream relocates/renames the gated source, the rebase will conflict —
  that is the signal to re-target the patch, not to force it.
- Re-run this whole procedure per upstream bump; the per-version release branch
  name preserves the reconcile history.
