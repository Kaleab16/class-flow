# ClassFlow 0.1 — Implementation Checklist

## Stage 1: Foundation & Architecture
- [x] Audit repository, dependencies, and runtime compatibility
- [x] Document Cloudflare Workers/D1 vs. Node/SQLite unified architecture (`docs/ARCHITECTURE_AUDIT.md`)
- [x] Shared SQLite/D1 Drizzle schema (`src/db/schema.ts`) and initial SQL migration (`drizzle/0000_initial.sql`)
- [x] Idempotent multi-institution seed dataset (`src/db/seed.ts`)
- [x] Better Auth + Hono API core (`src/server/auth.ts`, `src/server/app.ts`)
- [x] Node Express + Vite dev/prod server (`server.ts`) and Cloudflare Worker entry (`src/worker.ts`)
- [x] Shared Zod validation schemas & domain types (`src/shared/`)

## Stage 2: Design System & Responsive Application Shell
- [x] Warm academic palette (`#FAF7F2`, `#111111`, `#EA580C`, `#F2EEE7`, `#E7E0D7`) & typography (`Plus Jakarta Sans`, `Manrope`, `IBM Plex Mono`)
- [x] Reusable accessible UI component system (`src/components/ui/Primitives.tsx`)
- [x] Independent Mobile (bottom nav, compact top bar, thumb-friendly cards/drawers) & Desktop (persistent sidebar, structured grid, contextual panels) shells (`src/components/shell/AppShell.tsx`)
- [x] Authentication view with non-production dev preview switching + real registration/sign-in (`src/components/auth/AuthScreen.tsx`)
- [x] Notification center, profile menu, search/filters, toast feedback, skeletons, empty/error states

## Stage 3: Student Workspace
- [x] Overview (action-first dashboard, deadlines, pending requests, group responsibilities, open polls, approved library resources)
- [x] Announcements (search, category/date filter, authority labels, read & acknowledgment)
- [x] Ask Permission (private request submission, private attachments, status tracking, authorized replies, hidden internal notes)
- [x] Student Development (11 real practical modules with objectives, lessons, activities, persistent progress)
- [x] My Groups (group members, coordinator, responsibilities, task status updates, group updates)
- [x] AI Assistant (server-side `@google/genai` `gemini-4-hydrogen` with resilient deterministic fallback)

## Stage 4: Representative HQ, DRIFT Sync & Flow Coordinator
- [x] DRIFT Sync (shared feed, routine vs. joint decisions, strict no-self-approval, emergency audit trail)
- [x] Student Requests Inbox (assign owner, change status, internal coordination notes hidden from students, reply, escalate)
- [x] Announcements (draft, preview, publish, edit, archive, audience selection)
- [x] Polls & Tools (polls, surveys, availability checks, meeting/event coordination, duplicate-vote prevention)
- [x] Shared Tasks (mobile-first creation & updates, priorities, due dates, overdue flags, comments, history)
- [x] Flow Coordinator (deterministic workload balancing, neutral fallback when skill/availability missing, explainable recommendations)
- [x] Contribution Activity (12-week heatmap backed strictly by verified contribution events, individual vs. shared)
- [x] Leadership Development (5 practical rep modules & progress tracking)

## Stage 5: Teacher Workspace & Academic Management
- [x] My Courses (multi-course, multi-section switcher, enrollment & activity overview)
- [x] Sections (roster, assigned reps, course relationships, section boundary enforcement)
- [x] Announcements (official teacher authority badge, draft/schedule/publish/edit/archive)
- [x] Academic Library (private file upload, MIME/size validation, categories, search, approval workflow, versioning, archive)
- [x] Assignments (individual & group format, instructions, requirements, deadlines, progress)
- [x] Group Formation (12-step workflow with manual member adjustment & mandatory teacher approval before publishing)
- [x] Flow Coordinator & Delegated Tasks (operational delegation to reps/students/groups without academic authority transfer)
- [x] Student Feedback (polls, surveys, concerns, escalated issue response & resolution, summary reports)

## Stage 6: Integration, Security, Responsive QA, PWA & Release
- [x] PWA Manifest, generated PNG icons (`192x192`, `512x512`, maskable, `apple-touch-icon`), Service Worker (`vite-plugin-pwa`), offline indicator, install UI
- [x] Automated Unit, Integration, Migration, Auth & Security RBAC Test Suite (`tests/*.test.ts`)
- [x] Security audit & PoC documentation (`walkthrough.md`)
- [x] Production Vite build (`npm run build`), TypeScript check (`npm run lint`), and live server verification
- [x] Final Release Report
