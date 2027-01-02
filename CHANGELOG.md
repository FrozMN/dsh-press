# Changelog

## 0.1.3 — 2027-01-02

Automated DSH compatibility sync for DSH `0.4.0-rc.2`.

### Changed

- The existing `engines.dsh` range (^0.3.0-rc.2 || ^0.4.0-rc.1) already admitted this release.
- Recorded DSH `0.4.0-rc.2` in `.github/dsh-compat.json` and bumped the plugin patch version for this compatibility release.

## 0.1.2 — 2026-12-27

### Fixed

- Support DeepSeek Harness `0.4.0-rc.1` by declaring
  `engines.dsh: "^0.3.0-rc.2 || ^0.4.0-rc.1"`. The previous range rejected
  DSH 0.4 before the Host or Client half could load.
- Make `npm test` work under Windows command shells by using Node's test
  runner discovery instead of a POSIX-only shell loop. Add `npm run check`
  for syntax checks.
- Read the Host's advertised version from `package.json` at startup instead
  of duplicating it in `index.js`; automated compatibility bumps keep the
  manifest and `/dsh-press/api/state` in lockstep.

### Verified

- Exercised the Host plugin on a real, isolated DSH `0.4.0-rc.1` Web profile:
  the bundle activated, owner-authenticated `/dsh-press/api/state` and
  `/dsh-press/api/action` returned HTTP 200, the real inventory reported
  DSH `0.4.0-rc.1`, and a sync key persisted through the credential store
  across a Host restart.
- Audited the DSH services and Client surfaces used by dsh-press against the
  `0.4.0-rc.1` package sources. dsh-press does not read or write Workspace
  storage directly, so the Workspace v3 migration does not change its snapshot
  format or sync behavior.
- Added regression coverage for the `0.4.0-rc.1` bundle/plugin inventory
  shapes and `ChangeResult` outcomes.
- Added `check.yml` and the six-hourly `dsh-upstream-watch.yml`. The watcher
  resolves npm's stable `latest` dist-tag (or an explicitly selected preview
  channel), prepares a compatibility patch only for newer DSH releases, boots
  the target runtime in isolation for real endpoint validation, and opens a
  pull request only after all checks pass. Failures keep the candidate patch
  as an artifact and are reported as an issue.

## [0.1.1] - previous upstream main

- Plugin inventory sync with sync codes / encrypted relay. See repository
  history for the changes made in this release.
