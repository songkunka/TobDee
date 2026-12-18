# Next.js Build & Runtime Safety Protocol

> **Scope:** Development tooling, build artifact ownership, and local runtime lifecycle for TobDee (Next.js 15 + React 19 on Windows).

---

## 1. Build Directory Ownership (Dev vs. Production Isolation)

[next.config.ts](../../next.config.ts) isolates development and production outputs using `PHASE_DEVELOPMENT_SERVER`:

| Mode | Command | Output Directory (`distDir`) | Notes |
|---|---|---|---|
| **Development** | `npm run dev` / `npm run dev:safe` | `.next-dev` | Used by `next dev --turbopack` only |
| **Production Build** | `npm run build` / `npm run build:safe` | `.next` | Used by `next build` (and Vercel/CI) |
| **Production Start** | `npm run start` / `npm run start:safe` | `.next` | Serves the compiled `.next` build |

Both `.next/` and `.next-dev/` are generated, Git-ignored directories.

---

## 2. Mandatory Lifecycle Rules

### Development (`npm run dev` / `npm run dev:safe`)
- Never manually delete or modify `.next-dev` while `next dev` is running.
- Never run two `next dev` processes against `.next-dev` concurrently.

### Production Build (`npm run build` / `npm run build:safe`)
- **Stop any running `next start` server using `.next` before rebuilding.**
- Never run `next build` concurrently with `next start` (or another `next build`).
- Never delete `.next` while a production server is running.
- A build must exit `0` and produce `.next/BUILD_ID` before starting production.

### Production Start (`npm run start` / `npm run start:safe`)
- Run `npm run start` only after a successful `npm run build`.
- Verify port `3000` (or `PORT`) is free before starting; never silently start duplicate servers or kill unknown processes.

### Browser Session After Rebuild
After any new production build or server restart:
1. Close stale `localhost:3000` tabs (old client bundles retain old Server Action IDs and can trigger `Failed to find Server Action`).
2. Open a fresh browser tab and reload `http://localhost:3000`.
3. Re-authenticate if required, and verify navigation and **Logout** before treating the build as healthy.
4. Do **not** add `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` as a workaround for local single-instance build mismatches.

---

## 3. Safe Helper Commands

| Script | Purpose |
|---|---|
| `npm run dev:safe` | Runs `scripts/next-safety.mjs preflight dev` (verifies port 3000 is free) then starts `next dev --turbopack` |
| `npm run build:safe` | Runs `scripts/next-safety.mjs preflight build` (blocks if port 3000 is occupied) then runs `next build` |
| `npm run start:safe` | Runs `scripts/next-safety.mjs preflight start` (verifies port 3000 is free, `.next/BUILD_ID` exists, and `.next/static/development` does not exist) then starts `next start` |
| `npm run clean:next` | Safely removes `.next` only after verifying port 3000 is not occupied |

---

## 4. Controlled Windows Recovery Workflow

Use this procedure **only** when `.next` artifacts are confirmed inconsistent (e.g., `Cannot find module '../chunks/ssr/[turbopack]_runtime.js'` or mixed dev/prod artifacts)—not as a default response to every runtime error:

1. **Stop the Next.js server** in its owning terminal (`Ctrl+C`), or inspect port ownership without killing unknown processes:
   ```powershell
   Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq 3000 } | Select-Object LocalAddress, LocalPort, OwningProcess
   ```
2. **Verify port `3000` is no longer occupied** (the command above returns nothing).
3. **Verify `.next` is Git-ignored** (`/.next/` in `.gitignore`) and clean only `.next`:
   ```powershell
   npm run clean:next
   ```
4. **Run a clean production build** and verify `BUILD_ID`:
   ```powershell
   npm run build:safe
   Get-Content .next\BUILD_ID
   ```
5. **Start the production server**:
   ```powershell
   npm run start:safe
   ```
6. **Verify in a fresh browser tab**: open `http://localhost:3000`, sign in, navigate across routes, and test **Logout**.
