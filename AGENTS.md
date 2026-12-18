# TobDee Project Rules for AI Agents

## Build & Runtime Safety (Mandatory)

Follow [docs/development/build-runtime-safety.md](./docs/development/build-runtime-safety.md) for all Next.js dev, build, and start operations:

1. **Build Directory Isolation:** Development (`next dev --turbopack`) writes to `.next-dev`; production (`next build` / `next start`) writes to `.next`.
2. **No Concurrent Writes:** Never run `next build` while `next start` is running on `.next`, and never delete `.next` or `.next-dev` while a server using that directory is active.
3. **Port & Process Preflight:** Check port `3000` before starting or rebuilding (`npm run dev:safe`, `npm run build:safe`, `npm run start:safe`). Never silently kill unknown processes.
4. **Controlled Cleanup Only:** Use `npm run clean:next` only when `.next` artifacts are confirmed inconsistent and port `3000` is free.
5. **Browser Refresh After Rebuild:** After rebuilding production, close stale `localhost` tabs and test in a fresh tab (prevents `Failed to find Server Action` mismatches).
