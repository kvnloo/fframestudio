# Build identity

The bridge-served editor shows the startup checkout SHA, branch and worktree state in Workspace. Unavailable fields read “unknown”; a hosted or folder editor does not reuse the bridge SHA as its own.

## Sub-features

- `workspace-build` shows Git identity independently of the project and library.
- `private-status` returns allowlisted fields only to an authenticated local client; the library label is generic.
- `anonymous-redaction` leaves the signed-out gate and the public health response free of build diagnostics.

## How to get to it (user POV)

- Follow the bridge's sign-in link, open Demo film, then choose Workspace settings.
- Repeat in a fresh phone-sized browser context.

## Driving it with Playwright

Preconditions: the isolated verification harness generated the demo film and started a throwaway bridge. Run `npm run verify` or `npm run verify -- --build-identity-only`.

- **Signed out.** Open the bridge URL, wait for `.gate`; `GET /status` without credentials returns 401.
- **Workspace.** Open the token link, click `.card[data-project="demo"]`, wait for `#preview-video`, then click `[data-action="settings"]`. Compare `#build-identity` to the checkout; capture Workspace at 1440 and 390 CSS pixels.
- **Status.** Use bearer authentication for `GET /status`; verify the version, expected build fields, bridge PID and generic library label. Verify `/health` is unchanged and the foreign-origin guard still returns 403.
- **Unavailable response.** Abort `/status`, reload and reopen Workspace. SHA, branch and worktree state must all explicitly read unknown.

## Gotchas

- The status is a startup checkout snapshot, not an artifact checksum or a check for subsequent file edits.
- Detached HEAD has no branch; an exported tree or custom web root has unknown Git identity.
- Do not use a private checkout or library for the evidence run.
