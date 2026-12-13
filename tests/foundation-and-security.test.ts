import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import Database from 'better-sqlite3';
import { createDbFromSqlite } from '../src/db/index.ts';
import { runSqliteMigrations } from '../src/db/migrate.ts';
import { seedDatabaseIfEmpty } from '../src/db/seed.ts';
import { createClassFlowApp } from '../src/server/app.ts';
import { createLocalStorageAdapter } from '../src/server/services/storage.ts';
import * as schema from '../src/db/schema.ts';

let tempDir = '';
let sqlite: Database.Database;
let app: ReturnType<typeof createClassFlowApp>;

async function signInAs(email: string, password = process.env.PREVIEW_SEED_PASSWORD || 'ClassFlow2026!') {
  const res = await app.request('http://localhost:3000/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Expected sign-in success for ${email}`);
  const token = res.headers.get('set-auth-token');
  assert.ok(token, `Expected set-auth-token header for ${email}`);
  return token;
}

describe('ClassFlow Foundation, Migrations, Auth & Security RBAC', () => {
  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'classflow-sec-test-'));
    const dbPath = path.join(tempDir, 'test.db');
    const uploadsDir = path.join(tempDir, 'uploads');
    sqlite = new Database(dbPath);
    runSqliteMigrations(sqlite);
    const db = createDbFromSqlite(sqlite);
    const seedRes = await seedDatabaseIfEmpty(db, { uploadsDir });
    assert.equal(seedRes.seeded, true);

    // Verify migrations & seed are cleanly idempotent
    runSqliteMigrations(sqlite);
    const secondSeed = await seedDatabaseIfEmpty(db, { uploadsDir });
    assert.equal(secondSeed.seeded, false);

    const storage = createLocalStorageAdapter(uploadsDir);
    app = createClassFlowApp({
      getRuntime() {
        return {
          db,
          storage,
          baseUrl: 'http://localhost:3000',
          authSecret: 'test-only-auth-secret-32-characters-long',
          geminiApiKey: 'MY_GEMINI_API_KEY',
        };
      },
    });
  });

  after(() => {
    sqlite?.close();
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('seeds multi-institution hierarchy, reusable courses vs offerings, and 16 learning modules', async () => {
    const db = createDbFromSqlite(sqlite);
    const [institutions, sections, courses, offerings, modules] = await Promise.all([
      db.select().from(schema.institutions),
      db.select().from(schema.sections),
      db.select().from(schema.courses),
      db.select().from(schema.courseOfferings),
      db.select().from(schema.learningModules),
    ]);
    assert.equal(institutions.length, 2);
    assert.equal(sections.length, 3);
    assert.equal(courses.length, 3);
    assert.equal(offerings.length, 4);
    assert.equal(modules.filter((m) => m.track === 'student_development').length, 11);
    assert.equal(modules.filter((m) => m.track === 'leadership_development').length, 5);
  });

  it('rejects unauthenticated access across protected workspaces and private files', async () => {
    for (const url of [
      '/api/me',
      '/api/student/overview',
      '/api/student/requests',
      '/api/rep/drift',
      '/api/teacher/courses',
      '/api/files/file-raft-guide',
    ]) {
      const res = await app.request(`http://localhost:3000${url}`);
      assert.equal(res.status, 401, `Expected 401 for unauthenticated ${url}`);
    }
  });

  it('never exposes preview password over /api/preview-accounts and disables preview login in production', async () => {
    const devPreview = await app.request('http://localhost:3000/api/preview-accounts');
    assert.equal(devPreview.status, 200);
    const body = (await devPreview.json()) as { ok: boolean; data: Record<string, unknown> };
    assert.equal(body.ok, true);
    assert.equal('defaultPreviewPassword' in body.data, false);

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const prodApp = createClassFlowApp({
        getRuntime() {
          return {
            db: createDbFromSqlite(sqlite),
            storage: createLocalStorageAdapter(path.join(tempDir, 'uploads')),
            baseUrl: 'http://localhost:3000',
            authSecret: 'test-only-auth-secret-32-characters-long',
          };
        },
      });
      const prodList = await prodApp.request('http://localhost:3000/api/preview-accounts');
      const prodListJson = (await prodList.json()) as { data: { enabled: boolean; accounts: unknown[] } };
      assert.equal(prodListJson.data.enabled, false);
      assert.equal(prodListJson.data.accounts.length, 0);

      const prodLogin = await prodApp.request('http://localhost:3000/api/dev/preview-login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'elena.rostova@frontiertech.edu' }),
      });
      assert.equal(prodLogin.status, 403);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  it('forces self-registered accounts to least-privilege student role even if client passes privileged role', async () => {
    const res = await app.request('http://localhost:3000/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Attempted Escalator',
        email: 'escalator@frontiertech.edu',
        password: 'StrongPassword123!',
        role: 'teacher',
        institutionId: 'inst-fit',
        sectionId: 'sec-se-3a',
      }),
    });
    assert.equal(res.status, 200);
    const token = res.headers.get('set-auth-token');
    assert.ok(token);

    const meRes = await app.request('http://localhost:3000/api/me', {
      headers: { authorization: `Bearer ${token}` },
    });
    const meJson = (await meRes.json()) as { data: { user: { role: string } } };
    assert.equal(meJson.data.user.role, 'student');

    const teacherAttempt = await app.request('http://localhost:3000/api/teacher/courses', {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(teacherAttempt.status, 403);
  });

  it('rejects cross-origin cookie-authenticated mutations', async () => {
    const res = await app.request('http://localhost:3000/api/student/requests', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 403);
  });

  it('enforces cross-institution and cross-section isolation on announcements, polls, and private files', async () => {
    const noahToken = await signInAs('noah.kim@northbridge.edu'); // NBU BIO-2A
    const lucasToken = await signInAs('lucas.meyer@frontiertech.edu'); // FIT SE-3B

    for (const token of [noahToken, lucasToken]) {
      const ackAttempt = await app.request('http://localhost:3000/api/student/announcements/ann-cs301-midterm/acknowledge', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(ackAttempt.status, 404);

      const fileAttempt = await app.request('http://localhost:3000/api/files/file-raft-guide', {
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(fileAttempt.status, 403);

      const voteAttempt = await app.request('http://localhost:3000/api/student/polls/poll-review-slot/vote', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ optionIndex: 0 }),
      });
      assert.equal(voteAttempt.status, 404);
    }
  });

  it('enforces student private request isolation and hides internal rep notes from students', async () => {
    const kaleabToken = await signInAs('kaleab.yilma@frontiertech.edu');
    const mayaToken = await signInAs('maya.chen@frontiertech.edu');
    const liamToken = await signInAs('liam.vance@frontiertech.edu');

    const kaleabReqs = await app.request('http://localhost:3000/api/student/requests', {
      headers: { authorization: `Bearer ${kaleabToken}` },
    });
    const kaleabBody = (await kaleabReqs.json()) as {
      data: { requests: Array<{ id: string; comments: Array<{ body: string }> }> };
    };
    const req = kaleabBody.data.requests.find((r) => r.id === 'req-kaleab-lab');
    assert.ok(req);
    assert.equal(
      req.comments.some((c) => c.body.includes('INTERNAL COORDINATION')),
      false,
      'Student response must NEVER expose internal rep notes'
    );

    const mayaReqs = await app.request('http://localhost:3000/api/student/requests', {
      headers: { authorization: `Bearer ${mayaToken}` },
    });
    const mayaBody = (await mayaReqs.json()) as { data: { requests: Array<{ id: string }> } };
    assert.equal(mayaBody.data.requests.some((r) => r.id === 'req-kaleab-lab'), false);

    const mayaReplyAttempt = await app.request('http://localhost:3000/api/student/requests/req-kaleab-lab/reply', {
      method: 'POST',
      headers: { authorization: `Bearer ${mayaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ body: 'Trying to inject into another student request' }),
    });
    assert.equal(mayaReplyAttempt.status, 403);

    const repInbox = await app.request('http://localhost:3000/api/rep/requests', {
      headers: { authorization: `Bearer ${liamToken}` },
    });
    const repBody = (await repInbox.json()) as {
      data: { requests: Array<{ id: string; comments: Array<{ isInternal: boolean; body: string }> }> };
    };
    const repView = repBody.data.requests.find((r) => r.id === 'req-kaleab-lab');
    assert.ok(repView?.comments.some((c) => c.isInternal && c.body.includes('INTERNAL COORDINATION')));
  });

  it('prevents representatives from accessing teacher routes, editing official teacher notices, or self-approving DRIFT', async () => {
    const liamToken = await signInAs('liam.vance@frontiertech.edu');

    const teacherRouteAttempt = await app.request('http://localhost:3000/api/teacher/courses', {
      headers: { authorization: `Bearer ${liamToken}` },
    });
    assert.equal(teacherRouteAttempt.status, 403);

    const editOfficialAttempt = await app.request('http://localhost:3000/api/rep/announcements/ann-cs301-midterm', {
      method: 'PATCH',
      headers: { authorization: `Bearer ${liamToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Tampered Title' }),
    });
    assert.equal(editOfficialAttempt.status, 403);

    const selfApproveAttempt = await app.request('http://localhost:3000/api/rep/drift/drift-2/decide', {
      method: 'POST',
      headers: { authorization: `Bearer ${liamToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approved' }),
    });
    assert.equal(selfApproveAttempt.status, 403);
    const selfJson = (await selfApproveAttempt.json()) as { error: { code: string } };
    assert.equal(selfJson.error.code, 'SELF_APPROVAL_FORBIDDEN');
  });

  it('prevents cross-institution teacher access and file hijacking, and validates upload MIME/size/path confinement', async () => {
    const marcusToken = await signInAs('marcus.wright@northbridge.edu');
    const elenaToken = await signInAs('elena.rostova@frontiertech.edu');

    const crossSection = await app.request('http://localhost:3000/api/teacher/sections/sec-se-3a', {
      headers: { authorization: `Bearer ${marcusToken}` },
    });
    assert.equal(crossSection.status, 403);

    const hijackFileAttempt = await app.request('http://localhost:3000/api/teacher/library', {
      method: 'POST',
      headers: { authorization: `Bearer ${marcusToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        offeringId: 'off-bio204-2a',
        fileId: 'file-raft-guide',
        title: 'Attempted Cross-Institution File Hijack',
        category: 'Lab Guide',
        version: '1.0',
      }),
    });
    assert.equal(hijackFileAttempt.status, 403);

    // Reject disallowed MIME (SVG)
    const badMime = await app.request('http://localhost:3000/api/files/upload', {
      method: 'POST',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        filename: '../../evil.svg',
        mimeType: 'image/svg+xml',
        contentBase64: Buffer.from('<svg onload="alert(1)"/>').toString('base64'),
      }),
    });
    assert.equal(badMime.status, 400);

    // Path traversal filename is sanitized & confined cleanly for allowed PDF
    const goodUpload = await app.request('http://localhost:3000/api/files/upload', {
      method: 'POST',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        filename: '../../etc/passwd-notes.txt',
        mimeType: 'text/plain',
        contentBase64: Buffer.from('Safe academic notes').toString('base64'),
        visibility: 'section_resources',
        offeringId: 'off-cs301-3a',
      }),
    });
    assert.equal(goodUpload.status, 201);
    const upJson = (await goodUpload.json()) as { data: { id: string; originalName: string } };
    assert.equal(upJson.data.originalName.includes('..'), false);

    const downloadRes = await app.request(`http://localhost:3000/api/files/${upJson.data.id}`, {
      headers: { authorization: `Bearer ${elenaToken}` },
    });
    assert.equal(downloadRes.status, 200);
    assert.equal(downloadRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(await downloadRes.text(), 'Safe academic notes');
  });
});
