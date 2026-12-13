# ClassFlow 0.1 — Repository Audit & Architecture Map

## 1. Initial Repository Audit Findings

Inspected workspace at `/app/applet`:
- **Existing Files**: Starter Vite + React 19 + Tailwind CSS v4 + TypeScript template (`index.html`, `package.json`, `metadata.json`, `tsconfig.json`, `vite.config.ts`, `src/App.tsx`, `src/main.tsx`, `src/index.css`).
- **Git Status**: No `.git` directory initialized in the sandbox workspace.
- **What Already Works**:
  - Vite 8.3.0 bundler with `@tailwindcss/vite` 4.3.3 and React 19.0.1.
  - TypeScript configuration (`tsconfig.json`) and `npm run lint` (`tsc --noEmit`).
- **What Was Missing / Placeholder**:
  - Backend server (`server.ts`), Cloudflare Worker entrypoint (`src/worker.ts`), Hono router, Drizzle schema, SQLite/D1 migrations, Better Auth integration, R2/local file storage, Gemini server-side endpoint, PWA manifest/service worker, and all three workspaces (Student, Representative HQ, Teacher).
- **Environment Compatibility Analysis (AI Studio Preview vs. Cloudflare Production)**:
  - **Compatibility Issue**: Google AI Studio's preview runtime executes Node.js (`v22.23.5`) on port `3000` inside an iframe rather than `workerd` (Cloudflare Workers + D1 + R2).
  - **Preservation Strategy (Single Source of Truth)**:
    1. All database tables and relations are defined once in `src/db/schema.ts` using `drizzle-orm/sqlite-core` and versioned SQL migrations in `drizzle/0000_initial.sql`.
    2. Production Workers (`src/worker.ts`) bind `drizzle-orm/d1` + `R2Bucket` (`env.FILES`) into the exact same Hono app (`src/server/app.ts`).
    3. Local Node / AI Studio Preview (`server.ts`) binds `drizzle-orm/better-sqlite3` (`.data/classflow.db`) + confined local file storage (`.data/uploads/`) into the **exact same Hono app** mounted on Express with `vite.middlewares`.
    4. Better Auth runs with `drizzleAdapter(db, { provider: 'sqlite' })` and the `bearer()` plugin + `SameSite=None; Secure; Partitioned` cookies so authentication works identically across iframe preview, desktop browsers, mobile PWAs, and Workers.

## 2. Multi-Institution Academic Hierarchy

`institutions` → `faculties` → `departments` → `programs` → `academicYears` → `sections`
- Reusable `courses` belong to `departments`.
- `courseOfferings` connect a reusable `course` to a `section`, `teacher`, and academic term.
- `enrollments` bind students and class representatives to `courseOfferings` and `sections`.
