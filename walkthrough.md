# Security Summary

**Reviewed Files**: 54
**Issues Resolved**: 3

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Preview Credential Exposure | `src/server/routes/common-routes.ts` | 40 | The unauthenticated preview-accounts endpoint returned a plaintext seed password field in JSON and remained active whenever `ALLOW_PREVIEW_ACCOUNTS` was not explicitly `"false"`. | High | Fixed | Removed password output from `/api/preview-accounts`, disabled preview endpoints whenever `NODE_ENV === "production"`, and routed local development one-click sign-in through a server-only `/api/dev/preview-login` handler backed by Better Auth. |
| Cross-Tenant File & Offering Attachment | `src/server/routes/teacher-routes.ts` | 328 | Publishing a library resource or attaching an uploaded file to an announcement/request did not verify that the referenced `fileId` or `offeringId` belonged to the caller's section or account, allowing reassignment across offerings. | High | Fixed | Added server-side ownership and section verification in `POST /api/teacher/library`, `POST /api/teacher/announcements`, `POST /api/rep/announcements`, `POST /api/student/requests`, and `POST /api/files/upload`. |
| Cookie-Authenticated Cross-Origin Requests | `src/server/app.ts` | 44 | State-changing API routes accepted cookie-authenticated requests without verifying the browser `Origin` header when no Bearer token was present. | Medium | Fixed | Added `Origin` header validation against `baseUrl`, `APP_URL`, and `Host` / `X-Forwarded-Host` on all `POST`, `PUT`, `PATCH`, and `DELETE` requests lacking an `Authorization: Bearer` header. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `src/server/services/ai.ts` | `GEMINI_API_KEY` and `BETTER_AUTH_SECRET` are read strictly on the server via `process.env` or Cloudflare bindings and never exposed to client bundles. |
| Session Token Handling | `src/lib/api.ts` | Session Bearer tokens are held strictly in JavaScript memory (`inMemoryToken`) and never written to `localStorage` or `sessionStorage`; cookies use `HttpOnly` and `SameSite` safeguards. |
| Role Escalation Prevention | `src/server/auth.ts` | Self-signup marks `role` with `input: false` and enforces `role: "student"` in `databaseHooks.user.create.before`, blocking privileged role injection. |
| Database Queries | `src/server/routes/*.ts` | All queries use Drizzle ORM parameterized statements and Zod input validation (`src/shared/validation.ts`). |
| Private File Storage | `src/server/services/storage.ts` | Uploads enforce a 5 MB limit and strict MIME allowlist (blocking SVG/HTML), sanitize filenames, confine filesystem keys with `path.resolve` + `path.sep`, and serve downloads with `X-Content-Type-Options: nosniff` only after server-side RBAC checks. |
| Private Request & DRIFT Isolation | `src/server/routes/student-routes.ts` | Students only receive their own requests with `isInternal: false` replies filtered out; DRIFT joint approvals reject self-approval (`actorId === user.id`) with `403 SELF_APPROVAL_FORBIDDEN`. |
| Dependency Audit | `bun.lock` | `bun audit` found 0 critical/high advisories and 5 moderate advisories confined to dev/build-time transitive tools (`esbuild` inside `drizzle-kit`/`tsx`/`vite` and `glob`/`minimatch` inside `vite-plugin-pwa`). |

---

## PoC Verification

### 1. Preview Credential Exposure & Production Lockout

#### Summary
| Field | Value |
|---|---|
| Issue Type | Credential Exposure in Unauthenticated Endpoint |
| Impact | High |
| Affected File | `src/server/routes/common-routes.ts:40` |
| Test Scenario | `GET /api/preview-accounts` and `POST /api/dev/preview-login` under both development and `NODE_ENV=production` |

#### How It Was Fixed
`GET /api/preview-accounts` no longer returns any password string, and both `/api/preview-accounts` and `/api/dev/preview-login` are blocked whenever `NODE_ENV === "production"` or `ALLOW_PREVIEW_ACCOUNTS === "false"`. In local development preview, `/api/dev/preview-login` validates the email against a fixed 5-account allowlist and delegates directly to Better Auth on the server.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `GET /api/preview-accounts` or `POST /api/dev/preview-login` (`src/server/routes/common-routes.ts:40,78`) | Entry point reached |
| 2 | Handler evaluates `previewAllowed` (`NODE_ENV !== 'production' && ALLOW_PREVIEW_ACCOUNTS !== 'false'`) at lines 29–30 | In production, returns `{ enabled: false, accounts: [] }` or HTTP `403` |
| 3 | In development, `GET /api/preview-accounts` maps only public directory fields (`id`, `name`, `email`, `role`, `institutionCode`, `sectionCode`) | **Handled Safely** — zero passwords exposed |

#### Conclusion
**Fix Verified** — No password is ever returned over HTTP or bundled into client code, and preview login endpoints are disabled in production.

---

### 2. Cross-Institution / Cross-User File Ownership Bypass

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Resource Ownership Validation |
| Impact | High |
| Affected File | `src/server/routes/teacher-routes.ts:328` |
| Test Scenario | Northbridge teacher `marcus.wright@northbridge.edu` sends `POST /api/teacher/library` referencing Frontier Tech's `fileId: "file-raft-guide"` under his own `offeringId: "off-bio204-2a"` |

#### How It Was Fixed
`POST /api/teacher/library` now loads both the target offering and `storedFiles` record before writing, verifying `storedFile.uploadedById === user.id`. Matching ownership/section checks were added to `POST /api/teacher/announcements`, `POST /api/rep/announcements`, `POST /api/student/requests`, and `POST /api/files/upload`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/teacher/library` receives `{ offeringId: "off-bio204-2a", fileId: "file-raft-guide" }` from `usr-teacher-marcus` | Teacher owns `off-bio204-2a`, passes offering check at line 317 |
| 2 | Server fetches `storedFiles` row for `"file-raft-guide"` (`uploadedById: "usr-teacher-elena"`) at line 324 | Record retrieved |
| 3 | Ownership guard at lines 329–331 checks `storedFile.uploadedById !== user.id` | **Handled Safely** — rejected with HTTP `403 FORBIDDEN` before any DB write |

#### Conclusion
**Fix Verified** — Verified by automated test (`foundation-and-security.test.ts`), blocking cross-institution file reassignment.

---

### 3. Cross-Origin Cookie-Authenticated Mutation Guard

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Origin Request Validation |
| Impact | Medium |
| Affected File | `src/server/app.ts:44` |
| Test Scenario | `POST /api/student/requests` with `Origin: https://evil-attacker.example` and no `Authorization: Bearer` header |

#### How It Was Fixed
Middleware in `src/server/app.ts` inspects all state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) that rely on browser cookies instead of an explicit `Authorization: Bearer` header and rejects mismatched `Origin` headers.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/student/requests` enters Hono middleware (`src/server/app.ts:26`) with `Origin: https://evil-attacker.example` | Enters Origin guard at line 45 |
| 2 | Compares `Origin` against `rt.baseUrl`, `Host` / `X-Forwarded-Host`, and `APP_URL` at lines 52–62 | Mismatch detected (`allowed === false`) |
| 3 | Line 64 returns HTTP `403 FORBIDDEN` (`Cross-origin request rejected.`) | **Handled Safely** — request blocked before route execution |

#### Conclusion
**Fix Verified** — Verified by automated test (`foundation-and-security.test.ts`), rejecting cross-origin cookie mutations.
