import crypto from 'node:crypto';
import { Hono } from 'hono';
import { eq, desc, and, inArray, asc } from 'drizzle-orm';
import type { AppEnv } from '../types.ts';
import * as schema from '../../db/schema.ts';
import { ok, fail, requireUser } from '../middleware/auth.ts';
import {
  createStudentRequestSchema,
  addRequestCommentSchema,
  updateGroupMemberStatusSchema,
  votePollSchema,
  aiAssistantPromptSchema,
} from '../../shared/validation.ts';
import { generateRoleAwareAssistantReply } from '../services/ai.ts';
import { analyzeSectionFlow } from '../services/flow-coordinator.ts';

export function registerStudentRoutes(app: Hono<AppEnv>) {
  // 1. Overview
  app.get('/api/student/overview', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    const sectionId = user.sectionId ?? '';

    const [announcements, receipts, requests, memberships, offerings] = await Promise.all([
      sectionId
        ? db
            .select({
              id: schema.announcements.id,
              title: schema.announcements.title,
              category: schema.announcements.category,
              authorityType: schema.announcements.authorityType,
              publishedAt: schema.announcements.publishedAt,
              authorName: schema.user.name,
            })
            .from(schema.announcements)
            .innerJoin(schema.user, eq(schema.announcements.authorId, schema.user.id))
            .where(and(eq(schema.announcements.sectionId, sectionId), eq(schema.announcements.status, 'published')))
            .orderBy(desc(schema.announcements.publishedAt))
            .limit(5)
        : Promise.resolve([]),
      db.select().from(schema.announcementReceipts).where(eq(schema.announcementReceipts.userId, user.id)),
      db
        .select()
        .from(schema.studentRequests)
        .where(eq(schema.studentRequests.studentId, user.id))
        .orderBy(desc(schema.studentRequests.updatedAt))
        .limit(5),
      db
        .select({
          memberId: schema.groupMembers.id,
          groupId: schema.studyGroups.id,
          groupName: schema.studyGroups.name,
          groupStatus: schema.studyGroups.status,
          responsibility: schema.groupMembers.responsibility,
          memberStatus: schema.groupMembers.status,
          assignmentTitle: schema.assignments.title,
          dueAt: schema.assignments.dueAt,
        })
        .from(schema.groupMembers)
        .innerJoin(schema.studyGroups, eq(schema.groupMembers.groupId, schema.studyGroups.id))
        .innerJoin(schema.assignments, eq(schema.studyGroups.assignmentId, schema.assignments.id))
        .where(and(eq(schema.groupMembers.studentId, user.id), eq(schema.studyGroups.status, 'published'))),
      sectionId
        ? db.select().from(schema.courseOfferings).where(eq(schema.courseOfferings.sectionId, sectionId))
        : Promise.resolve([]),
    ]);

    const offeringIds = offerings.map((o) => o.id);
    const upcomingAssignments =
      offeringIds.length > 0
        ? await db
            .select({
              id: schema.assignments.id,
              title: schema.assignments.title,
              format: schema.assignments.format,
              dueAt: schema.assignments.dueAt,
              courseCode: schema.courses.code,
            })
            .from(schema.assignments)
            .innerJoin(schema.courseOfferings, eq(schema.assignments.offeringId, schema.courseOfferings.id))
            .innerJoin(schema.courses, eq(schema.courseOfferings.courseId, schema.courses.id))
            .where(inArray(schema.assignments.offeringId, offeringIds))
            .orderBy(asc(schema.assignments.dueAt))
        : [];

    const receiptMap = new Map(receipts.map((r) => [r.announcementId, r]));
    const enrichedAnnouncements = announcements.map((a) => ({
      ...a,
      isRead: Boolean(receiptMap.get(a.id)?.readAt),
      isAcknowledged: Boolean(receiptMap.get(a.id)?.acknowledgedAt),
    }));

    return ok(c, {
      announcements: enrichedAnnouncements,
      upcomingAssignments,
      pendingRequests: requests,
      groupResponsibilities: memberships,
      unreadAnnouncementCount: enrichedAnnouncements.filter((a) => !a.isRead).length,
    });
  });

  // 2. Announcements
  app.get('/api/student/announcements', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);
    if (!user.sectionId) return ok(c, { announcements: [] });

    const db = c.get('db');
    const [rows, receipts, files] = await Promise.all([
      db
        .select({
          id: schema.announcements.id,
          title: schema.announcements.title,
          body: schema.announcements.body,
          category: schema.announcements.category,
          authorityType: schema.announcements.authorityType,
          authorRole: schema.announcements.authorRole,
          authorName: schema.user.name,
          offeringId: schema.announcements.offeringId,
          attachmentFileId: schema.announcements.attachmentFileId,
          publishedAt: schema.announcements.publishedAt,
        })
        .from(schema.announcements)
        .innerJoin(schema.user, eq(schema.announcements.authorId, schema.user.id))
        .where(and(eq(schema.announcements.sectionId, user.sectionId), eq(schema.announcements.status, 'published')))
        .orderBy(desc(schema.announcements.publishedAt)),
      db.select().from(schema.announcementReceipts).where(eq(schema.announcementReceipts.userId, user.id)),
      db.select().from(schema.storedFiles).where(eq(schema.storedFiles.sectionId, user.sectionId)),
    ]);

    const receiptMap = new Map(receipts.map((r) => [r.announcementId, r]));
    const fileMap = new Map(files.map((f) => [f.id, f]));

    return ok(c, {
      announcements: rows.map((r) => {
        const rec = receiptMap.get(r.id);
        const att = r.attachmentFileId ? fileMap.get(r.attachmentFileId) : null;
        return {
          ...r,
          readAt: rec?.readAt ?? null,
          acknowledgedAt: rec?.acknowledgedAt ?? null,
          attachmentName: att?.originalName ?? null,
        };
      }),
    });
  });

  app.post('/api/student/announcements/:id/read', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    const announcementId = c.req.param('id');
    const ann = (await db.select().from(schema.announcements).where(eq(schema.announcements.id, announcementId)))[0];
    if (!ann || ann.sectionId !== user.sectionId) {
      return fail(c, 'NOT_FOUND', 'Announcement not found in your section', 404);
    }

    const nowIso = new Date().toISOString();
    const existing = (
      await db
        .select()
        .from(schema.announcementReceipts)
        .where(and(eq(schema.announcementReceipts.announcementId, announcementId), eq(schema.announcementReceipts.userId, user.id)))
    )[0];

    if (!existing) {
      await db.insert(schema.announcementReceipts).values({
        id: `rec-${crypto.randomUUID()}`,
        announcementId,
        userId: user.id,
        readAt: nowIso,
      });
    } else if (!existing.readAt) {
      await db
        .update(schema.announcementReceipts)
        .set({ readAt: nowIso })
        .where(eq(schema.announcementReceipts.id, existing.id));
    }

    return ok(c, { readAt: existing?.readAt ?? nowIso });
  });

  app.post('/api/student/announcements/:id/acknowledge', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    const announcementId = c.req.param('id');
    const ann = (await db.select().from(schema.announcements).where(eq(schema.announcements.id, announcementId)))[0];
    if (!ann || ann.sectionId !== user.sectionId) {
      return fail(c, 'NOT_FOUND', 'Announcement not found in your section', 404);
    }

    const nowIso = new Date().toISOString();
    const existing = (
      await db
        .select()
        .from(schema.announcementReceipts)
        .where(and(eq(schema.announcementReceipts.announcementId, announcementId), eq(schema.announcementReceipts.userId, user.id)))
    )[0];

    if (!existing) {
      await db.insert(schema.announcementReceipts).values({
        id: `rec-${crypto.randomUUID()}`,
        announcementId,
        userId: user.id,
        readAt: nowIso,
        acknowledgedAt: nowIso,
      });
    } else {
      await db
        .update(schema.announcementReceipts)
        .set({ readAt: existing.readAt ?? nowIso, acknowledgedAt: nowIso })
        .where(eq(schema.announcementReceipts.id, existing.id));
    }

    return ok(c, { acknowledgedAt: nowIso });
  });

  // 3. Private Student Requests (Ask Permission) — Strict Isolation
  app.get('/api/student/requests', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    const requests = await db
      .select()
      .from(schema.studentRequests)
      .where(eq(schema.studentRequests.studentId, user.id))
      .orderBy(desc(schema.studentRequests.updatedAt));

    if (requests.length === 0) return ok(c, { requests: [] });

    const reqIds = requests.map((r) => r.id);
    const [comments, history, users] = await Promise.all([
      db
        .select()
        .from(schema.requestComments)
        .where(and(inArray(schema.requestComments.requestId, reqIds), eq(schema.requestComments.isInternal, false)))
        .orderBy(asc(schema.requestComments.createdAt)),
      db
        .select()
        .from(schema.requestHistory)
        .where(inArray(schema.requestHistory.requestId, reqIds))
        .orderBy(asc(schema.requestHistory.createdAt)),
      db.select({ id: schema.user.id, name: schema.user.name, role: schema.user.role }).from(schema.user),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));

    return ok(c, {
      requests: requests.map((r) => ({
        ...r,
        handlerName: r.assignedToId ? userMap.get(r.assignedToId)?.name ?? 'Assigned Coordinator' : null,
        comments: comments
          .filter((cm) => cm.requestId === r.id)
          .map((cm) => ({
            id: cm.id,
            body: cm.body,
            createdAt: cm.createdAt,
            authorName: userMap.get(cm.authorId)?.name ?? 'Coordinator',
            authorRole: userMap.get(cm.authorId)?.role ?? 'representative',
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

  app.post('/api/student/requests', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);
    if (!user.sectionId) return fail(c, 'MISSING_SECTION', 'Your account is not assigned to a section.', 400);

    const parsed = createStudentRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid request input', 400);
    }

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
      if (!f || f.uploadedById !== user.id) {
        return fail(c, 'FORBIDDEN', 'Attached file is invalid or does not belong to you.', 403);
      }
    }

    const nowIso = new Date().toISOString();
    const requestId = `req-${crypto.randomUUID()}`;

    await db.insert(schema.studentRequests).values({
      id: requestId,
      sectionId: user.sectionId,
      offeringId: parsed.data.offeringId || null,
      studentId: user.id,
      category: parsed.data.category,
      subject: parsed.data.subject,
      description: parsed.data.description,
      attachmentFileId: parsed.data.attachmentFileId || null,
      status: 'submitted',
      priority: 'normal',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await db.insert(schema.requestHistory).values({
      id: `reqh-${crypto.randomUUID()}`,
      requestId,
      actorId: user.id,
      action: 'submitted',
      fromStatus: null,
      toStatus: 'submitted',
      note: 'Submitted via Ask Permission',
      createdAt: nowIso,
    });

    // Notify section representatives
    const reps = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(and(eq(schema.user.sectionId, user.sectionId), eq(schema.user.role, 'representative')));

    if (reps.length > 0) {
      await db.insert(schema.notifications).values(
        reps.map((rep) => ({
          id: `notif-${crypto.randomUUID()}`,
          userId: rep.id,
          title: 'New private student request',
          body: `${user.name} submitted "${parsed.data.subject}".`,
          linkTab: 'student_requests',
          isRead: false,
          createdAt: nowIso,
        }))
      );
    }

    return ok(c, { id: requestId, status: 'submitted' }, 201);
  });

  app.post('/api/student/requests/:id/reply', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const parsed = addRequestCommentSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid reply', 400);

    const db = c.get('db');
    const reqId = c.req.param('id');
    const target = (await db.select().from(schema.studentRequests).where(eq(schema.studentRequests.id, reqId)))[0];
    if (!target || target.studentId !== user.id) {
      return fail(c, 'FORBIDDEN', 'You can only reply to your own requests.', 403);
    }

    const nowIso = new Date().toISOString();
    await db.insert(schema.requestComments).values({
      id: `reqc-${crypto.randomUUID()}`,
      requestId: reqId,
      authorId: user.id,
      isInternal: false, // Students can never create internal notes
      body: parsed.data.body,
      createdAt: nowIso,
    });
    await db.update(schema.studentRequests).set({ updatedAt: nowIso }).where(eq(schema.studentRequests.id, reqId));

    return ok(c, { added: true }, 201);
  });

  // 4. Student Development Modules
  app.get('/api/student/development', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    const [modules, progress] = await Promise.all([
      db
        .select()
        .from(schema.learningModules)
        .where(eq(schema.learningModules.track, 'student_development'))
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

  app.post('/api/student/development/:moduleId/progress', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const moduleId = c.req.param('moduleId');
    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const db = c.get('db');

    const mod = (await db.select().from(schema.learningModules).where(eq(schema.learningModules.id, moduleId)))[0];
    if (!mod) return fail(c, 'NOT_FOUND', 'Module not found', 404);

    const lessons = JSON.parse(mod.lessonsJson) as Array<{ id: string }>;
    const existing = (
      await db
        .select()
        .from(schema.learningProgress)
        .where(and(eq(schema.learningProgress.userId, user.id), eq(schema.learningProgress.moduleId, moduleId)))
    )[0];

    let completedLessons: string[] = existing ? JSON.parse(existing.completedLessonsJson) : [];
    if (typeof body?.toggleLessonId === 'string') {
      const lid = body.toggleLessonId;
      if (completedLessons.includes(lid)) {
        completedLessons = completedLessons.filter((x) => x !== lid);
      } else {
        completedLessons = [...completedLessons, lid];
      }
    }

    const activityText =
      typeof body?.activitySubmittedText === 'string'
        ? body.activitySubmittedText.trim().slice(0, 2000)
        : existing?.activitySubmittedText ?? null;

    const allLessonsDone = lessons.every((l) => completedLessons.includes(l.id));
    const isCompleted = allLessonsDone && Boolean(activityText && activityText.length >= 10);
    const nowIso = new Date().toISOString();

    if (!existing) {
      await db.insert(schema.learningProgress).values({
        id: `lp-${crypto.randomUUID()}`,
        userId: user.id,
        moduleId,
        completedLessonsJson: JSON.stringify(completedLessons),
        activitySubmittedText: activityText,
        completedAt: isCompleted ? nowIso : null,
        updatedAt: nowIso,
      });
    } else {
      await db
        .update(schema.learningProgress)
        .set({
          completedLessonsJson: JSON.stringify(completedLessons),
          activitySubmittedText: activityText,
          completedAt: isCompleted ? existing.completedAt ?? nowIso : null,
          updatedAt: nowIso,
        })
        .where(eq(schema.learningProgress.id, existing.id));
    }

    return ok(c, {
      completedLessons,
      activitySubmittedText: activityText,
      completedAt: isCompleted ? nowIso : null,
    });
  });

  // 5. My Groups (Strictly only groups the student belongs to + published status)
  app.get('/api/student/groups', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    const myMemberships = await db
      .select()
      .from(schema.groupMembers)
      .where(eq(schema.groupMembers.studentId, user.id));

    if (myMemberships.length === 0) return ok(c, { groups: [] });

    const myGroupIds = myMemberships.map((m) => m.groupId);
    const groups = await db
      .select({
        id: schema.studyGroups.id,
        name: schema.studyGroups.name,
        status: schema.studyGroups.status,
        rationale: schema.studyGroups.rationale,
        coordinatorId: schema.studyGroups.coordinatorId,
        assignmentId: schema.assignments.id,
        assignmentTitle: schema.assignments.title,
        assignmentInstructions: schema.assignments.instructions,
        dueAt: schema.assignments.dueAt,
        courseCode: schema.courses.code,
        courseTitle: schema.courses.title,
      })
      .from(schema.studyGroups)
      .innerJoin(schema.assignments, eq(schema.studyGroups.assignmentId, schema.assignments.id))
      .innerJoin(schema.courseOfferings, eq(schema.studyGroups.offeringId, schema.courseOfferings.id))
      .innerJoin(schema.courses, eq(schema.courseOfferings.courseId, schema.courses.id))
      .where(and(inArray(schema.studyGroups.id, myGroupIds), eq(schema.studyGroups.status, 'published')));

    if (groups.length === 0) return ok(c, { groups: [] });

    const pubIds = groups.map((g) => g.id);
    const [allMembers, allUpdates] = await Promise.all([
      db
        .select({
          id: schema.groupMembers.id,
          groupId: schema.groupMembers.groupId,
          studentId: schema.groupMembers.studentId,
          studentName: schema.user.name,
          responsibility: schema.groupMembers.responsibility,
          status: schema.groupMembers.status,
          updatedAt: schema.groupMembers.updatedAt,
        })
        .from(schema.groupMembers)
        .innerJoin(schema.user, eq(schema.groupMembers.studentId, schema.user.id))
        .where(inArray(schema.groupMembers.groupId, pubIds)),
      db
        .select({
          id: schema.groupUpdates.id,
          groupId: schema.groupUpdates.groupId,
          authorId: schema.groupUpdates.authorId,
          authorName: schema.user.name,
          body: schema.groupUpdates.body,
          createdAt: schema.groupUpdates.createdAt,
        })
        .from(schema.groupUpdates)
        .innerJoin(schema.user, eq(schema.groupUpdates.authorId, schema.user.id))
        .where(inArray(schema.groupUpdates.groupId, pubIds))
        .orderBy(desc(schema.groupUpdates.createdAt)),
    ]);

    return ok(c, {
      groups: groups.map((g) => {
        const members = allMembers.filter((m) => m.groupId === g.id);
        const coordinator = members.find((m) => m.studentId === g.coordinatorId);
        return {
          ...g,
          coordinatorName: coordinator?.studentName ?? 'Assigned Coordinator',
          members,
          updates: allUpdates.filter((u) => u.groupId === g.id),
        };
      }),
    });
  });

  app.patch('/api/student/groups/:groupId/my-status', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const parsed = updateGroupMemberStatusSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', 'Invalid status', 400);

    const db = c.get('db');
    const groupId = c.req.param('groupId');

    const membership = (
      await db
        .select()
        .from(schema.groupMembers)
        .where(and(eq(schema.groupMembers.groupId, groupId), eq(schema.groupMembers.studentId, user.id)))
    )[0];
    if (!membership) return fail(c, 'FORBIDDEN', 'You are not a member of this group.', 403);

    const nowIso = new Date().toISOString();
    await db
      .update(schema.groupMembers)
      .set({ status: parsed.data.status, updatedAt: nowIso })
      .where(eq(schema.groupMembers.id, membership.id));

    if (parsed.data.status === 'completed' && membership.status !== 'completed' && user.sectionId) {
      await db.insert(schema.contributionEvents).values({
        id: `ce-${crypto.randomUUID()}`,
        sectionId: user.sectionId,
        userId: user.id,
        eventType: 'group_milestone',
        scope: 'shared',
        entityType: 'group',
        entityId: groupId,
        title: `Completed group responsibility: ${membership.responsibility}`,
        weight: 2,
        occurredOn: nowIso.slice(0, 10),
        createdAt: nowIso,
      });
    }

    return ok(c, { status: parsed.data.status });
  });

  app.post('/api/student/groups/:groupId/updates', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const text = typeof body?.body === 'string' ? body.body.trim() : '';
    if (text.length < 3 || text.length > 1500) {
      return fail(c, 'VALIDATION_ERROR', 'Update must be between 3 and 1500 characters.', 400);
    }

    const db = c.get('db');
    const groupId = c.req.param('groupId');
    const membership = (
      await db
        .select()
        .from(schema.groupMembers)
        .where(and(eq(schema.groupMembers.groupId, groupId), eq(schema.groupMembers.studentId, user.id)))
    )[0];
    if (!membership) return fail(c, 'FORBIDDEN', 'You are not a member of this group.', 403);

    const nowIso = new Date().toISOString();
    const id = `gupd-${crypto.randomUUID()}`;
    await db.insert(schema.groupUpdates).values({
      id,
      groupId,
      authorId: user.id,
      body: text,
      createdAt: nowIso,
    });

    return ok(c, { id, body: text, authorName: user.name, createdAt: nowIso }, 201);
  });

  // Student-accessible Approved Library Resources & Polls
  app.get('/api/student/library', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);
    if (!user.sectionId) return ok(c, { resources: [] });

    const db = c.get('db');
    const rows = await db
      .select({
        id: schema.libraryResources.id,
        title: schema.libraryResources.title,
        description: schema.libraryResources.description,
        category: schema.libraryResources.category,
        version: schema.libraryResources.version,
        fileId: schema.libraryResources.fileId,
        fileName: schema.storedFiles.originalName,
        sizeBytes: schema.storedFiles.sizeBytes,
        courseCode: schema.courses.code,
        courseTitle: schema.courses.title,
        updatedAt: schema.libraryResources.updatedAt,
      })
      .from(schema.libraryResources)
      .innerJoin(schema.storedFiles, eq(schema.libraryResources.fileId, schema.storedFiles.id))
      .innerJoin(schema.courseOfferings, eq(schema.libraryResources.offeringId, schema.courseOfferings.id))
      .innerJoin(schema.courses, eq(schema.courseOfferings.courseId, schema.courses.id))
      .where(
        and(
          eq(schema.libraryResources.sectionId, user.sectionId),
          eq(schema.libraryResources.approvalStatus, 'approved')
        )
      )
      .orderBy(desc(schema.libraryResources.updatedAt));

    return ok(c, { resources: rows });
  });

  app.get('/api/student/polls', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);
    if (!user.sectionId) return ok(c, { polls: [] });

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
      .where(eq(schema.polls.sectionId, user.sectionId))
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

  app.post('/api/student/polls/:id/vote', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const parsed = votePollSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', 'Invalid vote payload', 400);

    const db = c.get('db');
    const pollId = c.req.param('id');
    const poll = (await db.select().from(schema.polls).where(eq(schema.polls.id, pollId)))[0];
    if (!poll || poll.sectionId !== user.sectionId) {
      return fail(c, 'NOT_FOUND', 'Poll not found in your section', 404);
    }
    if (poll.status !== 'open') {
      return fail(c, 'POLL_CLOSED', 'This poll is closed', 400);
    }

    const options = JSON.parse(poll.optionsJson) as string[];
    if (parsed.data.optionIndex < 0 || parsed.data.optionIndex >= options.length) {
      return fail(c, 'INVALID_OPTION', 'Selected option does not exist', 400);
    }

    const existingVote = (
      await db
        .select()
        .from(schema.pollVotes)
        .where(and(eq(schema.pollVotes.pollId, pollId), eq(schema.pollVotes.voterId, user.id)))
    )[0];
    if (existingVote) {
      return fail(c, 'DUPLICATE_VOTE', 'You have already voted on this poll.', 409);
    }

    await db.insert(schema.pollVotes).values({
      id: `pv-${crypto.randomUUID()}`,
      pollId,
      voterId: user.id,
      optionIndex: parsed.data.optionIndex,
      responseText: parsed.data.responseText || null,
      createdAt: new Date().toISOString(),
    });

    return ok(c, { voted: true, optionIndex: parsed.data.optionIndex }, 201);
  });

  // 6. Role-Aware Server-Side AI Assistant
  app.post('/api/assistant/chat', async (c) => {
    const user = requireUser(c);
    if (!user) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const parsed = aiAssistantPromptSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid prompt', 400);
    }

    const db = c.get('db');
    const sectionId = user.sectionId ?? '';

    const [anns, memberships, flow] = await Promise.all([
      sectionId
        ? db
            .select({ title: schema.announcements.title, category: schema.announcements.category, body: schema.announcements.body })
            .from(schema.announcements)
            .where(and(eq(schema.announcements.sectionId, sectionId), eq(schema.announcements.status, 'published')))
            .orderBy(desc(schema.announcements.publishedAt))
            .limit(4)
        : Promise.resolve([]),
      db
        .select({
          groupName: schema.studyGroups.name,
          responsibility: schema.groupMembers.responsibility,
          status: schema.groupMembers.status,
          dueAt: schema.assignments.dueAt,
        })
        .from(schema.groupMembers)
        .innerJoin(schema.studyGroups, eq(schema.groupMembers.groupId, schema.studyGroups.id))
        .innerJoin(schema.assignments, eq(schema.studyGroups.assignmentId, schema.assignments.id))
        .where(and(eq(schema.groupMembers.studentId, user.id), eq(schema.studyGroups.status, 'published'))),
      sectionId && (user.role === 'representative' || user.role === 'teacher')
        ? analyzeSectionFlow(db, sectionId)
        : Promise.resolve(null),
    ]);

    const reply = await generateRoleAwareAssistantReply({
      apiKey: c.get('geminiApiKey') || process.env.GEMINI_API_KEY,
      mode: parsed.data.mode,
      prompt: parsed.data.prompt,
      context: {
        userName: user.name,
        role: user.role,
        sectionName: user.sectionName || 'Your Section',
        announcementsSummary: anns.map((a) => `[${a.category}] ${a.title}: ${a.body.slice(0, 180)}`).join('\n'),
        responsibilitiesSummary: memberships
          .map((m) => `${m.groupName}: ${m.responsibility} (${m.status}, due ${m.dueAt.slice(0, 10)})`)
          .join('\n'),
        groupsSummary: memberships
          .map((m) => `${m.groupName} — your part: ${m.responsibility} (${m.status})`)
          .join('\n'),
        flowSummary: flow
          ? `Overloaded members: ${flow.overloadedCount}, Unassigned tasks: ${flow.unassignedTasks.length}. Top recommendation: ${flow.recommendations[0]?.rationale ?? 'Balanced'}`
          : undefined,
      },
    });

    return ok(c, reply);
  });
}
