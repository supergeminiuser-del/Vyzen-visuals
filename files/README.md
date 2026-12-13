# files/

The real mod file lives here as **`vyzen.jar`** and is served at `/download`
through the gated route in `server/app.js` — never as a static file.

- Integrated: 2026-12-13 (supplied by the project owner)
- SHA-256: `364C93B2B77E2A61FC8FC90B251F628E3A342A433FD0B93F2125D27893B39030`
- Size: 64,929 bytes

To ship a newer build, replace `vyzen.jar` with the new jar and redeploy.
If `vyzen.jar` is missing, `/download` returns 503 instead of serving a
stand-in file.

Commit this file to your repo before deploying to a free host — free
instances have ephemeral filesystems and will not keep uncommitted files.
