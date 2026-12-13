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

let tempDir = '';
let sqlite: Database.Database;
let app: ReturnType<typeof createClassFlowApp>;

async function signInAs(email: string) {
  const password = process.env.PREVIEW_SEED_PASSWORD || 'ClassFlow2026!';
  const res = await app.request('http://localhost:3000/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  const token = res.headers.get('set-auth-token');
  assert.ok(token);
  return token;
}

describe('ClassFlow End-to-End Connected Workflows', () => {
  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'classflow-e2e-test-'));
    sqlite = new Database(path.join(tempDir, 'e2e.db'));
    runSqliteMigrations(sqlite);
    const db = createDbFromSqlite(sqlite);
    const uploadsDir = path.join(tempDir, 'uploads');
    await seedDatabaseIfEmpty(db, { uploadsDir });
    const storage = createLocalStorageAdapter(uploadsDir);

    app = createClassFlowApp({
      getRuntime() {
        return {
          db,
          storage,
          baseUrl: 'http://localhost:3000',
          authSecret: 'e2e-test-auth-secret-32-characters-long',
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

  it('executes the full Teacher 12-step Group Formation workflow with mandatory approval gate before publishing', async () => {
    const elenaToken = await signInAs('elena.rostova@frontiertech.edu');
    const kaleabToken = await signInAs('kaleab.yilma@frontiertech.edu');

    // 1. Create assignment
    const asgRes = await app.request('http://localhost:3000/api/teacher/assignments', {
      method: 'POST',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        offeringId: 'off-cs314-3a',
        title: 'Sprint 3: Responsive Navigation Critique',
        instructions: 'Evaluate 360px mobile navigation flow and document touch target timing.',
        requirements: 'Annotated screenshots + heuristic scorecard.',
        format: 'group',
        dueAt: '2026-12-28T23:59:00.000Z',
      }),
    });
    assert.equal(asgRes.status, 201);
    const asgId = ((await asgRes.json()) as { data: { id: string } }).data.id;

    // 2. Generate deterministic draft group proposal
    const genRes = await app.request('http://localhost:3000/api/teacher/groups/generate', {
      method: 'POST',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        offeringId: 'off-cs314-3a',
        assignmentId: asgId,
        groupSize: 3,
        criteria: 'balanced_workload',
      }),
    });
    assert.equal(genRes.status, 201);
    const genJson = (await genRes.json()) as { data: { status: string; groupsCreated: number } };
    assert.equal(genJson.data.status, 'draft_proposal');
    assert.ok(genJson.data.groupsCreated >= 2);

    // 3. Verify draft proposals cannot be published before explicit approval
    const prematurePublish = await app.request('http://localhost:3000/api/teacher/groups/publish', {
      method: 'POST',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ assignmentId: asgId }),
    });
    assert.equal(prematurePublish.status, 400);
    assert.equal(((await prematurePublish.json()) as { error: { code: string } }).error.code, 'APPROVAL_REQUIRED');

    // 4. Verify student cannot see draft groups yet
    const prePubGroups = await app.request('http://localhost:3000/api/student/groups', {
      headers: { authorization: `Bearer ${kaleabToken}` },
    });
    const prePubBody = (await prePubGroups.json()) as { data: { groups: Array<{ assignmentId: string }> } };
    assert.equal(prePubBody.data.groups.some((g) => g.assignmentId === asgId), false);

    // 5. Teacher inspects groups & manually adjusts a member
    const listGroups = await app.request('http://localhost:3000/api/teacher/groups', {
      headers: { authorization: `Bearer ${elenaToken}` },
    });
    const allGroups = ((await listGroups.json()) as {
      data: { groups: Array<{ id: string; assignmentId: string; members: Array<{ studentId: string }> }> };
    }).data.groups.filter((g) => g.assignmentId === asgId);
    assert.ok(allGroups.length >= 2);
    const mover = allGroups[0].members[0];
    const adjustRes = await app.request('http://localhost:3000/api/teacher/groups/adjust', {
      method: 'POST',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        studentId: mover.studentId,
        fromGroupId: allGroups[0].id,
        toGroupId: allGroups[1].id,
      }),
    });
    assert.equal(adjustRes.status, 200);

    // 6. Teacher approves and then publishes
    const approveRes = await app.request('http://localhost:3000/api/teacher/groups/approve', {
      method: 'POST',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ assignmentId: asgId }),
    });
    assert.equal(approveRes.status, 200);

    const publishRes = await app.request('http://localhost:3000/api/teacher/groups/publish', {
      method: 'POST',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ assignmentId: asgId }),
    });
    assert.equal(publishRes.status, 200);

    // 7. Student sees newly published group, updates responsibility status, and posts group update
    const postPubGroups = await app.request('http://localhost:3000/api/student/groups', {
      headers: { authorization: `Bearer ${kaleabToken}` },
    });
    const postPubBody = (await postPubGroups.json()) as {
      data: { groups: Array<{ id: string; assignmentId: string }> };
    };
    const myNewGroup = postPubBody.data.groups.find((g) => g.assignmentId === asgId);
    assert.ok(myNewGroup);

    const markDone = await app.request(`http://localhost:3000/api/student/groups/${myNewGroup.id}/my-status`, {
      method: 'PATCH',
      headers: { authorization: `Bearer ${kaleabToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'completed' }),
    });
    assert.equal(markDone.status, 200);

    const addUpd = await app.request(`http://localhost:3000/api/student/groups/${myNewGroup.id}/updates`, {
      method: 'POST',
      headers: { authorization: `Bearer ${kaleabToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ body: 'Uploaded mobile 360px audit captures to our workspace.' }),
    });
    assert.equal(addUpd.status, 201);
  });

  it('connects Student Ask Permission -> Rep Triage & Escalation -> Teacher Resolution', async () => {
    const kaleabToken = await signInAs('kaleab.yilma@frontiertech.edu');
    const sofiaToken = await signInAs('sofia.patel@frontiertech.edu');
    const elenaToken = await signInAs('elena.rostova@frontiertech.edu');

    // Student submits private request
    const createReq = await app.request('http://localhost:3000/api/student/requests', {
      method: 'POST',
      headers: { authorization: `Bearer ${kaleabToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        category: 'academic_concern',
        subject: 'Clarification on CS-301 exam calculator policy',
        description: 'Requesting confirmation on whether offline scientific calculators are permitted during the midterm.',
        offeringId: 'off-cs301-3a',
      }),
    });
    assert.equal(createReq.status, 201);
    const reqId = ((await createReq.json()) as { data: { id: string } }).data.id;

    // Rep adds internal note (must stay hidden) + escalates to instructor
    const internalNote = await app.request(`http://localhost:3000/api/rep/requests/${reqId}/comments`, {
      method: 'POST',
      headers: { authorization: `Bearer ${sofiaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ isInternal: true, body: 'INTERNAL_SECRET_NOTE: Escalate to Dr. Rostova for policy.' }),
    });
    assert.equal(internalNote.status, 201);

    const escalateRes = await app.request(`http://localhost:3000/api/rep/requests/${reqId}`, {
      method: 'PATCH',
      headers: { authorization: `Bearer ${sofiaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'escalated', assignedToId: 'usr-rep-sofia', note: 'Needs instructor ruling' }),
    });
    assert.equal(escalateRes.status, 200);

    // Teacher sees escalated concern in Feedback and resolves it
    const feedbackRes = await app.request('http://localhost:3000/api/teacher/feedback', {
      headers: { authorization: `Bearer ${elenaToken}` },
    });
    const feedbackBody = (await feedbackRes.json()) as {
      data: { escalatedRequests: Array<{ id: string }> };
    };
    assert.ok(feedbackBody.data.escalatedRequests.some((r) => r.id === reqId));

    const resolveRes = await app.request(`http://localhost:3000/api/teacher/feedback/escalated/${reqId}`, {
      method: 'PATCH',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        status: 'resolved',
        note: 'Non-programmable scientific calculators are permitted for CS-301 midterm.',
      }),
    });
    assert.equal(resolveRes.status, 200);

    // Student sees resolved status + official instructor comment, but NEVER the internal note
    const studentCheck = await app.request('http://localhost:3000/api/student/requests', {
      headers: { authorization: `Bearer ${kaleabToken}` },
    });
    const studentReqs = ((await studentCheck.json()) as {
      data: { requests: Array<{ id: string; status: string; comments: Array<{ body: string }> }> };
    }).data.requests;
    const resolved = studentReqs.find((r) => r.id === reqId);
    assert.equal(resolved?.status, 'resolved');
    assert.ok(resolved?.comments.some((c) => c.body.includes('Non-programmable scientific calculators')));
    assert.equal(resolved?.comments.some((c) => c.body.includes('INTERNAL_SECRET_NOTE')), false);
  });

  it('completes DRIFT co-rep approval, poll duplicate-vote protection, delegated task completion, learning module completion, and AI fallback', async () => {
    const sofiaToken = await signInAs('sofia.patel@frontiertech.edu');
    const kaleabToken = await signInAs('kaleab.yilma@frontiertech.edu');
    const elenaToken = await signInAs('elena.rostova@frontiertech.edu');

    // Co-Rep Sofia approves Liam's joint DRIFT proposal drift-2
    const driftApprove = await app.request('http://localhost:3000/api/rep/drift/drift-2/decide', {
      method: 'POST',
      headers: { authorization: `Bearer ${sofiaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', comment: 'Confirmed zero overlap with student requests.' }),
    });
    assert.equal(driftApprove.status, 200);

    // Student votes once -> 201; second vote -> 409 DUPLICATE_VOTE
    const firstVote = await app.request('http://localhost:3000/api/student/polls/poll-review-slot/vote', {
      method: 'POST',
      headers: { authorization: `Bearer ${kaleabToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ optionIndex: 0 }),
    });
    assert.equal(firstVote.status, 201);

    const dupVote = await app.request('http://localhost:3000/api/student/polls/poll-review-slot/vote', {
      method: 'POST',
      headers: { authorization: `Bearer ${kaleabToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ optionIndex: 1 }),
    });
    assert.equal(dupVote.status, 409);

    // Teacher delegates task -> Rep completes -> Contribution Ledger increments
    const delRes = await app.request('http://localhost:3000/api/teacher/delegated-tasks', {
      method: 'POST',
      headers: { authorization: `Bearer ${elenaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        offeringId: 'off-cs301-3a',
        assignedToId: 'usr-rep-sofia',
        title: 'Collect SE-3A lab demo slot preferences',
        description: 'Operational scheduling only.',
        priority: 'medium',
      }),
    });
    assert.equal(delRes.status, 201);
    const taskId = ((await delRes.json()) as { data: { id: string } }).data.id;

    const completeTask = await app.request(`http://localhost:3000/api/rep/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { authorization: `Bearer ${sofiaToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'done' }),
    });
    assert.equal(completeTask.status, 200);

    const contribRes = await app.request('http://localhost:3000/api/rep/contributions', {
      headers: { authorization: `Bearer ${sofiaToken}` },
    });
    const contribBody = (await contribRes.json()) as {
      data: { events: Array<{ entityId: string; eventType: string }> };
    };
    assert.ok(contribBody.data.events.some((e) => e.entityId === taskId && e.eventType === 'task_completed'));

    // Student Development module completion persistence
    const devList = await app.request('http://localhost:3000/api/student/development', {
      headers: { authorization: `Bearer ${kaleabToken}` },
    });
    const devListJson = (await devList.json()) as {
      data: { modules: Array<{ id: string; lessons: Array<{ id: string }>; completedLessons: string[] }> };
    };
    assert.equal(devListJson.data.modules.length, 11);
    const firstMod = devListJson.data.modules[0];
    for (const lesson of firstMod.lessons) {
      if (!firstMod.completedLessons.includes(lesson.id)) {
        await app.request(`http://localhost:3000/api/student/development/${firstMod.id}/progress`, {
          method: 'POST',
          headers: { authorization: `Bearer ${kaleabToken}`, 'content-type': 'application/json' },
          body: JSON.stringify({ toggleLessonId: lesson.id }),
        });
      }
    }
    const modDoneRes = await app.request(`http://localhost:3000/api/student/development/${firstMod.id}/progress`, {
      method: 'POST',
      headers: { authorization: `Bearer ${kaleabToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        activitySubmittedText: 'Applied the 48-hour integration rule to Raft Milestone 2.',
      }),
    });
    const modDoneBody = (await modDoneRes.json()) as { data: { completedAt: string | null } };
    assert.ok(modDoneBody.data.completedAt);

    // Role-aware AI Assistant deterministic fallback verification
    const aiRes = await app.request('http://localhost:3000/api/assistant/chat', {
      method: 'POST',
      headers: { authorization: `Bearer ${kaleabToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: 'summarize_responsibilities',
        prompt: 'Summarize my upcoming deadlines and group tasks.',
      }),
    });
    assert.equal(aiRes.status, 200);
    const aiBody = (await aiRes.json()) as { data: { text: string; source: string } };
    assert.equal(aiBody.data.source, 'deterministic_fallback');
    assert.ok(aiBody.data.text.includes('Kaleab Yilma'));
  });
});
