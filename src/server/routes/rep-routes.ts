import crypto from 'node:crypto';
import { Hono } from 'hono';
import { eq, desc, and, inArray, asc } from 'drizzle-orm';
import type { AppEnv } from '../types.ts';
import * as schema from '../../db/schema.ts';
import { ok, fail, requireUser, hasRole } from '../middleware/auth.ts';
import {
  createDriftActivitySchema,
  decideDriftSchema,
  updateRequestStatusSchema,
  addRequestCommentSchema,
  createAnnouncementSchema,
  updateAnnouncementSchema,
  createPollSchema,
  createTaskSchema,
  updateTaskSchema,
} from '../../shared/validation.ts';
import { analyzeSectionFlow } from '../services/flow-coordinator.ts';

export function registerRepRoutes(app: Hono<AppEnv>) {
  function requireRep(c: Parameters<typeof requireUser>[0]) {
    const user = requireUser(c);
    if (!user) return { error: fail(c, 'UNAUTHORIZED', 'Authentication required', 401), user: null };
    if (!hasRole(user, ['representative', 'admin'])) {
      return { error: fail(c, 'FORBIDDEN', 'Representative workspace authorization required', 403), user: null };
    }
    if (!user.sectionId) {
      return { error: fail(c, 'MISSING_SECTION', 'Representative account has no assigned section', 400), user: null };
    }
    return { error: null, user };
  }

  // 1. DRIFT Sync
  app.get('/api/rep/drift', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const sectionId = user.sectionId!;

    const [activities, reps] = await Promise.all([
      db
        .select({
          id: schema.driftActivities.id,
          kind: schema.driftActivities.kind,
          title: schema.driftActivities.title,
          summary: schema.driftActivities.summary,
          requiresJointReview: schema.driftActivities.requiresJointReview,
          status: schema.driftActivities.status,
          actorId: schema.driftActivities.actorId,
          approverId: schema.driftActivities.approverId,
          approvedAt: schema.driftActivities.approvedAt,
          emergencyReason: schema.driftActivities.emergencyReason,
          createdAt: schema.driftActivities.createdAt,
        })
        .from(schema.driftActivities)
        .where(eq(schema.driftActivities.sectionId, sectionId))
        .orderBy(desc(schema.driftActivities.createdAt)),
      db
        .select({ id: schema.user.id, name: schema.user.name, email: schema.user.email })
        .from(schema.user)
        .where(and(eq(schema.user.sectionId, sectionId), eq(schema.user.role, 'representative'))),
    ]);

    const repMap = new Map(reps.map((r) => [r.id, r.name]));
    const actIds = activities.map((a) => a.id);
    const comments =
      actIds.length > 0
        ? await db
            .select({
              id: schema.driftComments.id,
              activityId: schema.driftComments.activityId,
              authorId: schema.driftComments.authorId,
              authorName: schema.user.name,
              body: schema.driftComments.body,
              createdAt: schema.driftComments.createdAt,
            })
            .from(schema.driftComments)
            .innerJoin(schema.user, eq(schema.driftComments.authorId, schema.user.id))
            .where(inArray(schema.driftComments.activityId, actIds))
            .orderBy(asc(schema.driftComments.createdAt))
        : [];

    return ok(c, {
      coRepresentatives: reps,
      activities: activities.map((a) => ({
        ...a,
        actorName: repMap.get(a.actorId) ?? 'Representative',
        approverName: a.approverId ? repMap.get(a.approverId) ?? 'Co-Representative' : null,
        canCurrentUserDecide: a.requiresJointReview && a.status === 'pending_co_rep' && a.actorId !== user.id,
        comments: comments.filter((cm) => cm.activityId === a.id),
      })),
    });
  });

  app.post('/api/rep/drift', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const parsed = createDriftActivitySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid DRIFT record', 400);

    if (parsed.data.kind === 'emergency_action' && !parsed.data.emergencyReason) {
      return fail(c, 'VALIDATION_ERROR', 'Emergency actions require an explicit audit reason.', 400);
    }

    const db = c.get('db');
    const nowIso = new Date().toISOString();
    const id = `drift-${crypto.randomUUID()}`;
    const requiresJoint = parsed.data.kind === 'decision_proposal' ? true : parsed.data.requiresJointReview;
    const status = requiresJoint ? 'pending_co_rep' : parsed.data.kind === 'emergency_action' ? 'executed' : 'logged';

    await db.insert(schema.driftActivities).values({
      id,
      sectionId: user.sectionId!,
      actorId: user.id,
      kind: parsed.data.kind,
      title: parsed.data.title,
      summary: parsed.data.summary,
      requiresJointReview: requiresJoint,
      status,
      emergencyReason: parsed.data.emergencyReason || null,
      createdAt: nowIso,
    });

    // Notify co-rep when joint review is needed or emergency action was executed
    const reps = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(and(eq(schema.user.sectionId, user.sectionId!), eq(schema.user.role, 'representative')));

    const coReps = reps.filter((r) => r.id !== user.id);
    if (coReps.length > 0 && (requiresJoint || parsed.data.kind === 'emergency_action')) {
      await db.insert(schema.notifications).values(
        coReps.map((co) => ({
          id: `notif-${crypto.randomUUID()}`,
          userId: co.id,
          title: requiresJoint ? 'DRIFT Joint Review Needed' : 'DRIFT Emergency Action Logged',
          body: `${user.name}: ${parsed.data.title}`,
          linkTab: 'drift_sync',
          isRead: false,
          createdAt: nowIso,
        }))
      );
    }

    await db.insert(schema.contributionEvents).values({
      id: `ce-${crypto.randomUUID()}`,
      sectionId: user.sectionId!,
      userId: user.id,
      eventType: requiresJoint ? 'decision_proposed' : 'coordination_work',
      scope: requiresJoint ? 'shared' : 'individual',
      entityType: 'drift',
      entityId: id,
      title: parsed.data.title,
      weight: 1,
      occurredOn: nowIso.slice(0, 10),
      createdAt: nowIso,
    });

    return ok(c, { id, status }, 201);
  });

  app.post('/api/rep/drift/:id/decide', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const parsed = decideDriftSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', 'Invalid decision', 400);

    const db = c.get('db');
    const id = c.req.param('id');
    const activity = (await db.select().from(schema.driftActivities).where(eq(schema.driftActivities.id, id)))[0];

    if (!activity || activity.sectionId !== user.sectionId) {
      return fail(c, 'NOT_FOUND', 'DRIFT activity not found in your section', 404);
    }
    if (!activity.requiresJointReview || activity.status !== 'pending_co_rep') {
      return fail(c, 'INVALID_STATE', 'This record is not awaiting joint approval.', 400);
    }
    // Security invariant: Prevent self-approval on joint decisions
    if (activity.actorId === user.id) {
      return fail(c, 'SELF_APPROVAL_FORBIDDEN', 'Dual approval requires your co-representative to review this decision; you cannot approve your own proposal.', 403);
    }

    const nowIso = new Date().toISOString();
    await db
      .update(schema.driftActivities)
      .set({
        status: parsed.data.decision,
        approverId: user.id,
        approvedAt: nowIso,
      })
      .where(eq(schema.driftActivities.id, id));

    if (parsed.data.comment) {
      await db.insert(schema.driftComments).values({
        id: `drc-${crypto.randomUUID()}`,
        activityId: id,
        authorId: user.id,
        body: `[${parsed.data.decision.toUpperCase()}] ${parsed.data.comment}`,
        createdAt: nowIso,
      });
    }

    await db.insert(schema.contributionEvents).values({
      id: `ce-${crypto.randomUUID()}`,
      sectionId: user.sectionId!,
      userId: user.id,
      eventType: 'decision_approved',
      scope: 'shared',
      entityType: 'drift',
      entityId: id,
      title: `Joint review (${parsed.data.decision}): ${activity.title}`,
      weight: 2,
      occurredOn: nowIso.slice(0, 10),
      createdAt: nowIso,
    });

    return ok(c, { status: parsed.data.decision });
  });

  app.post('/api/rep/drift/:id/comments', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const text = typeof body?.body === 'string' ? body.body.trim() : '';
    if (text.length < 2 || text.length > 1500) return fail(c, 'VALIDATION_ERROR', 'Comment required', 400);

    const db = c.get('db');
    const id = c.req.param('id');
    const activity = (await db.select().from(schema.driftActivities).where(eq(schema.driftActivities.id, id)))[0];
    if (!activity || activity.sectionId !== user.sectionId) {
      return fail(c, 'NOT_FOUND', 'DRIFT activity not found', 404);
    }

    const nowIso = new Date().toISOString();
    const cid = `drc-${crypto.randomUUID()}`;
    await db.insert(schema.driftComments).values({
      id: cid,
      activityId: id,
      authorId: user.id,
      body: text,
      createdAt: nowIso,
    });

    return ok(c, { id: cid, body: text, authorName: user.name, createdAt: nowIso }, 201);
  });

  // 2. Student Requests Inbox (Includes internal coordination notes hidden from students)
  app.get('/api/rep/requests', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const sectionId = user.sectionId!;

    const [requests, sectionUsers] = await Promise.all([
      db
        .select()
        .from(schema.studentRequests)
        .where(eq(schema.studentRequests.sectionId, sectionId))
        .orderBy(desc(schema.studentRequests.updatedAt)),
      db
        .select({ id: schema.user.id, name: schema.user.name, role: schema.user.role })
        .from(schema.user)
        .where(eq(schema.user.sectionId, sectionId)),
    ]);

    const userMap = new Map(sectionUsers.map((u) => [u.id, u]));
    const reqIds = requests.map((r) => r.id);

    const [comments, history] =
      reqIds.length > 0
        ? await Promise.all([
            db
              .select()
              .from(schema.requestComments)
              .where(inArray(schema.requestComments.requestId, reqIds))
              .orderBy(asc(schema.requestComments.createdAt)),
            db
              .select()
              .from(schema.requestHistory)
              .where(inArray(schema.requestHistory.requestId, reqIds))
              .orderBy(asc(schema.requestHistory.createdAt)),
          ])
        : [[], []];

    return ok(c, {
      assignableReps: sectionUsers.filter((u) => u.role === 'representative'),
      requests: requests.map((r) => ({
        ...r,
        studentName: userMap.get(r.studentId)?.name ?? 'Student',
        assignedToName: r.assignedToId ? userMap.get(r.assignedToId)?.name ?? 'Coordinator' : null,
        comments: comments
          .filter((cm) => cm.requestId === r.id)
          .map((cm) => ({
            id: cm.id,
            isInternal: cm.isInternal,
            body: cm.body,
            createdAt: cm.createdAt,
            authorName: userMap.get(cm.authorId)?.name ?? 'User',
            authorRole: userMap.get(cm.authorId)?.role ?? 'student',
          })),
        history: history
          .filter((h) => h.requestId === r.id)
          .map((h) => ({
            id: h.id,
            action: h.action,
            fromStatus: h.fromStatus,
            toStatus: h.toStatus,
            note: h.note,
            createdAt: h.createdAt,
            actorName: userMap.get(h.actorId)?.name ?? 'System',
          })),
      })),
    });
  });

  app.patch('/api/rep/requests/:id', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const parsed = updateRequestStatusSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', 'Invalid request update', 400);

    const db = c.get('db');
    const reqId = c.req.param('id');
    const existing = (await db.select().from(schema.studentRequests).where(eq(schema.studentRequests.id, reqId)))[0];
    if (!existing || existing.sectionId !== user.sectionId) {
      return fail(c, 'NOT_FOUND', 'Request not found in your section', 404);
    }

    const nowIso = new Date().toISOString();
    await db
      .update(schema.studentRequests)
      .set({
        status: parsed.data.status,
        assignedToId: parsed.data.assignedToId !== undefined ? parsed.data.assignedToId : existing.assignedToId,
        updatedAt: nowIso,
      })
      .where(eq(schema.studentRequests.id, reqId));

    await db.insert(schema.requestHistory).values({
      id: `reqh-${crypto.randomUUID()}`,
      requestId: reqId,
      actorId: user.id,
      action: parsed.data.status === 'escalated' ? 'escalated' : 'status_changed',
      fromStatus: existing.status,
      toStatus: parsed.data.status,
      note: parsed.data.note || `Updated to ${parsed.data.status}`,
      createdAt: nowIso,
    });

    await db.insert(schema.notifications).values({
      id: `notif-${crypto.randomUUID()}`,
      userId: existing.studentId,
      title: 'Request status updated',
      body: `Your request "${existing.subject}" is now ${parsed.data.status.replace(/_/g, ' ')}.`,
      linkTab: 'ask_permission',
      isRead: false,
      createdAt: nowIso,
    });

    if (parsed.data.status === 'resolved' && existing.status !== 'resolved') {
      await db.insert(schema.contributionEvents).values({
        id: `ce-${crypto.randomUUID()}`,
        sectionId: user.sectionId!,
        userId: user.id,
        eventType: 'request_resolved',
        scope: 'individual',
        entityType: 'request',
        entityId: reqId,
        title: `Resolved student request: ${existing.subject}`,
        weight: 2,
        occurredOn: nowIso.slice(0, 10),
        createdAt: nowIso,
      });
    }

    return ok(c, { status: parsed.data.status });
  });

  app.post('/api/rep/requests/:id/comments', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const parsed = addRequestCommentSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid comment', 400);

    const db = c.get('db');
    const reqId = c.req.param('id');
    const existing = (await db.select().from(schema.studentRequests).where(eq(schema.studentRequests.id, reqId)))[0];
    if (!existing || existing.sectionId !== user.sectionId) {
      return fail(c, 'NOT_FOUND', 'Request not found in your section', 404);
    }

    const nowIso = new Date().toISOString();
    await db.insert(schema.requestComments).values({
      id: `reqc-${crypto.randomUUID()}`,
      requestId: reqId,
      authorId: user.id,
      isInternal: parsed.data.isInternal,
      body: parsed.data.body,
      createdAt: nowIso,
    });
    await db.update(schema.studentRequests).set({ updatedAt: nowIso }).where(eq(schema.studentRequests.id, reqId));

    if (!parsed.data.isInternal) {
      await db.insert(schema.notifications).values({
        id: `notif-${crypto.randomUUID()}`,
        userId: existing.studentId,
        title: 'New response on your request',
        body: `${user.name} replied on "${existing.subject}".`,
        linkTab: 'ask_permission',
        isRead: false,
        createdAt: nowIso,
      });
    }

    return ok(c, { added: true, isInternal: parsed.data.isInternal }, 201);
  });

  // 3. Representative Announcements
  app.get('/api/rep/announcements', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const rows = await db
      .select({
        id: schema.announcements.id,
        title: schema.announcements.title,
        body: schema.announcements.body,
        category: schema.announcements.category,
        status: schema.announcements.status,
        authorityType: schema.announcements.authorityType,
        authorId: schema.announcements.authorId,
        authorName: schema.user.name,
        offeringId: schema.announcements.offeringId,
        publishedAt: schema.announcements.publishedAt,
        updatedAt: schema.announcements.updatedAt,
      })
      .from(schema.announcements)
      .innerJoin(schema.user, eq(schema.announcements.authorId, schema.user.id))
      .where(eq(schema.announcements.sectionId, user.sectionId!))
      .orderBy(desc(schema.announcements.updatedAt));

    return ok(c, { announcements: rows });
  });

  app.post('/api/rep/announcements', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const parsed = createAnnouncementSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid announcement', 400);

    const db = c.get('db');
    if (parsed.data.offeringId) {
      const off = (
        await db.select().from(schema.courseOfferings).where(eq(schema.courseOfferings.id, parsed.data.offeringId))
      )[0];
      if (!off || off.sectionId !== user.sectionId) {
        return fail(c, 'FORBIDDEN', 'Selected course offering does not belong to your section.', 403);
      }
    }
    if (parsed.data.attachmentFileId) {
      const f = (
        await db.select().from(schema.storedFiles).where(eq(schema.storedFiles.id, parsed.data.attachmentFileId))
      )[0];
      if (!f || (f.uploadedById !== user.id && f.sectionId !== user.sectionId)) {
        return fail(c, 'FORBIDDEN', 'Attachment does not belong to your section.', 403);
      }
    }

    const nowIso = new Date().toISOString();
    const id = `ann-${crypto.randomUUID()}`;
    const publishedAt = parsed.data.status === 'published' ? nowIso : null;

    await db.insert(schema.announcements).values({
      id,
      institutionId: user.institutionId ?? 'inst-fit',
      sectionId: user.sectionId!,
      offeringId: parsed.data.offeringId || null,
      authorId: user.id,
      authorRole: 'representative',
      authorityType: 'authorized_representative',
      title: parsed.data.title,
      body: parsed.data.body,
      category: parsed.data.category,
      status: parsed.data.status,
      scheduledFor: parsed.data.scheduledFor || null,
      publishedAt,
      attachmentFileId: parsed.data.attachmentFileId || null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (parsed.data.status === 'published') {
      await db.insert(schema.contributionEvents).values({
        id: `ce-${crypto.randomUUID()}`,
        sectionId: user.sectionId!,
        userId: user.id,
        eventType: 'coordination_work',
        scope: 'individual',
        entityType: 'announcement',
        entityId: id,
        title: `Published section announcement: ${parsed.data.title}`,
        weight: 1,
        occurredOn: nowIso.slice(0, 10),
        createdAt: nowIso,
      });
    }

    return ok(c, { id, status: parsed.data.status }, 201);
  });

  app.patch('/api/rep/announcements/:id', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const parsed = updateAnnouncementSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', 'Invalid announcement update', 400);

    const db = c.get('db');
    const id = c.req.param('id');
    const existing = (await db.select().from(schema.announcements).where(eq(schema.announcements.id, id)))[0];
    if (!existing || existing.sectionId !== user.sectionId) {
      return fail(c, 'NOT_FOUND', 'Announcement not found', 404);
    }
    if (existing.authorityType === 'official_teacher') {
      return fail(c, 'FORBIDDEN', 'Representatives cannot modify official teacher announcements.', 403);
    }

    const nowIso = new Date().toISOString();
    await db
      .update(schema.announcements)
      .set({
        ...(parsed.data.title ? { title: parsed.data.title } : {}),
        ...(parsed.data.body ? { body: parsed.data.body } : {}),
        ...(parsed.data.category ? { category: parsed.data.category } : {}),
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.status === 'published' && !existing.publishedAt ? { publishedAt: nowIso } : {}),
        updatedAt: nowIso,
      })
      .where(eq(schema.announcements.id, id));

    return ok(c, { updated: true });
  });

  // 4. Polls & Tools
  app.get('/api/rep/polls', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const sectionPolls = await db
      .select({
        id: schema.polls.id,
        kind: schema.polls.kind,
        title: schema.polls.title,
        description: schema.polls.description,
        optionsJson: schema.polls.optionsJson,
        endsAt: schema.polls.endsAt,
        isAnonymous: schema.polls.isAnonymous,
        status: schema.polls.status,
        creatorName: schema.user.name,
        createdAt: schema.polls.createdAt,
      })
      .from(schema.polls)
      .innerJoin(schema.user, eq(schema.polls.createdById, schema.user.id))
      .where(eq(schema.polls.sectionId, user.sectionId!))
      .orderBy(desc(schema.polls.createdAt));

    const pollIds = sectionPolls.map((p) => p.id);
    const votes =
      pollIds.length > 0
        ? await db.select().from(schema.pollVotes).where(inArray(schema.pollVotes.pollId, pollIds))
        : [];

    return ok(c, {
      polls: sectionPolls.map((p) => {
        const options = JSON.parse(p.optionsJson) as string[];
        const pVotes = votes.filter((v) => v.pollId === p.id);
        const myVote = pVotes.find((v) => v.voterId === user.id);
        return {
          id: p.id,
          kind: p.kind,
          title: p.title,
          description: p.description,
          options: options.map((label, idx) => ({
            label,
            count: pVotes.filter((v) => v.optionIndex === idx).length,
          })),
          totalVotes: pVotes.length,
          myOptionIndex: myVote?.optionIndex ?? null,
          endsAt: p.endsAt,
          isAnonymous: p.isAnonymous,
          status: p.status,
          creatorName: p.creatorName,
        };
      }),
    });
  });

  app.post('/api/rep/polls', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const parsed = createPollSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid poll', 400);

    const db = c.get('db');
    const nowIso = new Date().toISOString();
    const id = `poll-${crypto.randomUUID()}`;
    await db.insert(schema.polls).values({
      id,
      sectionId: user.sectionId!,
      offeringId: parsed.data.offeringId || null,
      createdById: user.id,
      kind: parsed.data.kind,
      title: parsed.data.title,
      description: parsed.data.description,
      optionsJson: JSON.stringify(parsed.data.options),
      startsAt: parsed.data.startsAt || nowIso,
      endsAt: parsed.data.endsAt || null,
      isAnonymous: parsed.data.isAnonymous,
      status: 'open',
      createdAt: nowIso,
    });

    await db.insert(schema.contributionEvents).values({
      id: `ce-${crypto.randomUUID()}`,
      sectionId: user.sectionId!,
      userId: user.id,
      eventType: 'coordination_work',
      scope: 'shared',
      entityType: 'poll',
      entityId: id,
      title: `Created ${parsed.data.kind}: ${parsed.data.title}`,
      weight: 1,
      occurredOn: nowIso.slice(0, 10),
      createdAt: nowIso,
    });

    return ok(c, { id }, 201);
  });

  app.patch('/api/rep/polls/:id/close', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const id = c.req.param('id');
    const existing = (await db.select().from(schema.polls).where(eq(schema.polls.id, id)))[0];
    if (!existing || existing.sectionId !== user.sectionId) return fail(c, 'NOT_FOUND', 'Poll not found', 404);

    await db.update(schema.polls).set({ status: 'closed' }).where(eq(schema.polls.id, id));
    return ok(c, { status: 'closed' });
  });

  // 5. Shared Tasks
  app.get('/api/rep/tasks', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const sectionId = user.sectionId!;

    const [rows, members] = await Promise.all([
      db.select().from(schema.tasks).where(eq(schema.tasks.sectionId, sectionId)).orderBy(desc(schema.tasks.updatedAt)),
      db
        .select({ id: schema.user.id, name: schema.user.name, role: schema.user.role })
        .from(schema.user)
        .where(eq(schema.user.sectionId, sectionId)),
    ]);

    const userMap = new Map(members.map((m) => [m.id, m.name]));
    const taskIds = rows.map((t) => t.id);

    const [comments, history] =
      taskIds.length > 0
        ? await Promise.all([
            db.select().from(schema.taskComments).where(inArray(schema.taskComments.taskId, taskIds)).orderBy(asc(schema.taskComments.createdAt)),
            db.select().from(schema.taskHistory).where(inArray(schema.taskHistory.taskId, taskIds)).orderBy(desc(schema.taskHistory.createdAt)),
          ])
        : [[], []];

    const nowMs = Date.now();
    return ok(c, {
      members,
      tasks: rows.map((t) => ({
        ...t,
        assignedToName: t.assignedToId ? userMap.get(t.assignedToId) ?? 'Unassigned' : null,
        createdByName: userMap.get(t.createdById) ?? 'Coordinator',
        isOverdue: Boolean(t.dueAt && t.status !== 'done' && new Date(t.dueAt).getTime() < nowMs),
        comments: comments
          .filter((cm) => cm.taskId === t.id)
          .map((cm) => ({ ...cm, authorName: userMap.get(cm.authorId) ?? 'Member' })),
        history: history
          .filter((h) => h.taskId === t.id)
          .map((h) => ({ ...h, actorName: userMap.get(h.actorId) ?? 'Member' })),
      })),
    });
  });

  app.post('/api/rep/tasks', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const parsed = createTaskSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid task', 400);

    const db = c.get('db');
    const nowIso = new Date().toISOString();
    const id = `tsk-${crypto.randomUUID()}`;

    await db.insert(schema.tasks).values({
      id,
      sectionId: user.sectionId!,
      offeringId: parsed.data.offeringId || null,
      createdById: user.id,
      assignedToId: parsed.data.assignedToId || null,
      assignedGroupId: parsed.data.assignedGroupId || null,
      taskType: 'shared_rep',
      title: parsed.data.title,
      description: parsed.data.description,
      priority: parsed.data.priority,
      status: 'todo',
      dueAt: parsed.data.dueAt || null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await db.insert(schema.taskHistory).values({
      id: `th-${crypto.randomUUID()}`,
      taskId: id,
      actorId: user.id,
      action: `Created task "${parsed.data.title}"`,
      createdAt: nowIso,
    });

    return ok(c, { id }, 201);
  });

  app.patch('/api/rep/tasks/:id', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const parsed = updateTaskSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', 'Invalid task update', 400);

    const db = c.get('db');
    const id = c.req.param('id');
    const existing = (await db.select().from(schema.tasks).where(eq(schema.tasks.id, id)))[0];
    if (!existing || existing.sectionId !== user.sectionId) return fail(c, 'NOT_FOUND', 'Task not found', 404);

    const nowIso = new Date().toISOString();
    const nextStatus = parsed.data.status ?? existing.status;

    await db
      .update(schema.tasks)
      .set({
        ...(parsed.data.title ? { title: parsed.data.title } : {}),
        ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
        ...(parsed.data.priority ? { priority: parsed.data.priority } : {}),
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.assignedToId !== undefined ? { assignedToId: parsed.data.assignedToId } : {}),
        ...(parsed.data.dueAt !== undefined ? { dueAt: parsed.data.dueAt } : {}),
        ...(nextStatus === 'done' && !existing.completedAt ? { completedAt: nowIso } : {}),
        updatedAt: nowIso,
      })
      .where(eq(schema.tasks.id, id));

    await db.insert(schema.taskHistory).values({
      id: `th-${crypto.randomUUID()}`,
      taskId: id,
      actorId: user.id,
      action: parsed.data.status ? `Changed status to ${parsed.data.status}` : 'Updated task details',
      createdAt: nowIso,
    });

    if (nextStatus === 'done' && existing.status !== 'done') {
      await db.insert(schema.contributionEvents).values({
        id: `ce-${crypto.randomUUID()}`,
        sectionId: user.sectionId!,
        userId: existing.assignedToId || user.id,
        eventType: 'task_completed',
        scope: existing.taskType === 'delegated' ? 'shared' : 'individual',
        entityType: 'task',
        entityId: id,
        title: `Completed task: ${existing.title}`,
        weight: 2,
        occurredOn: nowIso.slice(0, 10),
        createdAt: nowIso,
      });
    }

    return ok(c, { updated: true, status: nextStatus });
  });

  app.post('/api/rep/tasks/:id/comments', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const text = typeof body?.body === 'string' ? body.body.trim() : '';
    if (text.length < 2) return fail(c, 'VALIDATION_ERROR', 'Comment too short', 400);

    const db = c.get('db');
    const id = c.req.param('id');
    const existing = (await db.select().from(schema.tasks).where(eq(schema.tasks.id, id)))[0];
    if (!existing || existing.sectionId !== user.sectionId) return fail(c, 'NOT_FOUND', 'Task not found', 404);

    const nowIso = new Date().toISOString();
    await db.insert(schema.taskComments).values({
      id: `tc-${crypto.randomUUID()}`,
      taskId: id,
      authorId: user.id,
      body: text,
      createdAt: nowIso,
    });

    return ok(c, { added: true }, 201);
  });

  // 6. Flow Coordinator (Operational view + apply recommendation)
  app.get('/api/rep/flow', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const analysis = await analyzeSectionFlow(db, user.sectionId!);
    return ok(c, analysis);
  });

  app.post('/api/rep/flow/apply', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const taskId = typeof body?.taskId === 'string' ? body.taskId : '';
    const assigneeId = typeof body?.assigneeId === 'string' ? body.assigneeId : '';
    if (!taskId || !assigneeId) return fail(c, 'VALIDATION_ERROR', 'taskId and assigneeId required', 400);

    const db = c.get('db');
    const task = (await db.select().from(schema.tasks).where(eq(schema.tasks.id, taskId)))[0];
    const targetUser = (await db.select().from(schema.user).where(eq(schema.user.id, assigneeId)))[0];
    if (!task || task.sectionId !== user.sectionId || !targetUser || targetUser.sectionId !== user.sectionId) {
      return fail(c, 'FORBIDDEN', 'Cross-section assignment is not allowed', 403);
    }

    const nowIso = new Date().toISOString();
    await db
      .update(schema.tasks)
      .set({ assignedToId: assigneeId, updatedAt: nowIso })
      .where(eq(schema.tasks.id, taskId));

    await db.insert(schema.taskHistory).values({
      id: `th-${crypto.randomUUID()}`,
      taskId,
      actorId: user.id,
      action: `Flow Coordinator assigned to ${targetUser.name}`,
      createdAt: nowIso,
    });

    return ok(c, { assigned: true });
  });

  // 7. Verified Contribution Activity
  app.get('/api/rep/contributions', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const sectionId = user.sectionId!;

    const [events, members] = await Promise.all([
      db
        .select()
        .from(schema.contributionEvents)
        .where(eq(schema.contributionEvents.sectionId, sectionId))
        .orderBy(desc(schema.contributionEvents.createdAt)),
      db
        .select({ id: schema.user.id, name: schema.user.name, role: schema.user.role })
        .from(schema.user)
        .where(eq(schema.user.sectionId, sectionId)),
    ]);

    const userMap = new Map(members.map((m) => [m.id, m]));
    const byDate = new Map<string, { date: string; individual: number; shared: number; total: number }>();

    for (const ev of events) {
      const curr = byDate.get(ev.occurredOn) ?? { date: ev.occurredOn, individual: 0, shared: 0, total: 0 };
      if (ev.scope === 'shared') curr.shared += ev.weight;
      else curr.individual += ev.weight;
      curr.total += ev.weight;
      byDate.set(ev.occurredOn, curr);
    }

    return ok(c, {
      heatmapDays: Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
      events: events.map((ev) => ({
        ...ev,
        userName: userMap.get(ev.userId)?.name ?? 'Member',
        userRole: userMap.get(ev.userId)?.role ?? 'student',
      })),
      totals: {
        individual: events.filter((e) => e.scope === 'individual').reduce((s, e) => s + e.weight, 0),
        shared: events.filter((e) => e.scope === 'shared').reduce((s, e) => s + e.weight, 0),
        myEvents: events.filter((e) => e.userId === user.id).length,
      },
    });
  });

  // 8. Leadership Development Modules
  app.get('/api/rep/leadership', async (c) => {
    const { error, user } = requireRep(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const [modules, progress] = await Promise.all([
      db
        .select()
        .from(schema.learningModules)
        .where(eq(schema.learningModules.track, 'leadership_development'))
        .orderBy(asc(schema.learningModules.sortOrder)),
      db.select().from(schema.learningProgress).where(eq(schema.learningProgress.userId, user.id)),
    ]);

    const progMap = new Map(progress.map((p) => [p.moduleId, p]));
    return ok(c, {
      modules: modules.map((m) => {
        const p = progMap.get(m.id);
        return {
          id: m.id,
          slug: m.slug,
          title: m.title,
          summary: m.summary,
          objectives: JSON.parse(m.objectivesJson) as string[],
          lessons: JSON.parse(m.lessonsJson) as Array<{
            id: string;
            title: string;
            durationMinutes: number;
            content: string;
            takeaway: string;
          }>,
          practicalActivity: m.practicalActivity,
          completedLessons: p ? (JSON.parse(p.completedLessonsJson) as string[]) : [],
          activitySubmittedText: p?.activitySubmittedText ?? '',
          completedAt: p?.completedAt ?? null,
        };
      }),
    });
  });
}
