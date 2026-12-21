# TobDee Project Rules for AI Agents

## Build & Runtime Safety (Mandatory)

Follow [docs/development/build-runtime-safety.md](./docs/development/build-runtime-safety.md) for all Next.js dev, build, and start operations:

1. **Build Directory Isolation:** Development (`next dev --turbopack`) writes to `.next-dev`; production (`next build` / `next start`) writes to `.next`.
2. **No Concurrent Writes:** Never run `next build` while `next start` is running on `.next`, and never delete `.next` or `.next-dev` while a server using that directory is active.
3. **Port & Process Preflight:** Check port `3000` before starting or rebuilding (`npm run dev:safe`, `npm run build:safe`, `npm run start:safe`). Never silently kill unknown processes.
4. **Controlled Cleanup Only:** Use `npm run clean:next` only when `.next` artifacts are confirmed inconsistent and port `3000` is free.
5. **Browser Refresh After Rebuild:** After rebuilding production, close stale `localhost` tabs and test in a fresh tab (prevents `Failed to find Server Action` mismatches).

## Production-Ready UI Copy Only (Mandatory)

Never display text, badges, banners, or notices that imply the website is unfinished, a prototype, a mockup, a demo, a sandbox, or a trial environment:

1. **Forbidden UI Copy:** Do not use words or phrases such as `Sandbox`, `Mock`, `Mockup`, `ทดลอง`, `ช่วงทดลอง`, `โหมดทดลอง`, `ฉบับทดลอง`, `ยอดทดลอง`, `จำลอง`, `สมมติ`, `ไม่มีการจ่ายเงินจริง`, `ยังไม่เปิดให้บริการ`, or `UNCONFIGURED` in any user-facing UI, landing page, FAQ, modal, status message, or policy page.
2. **No Environment / Trial Warning Banners:** Never render yellow/amber environment or sandbox status banners (e.g., `EnvStatusBanner`, `Sandbox / Mock` badges, or `DEV/STAGING/UNCONFIGURED MODE` badges) in the UI.
3. **Production Presentation Always:** All user-facing copy must read as a live, production-ready platform. Keep internal safety guards and backend flags in code only—never expose them as "unfinished/sandbox" disclaimers to users.
