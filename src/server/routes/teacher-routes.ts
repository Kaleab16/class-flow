import crypto from 'node:crypto';
import { Hono } from 'hono';
import { eq, desc, and, inArray, asc } from 'drizzle-orm';
import type { AppEnv } from '../types.ts';
import * as schema from '../../db/schema.ts';
import {
  ok,
  fail,
  requireUser,
  hasRole,
  getTeacherCourseOfferingIds,
  canTeacherAccessOffering,
  canTeacherAccessSection,
} from '../middleware/auth.ts';
import {
  createAnnouncementSchema,
  updateAnnouncementSchema,
  createLibraryResourceSchema,
  createAssignmentSchema,
  generateGroupsSchema,
  adjustGroupMemberSchema,
  createTaskSchema,
} from '../../shared/validation.ts';
import { analyzeSectionFlow, generateDeterministicGroupProposal } from '../services/flow-coordinator.ts';

export function registerTeacherRoutes(app: Hono<AppEnv>) {
  function requireTeacher(c: Parameters<typeof requireUser>[0]) {
    const user = requireUser(c);
    if (!user) return { error: fail(c, 'UNAUTHORIZED', 'Authentication required', 401), user: null };
    if (!hasRole(user, ['teacher', 'admin'])) {
      return { error: fail(c, 'FORBIDDEN', 'Teacher workspace authorization required', 403), user: null };
    }
    return { error: null, user };
  }

  // 1. My Courses & Offerings (Multi-course, Multi-section)
  app.get('/api/teacher/courses', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const offerings = await db
      .select({
        offeringId: schema.courseOfferings.id,
        courseId: schema.courses.id,
        courseCode: schema.courses.code,
        courseTitle: schema.courses.title,
        courseDescription: schema.courses.description,
        credits: schema.courses.credits,
        sectionId: schema.sections.id,
        sectionName: schema.sections.name,
        sectionCode: schema.sections.code,
        term: schema.courseOfferings.term,
        academicYearLabel: schema.courseOfferings.academicYearLabel,
        scheduleInfo: schema.courseOfferings.scheduleInfo,
        status: schema.courseOfferings.status,
      })
      .from(schema.courseOfferings)
      .innerJoin(schema.courses, eq(schema.courseOfferings.courseId, schema.courses.id))
      .innerJoin(schema.sections, eq(schema.courseOfferings.sectionId, schema.sections.id))
      .where(eq(schema.courseOfferings.teacherId, user.id));

    const offeringIds = offerings.map((o) => o.offeringId);
    const [enrollments, assignments, anns] =
      offeringIds.length > 0
        ? await Promise.all([
            db.select().from(schema.enrollments).where(inArray(schema.enrollments.offeringId, offeringIds)),
            db.select().from(schema.assignments).where(inArray(schema.assignments.offeringId, offeringIds)),
            db
              .select()
              .from(schema.announcements)
              .where(inArray(schema.announcements.offeringId, offeringIds))
              .orderBy(desc(schema.announcements.createdAt)),
          ])
        : [[], [], []];

    return ok(c, {
      offerings: offerings.map((o) => ({
        ...o,
        enrolledCount: enrollments.filter((e) => e.offeringId === o.offeringId).length,
        assignmentCount: assignments.filter((a) => a.offeringId === o.offeringId).length,
        recentAnnouncementsCount: anns.filter((a) => a.offeringId === o.offeringId && a.status === 'published').length,
      })),
    });
  });

  // 2. Sections (Roster, Reps, Course Relationships — Teacher boundary enforced)
  app.get('/api/teacher/sections/:sectionId', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const sectionId = c.req.param('sectionId');
    if (user.role !== 'admin' && !(await canTeacherAccessSection(c, user.id, sectionId))) {
      return fail(c, 'FORBIDDEN', 'You do not teach any offering in this section.', 403);
    }

    const db = c.get('db');
    const [sectionRows, members, offerings] = await Promise.all([
      db
        .select({
          id: schema.sections.id,
          name: schema.sections.name,
          code: schema.sections.code,
          capacity: schema.sections.capacity,
          yearLabel: schema.academicYears.label,
          termLabel: schema.academicYears.termLabel,
          programName: schema.programs.name,
        })
        .from(schema.sections)
        .innerJoin(schema.academicYears, eq(schema.sections.academicYearId, schema.academicYears.id))
        .innerJoin(schema.programs, eq(schema.academicYears.programId, schema.programs.id))
        .where(eq(schema.sections.id, sectionId)),
      db
        .select({
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
          role: schema.user.role,
          studentCode: schema.user.studentCode,
          availabilityHours: schema.user.availabilityHours,
        })
        .from(schema.user)
        .where(eq(schema.user.sectionId, sectionId)),
      db
        .select({
          offeringId: schema.courseOfferings.id,
          courseCode: schema.courses.code,
          courseTitle: schema.courses.title,
          scheduleInfo: schema.courseOfferings.scheduleInfo,
        })
        .from(schema.courseOfferings)
        .innerJoin(schema.courses, eq(schema.courseOfferings.courseId, schema.courses.id))
        .where(and(eq(schema.courseOfferings.sectionId, sectionId), eq(schema.courseOfferings.teacherId, user.id))),
    ]);

    const section = sectionRows[0];
    if (!section) return fail(c, 'NOT_FOUND', 'Section not found', 404);

    return ok(c, {
      section,
      offerings,
      representatives: members.filter((m) => m.role === 'representative'),
      students: members.filter((m) => m.role === 'student' || m.role === 'representative'),
    });
  });

  // 3. Official Teacher Announcements
  app.get('/api/teacher/announcements', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const offeringIds = await getTeacherCourseOfferingIds(c, user.id);
    if (offeringIds.length === 0) return ok(c, { announcements: [] });

    const offerings = await db
      .select({ sectionId: schema.courseOfferings.sectionId })
      .from(schema.courseOfferings)
      .where(eq(schema.courseOfferings.teacherId, user.id));
    const sectionIds = Array.from(new Set(offerings.map((o) => o.sectionId)));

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
        sectionId: schema.announcements.sectionId,
        offeringId: schema.announcements.offeringId,
        scheduledFor: schema.announcements.scheduledFor,
        publishedAt: schema.announcements.publishedAt,
        updatedAt: schema.announcements.updatedAt,
      })
      .from(schema.announcements)
      .innerJoin(schema.user, eq(schema.announcements.authorId, schema.user.id))
      .where(inArray(schema.announcements.sectionId, sectionIds))
      .orderBy(desc(schema.announcements.updatedAt));

    return ok(c, { announcements: rows });
  });

  app.post('/api/teacher/announcements', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const parsed = createAnnouncementSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid announcement', 400);

    const db = c.get('db');
    let sectionId = parsed.data.sectionId || '';

    if (parsed.data.offeringId) {
      if (!(await canTeacherAccessOffering(c, user.id, parsed.data.offeringId))) {
        return fail(c, 'FORBIDDEN', 'You are not assigned to this course offering.', 403);
      }
      const off = (await db.select().from(schema.courseOfferings).where(eq(schema.courseOfferings.id, parsed.data.offeringId)))[0];
      if (off) sectionId = off.sectionId;
    } else if (sectionId) {
      if (!(await canTeacherAccessSection(c, user.id, sectionId))) {
        return fail(c, 'FORBIDDEN', 'You do not teach in this section.', 403);
      }
    } else {
      return fail(c, 'VALIDATION_ERROR', 'Select a course offering or section audience.', 400);
    }

    if (parsed.data.attachmentFileId) {
      const f = (
        await db.select().from(schema.storedFiles).where(eq(schema.storedFiles.id, parsed.data.attachmentFileId))
      )[0];
      if (!f || (f.uploadedById !== user.id && user.role !== 'admin')) {
        return fail(c, 'FORBIDDEN', 'Attachment does not belong to your account.', 403);
      }
    }

    const nowIso = new Date().toISOString();
    const id = `ann-${crypto.randomUUID()}`;
    await db.insert(schema.announcements).values({
      id,
      institutionId: user.institutionId ?? 'inst-fit',
      sectionId,
      offeringId: parsed.data.offeringId || null,
      authorId: user.id,
      authorRole: 'teacher',
      authorityType: 'official_teacher',
      title: parsed.data.title,
      body: parsed.data.body,
      category: parsed.data.category,
      status: parsed.data.status,
      scheduledFor: parsed.data.scheduledFor || null,
      publishedAt: parsed.data.status === 'published' ? nowIso : null,
      attachmentFileId: parsed.data.attachmentFileId || null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    return ok(c, { id, status: parsed.data.status }, 201);
  });

  app.patch('/api/teacher/announcements/:id', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const parsed = updateAnnouncementSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', 'Invalid update', 400);

    const db = c.get('db');
    const id = c.req.param('id');
    const existing = (await db.select().from(schema.announcements).where(eq(schema.announcements.id, id)))[0];
    if (!existing || (existing.authorId !== user.id && user.role !== 'admin')) {
      return fail(c, 'FORBIDDEN', 'You can only edit your own announcements.', 403);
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

  // 4. Academic Library
  app.get('/api/teacher/library', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const offeringIds = await getTeacherCourseOfferingIds(c, user.id);
    if (offeringIds.length === 0) return ok(c, { resources: [] });

    const rows = await db
      .select({
        id: schema.libraryResources.id,
        offeringId: schema.libraryResources.offeringId,
        sectionId: schema.libraryResources.sectionId,
        title: schema.libraryResources.title,
        description: schema.libraryResources.description,
        category: schema.libraryResources.category,
        version: schema.libraryResources.version,
        approvalStatus: schema.libraryResources.approvalStatus,
        fileId: schema.libraryResources.fileId,
        fileName: schema.storedFiles.originalName,
        sizeBytes: schema.storedFiles.sizeBytes,
        courseCode: schema.courses.code,
        sectionCode: schema.sections.code,
        updatedAt: schema.libraryResources.updatedAt,
      })
      .from(schema.libraryResources)
      .innerJoin(schema.storedFiles, eq(schema.libraryResources.fileId, schema.storedFiles.id))
      .innerJoin(schema.courseOfferings, eq(schema.libraryResources.offeringId, schema.courseOfferings.id))
      .innerJoin(schema.courses, eq(schema.courseOfferings.courseId, schema.courses.id))
      .innerJoin(schema.sections, eq(schema.courseOfferings.sectionId, schema.sections.id))
      .where(inArray(schema.libraryResources.offeringId, offeringIds))
      .orderBy(desc(schema.libraryResources.updatedAt));

    return ok(c, { resources: rows });
  });

  app.post('/api/teacher/library', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const parsed = createLibraryResourceSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid resource', 400);

    if (!(await canTeacherAccessOffering(c, user.id, parsed.data.offeringId))) {
      return fail(c, 'FORBIDDEN', 'You are not assigned to this course offering.', 403);
    }

    const db = c.get('db');
    const [offeringRows, fileRows] = await Promise.all([
      db.select().from(schema.courseOfferings).where(eq(schema.courseOfferings.id, parsed.data.offeringId)),
      db.select().from(schema.storedFiles).where(eq(schema.storedFiles.id, parsed.data.fileId)),
    ]);
    const offering = offeringRows[0];
    if (!offering) return fail(c, 'NOT_FOUND', 'Offering not found', 404);
    const storedFile = fileRows[0];
    if (!storedFile || (storedFile.uploadedById !== user.id && user.role !== 'admin')) {
      return fail(c, 'FORBIDDEN', 'File not found or not uploaded by your account.', 403);
    }

    const nowIso = new Date().toISOString();
    const id = `res-${crypto.randomUUID()}`;
    await db.insert(schema.libraryResources).values({
      id,
      offeringId: offering.id,
      sectionId: offering.sectionId,
      uploadedById: user.id,
      fileId: parsed.data.fileId,
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      version: parsed.data.version,
      approvalStatus: 'approved',
      approvedById: user.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await db
      .update(schema.storedFiles)
      .set({ offeringId: offering.id, sectionId: offering.sectionId, visibility: 'section_resources' })
      .where(eq(schema.storedFiles.id, parsed.data.fileId));

    return ok(c, { id }, 201);
  });

  app.patch('/api/teacher/library/:id', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const db = c.get('db');
    const id = c.req.param('id');
    const existing = (await db.select().from(schema.libraryResources).where(eq(schema.libraryResources.id, id)))[0];
    if (!existing || !(await canTeacherAccessOffering(c, user.id, existing.offeringId))) {
      return fail(c, 'FORBIDDEN', 'Resource access denied', 403);
    }

    const approvalStatus =
      body?.approvalStatus === 'approved' || body?.approvalStatus === 'archived' || body?.approvalStatus === 'pending'
        ? body.approvalStatus
        : existing.approvalStatus;
    const version = typeof body?.version === 'string' && body.version.trim() ? body.version.trim().slice(0, 24) : existing.version;

    await db
      .update(schema.libraryResources)
      .set({
        approvalStatus,
        version,
        approvedById: approvalStatus === 'approved' ? user.id : existing.approvedById,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.libraryResources.id, id));

    return ok(c, { updated: true, approvalStatus, version });
  });

  // 5. Assignments
  app.get('/api/teacher/assignments', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const offeringIds = await getTeacherCourseOfferingIds(c, user.id);
    if (offeringIds.length === 0) return ok(c, { assignments: [] });

    const rows = await db
      .select({
        id: schema.assignments.id,
        offeringId: schema.assignments.offeringId,
        title: schema.assignments.title,
        instructions: schema.assignments.instructions,
        requirements: schema.assignments.requirements,
        format: schema.assignments.format,
        dueAt: schema.assignments.dueAt,
        status: schema.assignments.status,
        courseCode: schema.courses.code,
        courseTitle: schema.courses.title,
        sectionId: schema.sections.id,
        sectionCode: schema.sections.code,
      })
      .from(schema.assignments)
      .innerJoin(schema.courseOfferings, eq(schema.assignments.offeringId, schema.courseOfferings.id))
      .innerJoin(schema.courses, eq(schema.courseOfferings.courseId, schema.courses.id))
      .innerJoin(schema.sections, eq(schema.courseOfferings.sectionId, schema.sections.id))
      .where(inArray(schema.assignments.offeringId, offeringIds))
      .orderBy(asc(schema.assignments.dueAt));

    return ok(c, { assignments: rows });
  });

  app.post('/api/teacher/assignments', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const parsed = createAssignmentSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid assignment', 400);

    if (!(await canTeacherAccessOffering(c, user.id, parsed.data.offeringId))) {
      return fail(c, 'FORBIDDEN', 'You are not assigned to this course offering.', 403);
    }

    const db = c.get('db');
    const id = `asg-${crypto.randomUUID()}`;
    await db.insert(schema.assignments).values({
      id,
      offeringId: parsed.data.offeringId,
      createdById: user.id,
      title: parsed.data.title,
      instructions: parsed.data.instructions,
      requirements: parsed.data.requirements,
      format: parsed.data.format,
      dueAt: parsed.data.dueAt,
      status: 'active',
      createdAt: new Date().toISOString(),
    });

    return ok(c, { id }, 201);
  });

  // 6. Group Formation (12-Step Workflow with Mandatory Teacher Approval Gate)
  app.get('/api/teacher/groups', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const offeringIds = await getTeacherCourseOfferingIds(c, user.id);
    if (offeringIds.length === 0) return ok(c, { groups: [] });

    const groups = await db
      .select()
      .from(schema.studyGroups)
      .where(inArray(schema.studyGroups.offeringId, offeringIds))
      .orderBy(desc(schema.studyGroups.createdAt));

    if (groups.length === 0) return ok(c, { groups: [] });

    const groupIds = groups.map((g) => g.id);
    const members = await db
      .select({
        id: schema.groupMembers.id,
        groupId: schema.groupMembers.groupId,
        studentId: schema.groupMembers.studentId,
        studentName: schema.user.name,
        responsibility: schema.groupMembers.responsibility,
        status: schema.groupMembers.status,
      })
      .from(schema.groupMembers)
      .innerJoin(schema.user, eq(schema.groupMembers.studentId, schema.user.id))
      .where(inArray(schema.groupMembers.groupId, groupIds));

    return ok(c, {
      groups: groups.map((g) => ({
        ...g,
        members: members.filter((m) => m.groupId === g.id),
      })),
    });
  });

  app.post('/api/teacher/groups/generate', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const parsed = generateGroupsSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', 'Invalid group generation parameters', 400);

    if (!(await canTeacherAccessOffering(c, user.id, parsed.data.offeringId))) {
      return fail(c, 'FORBIDDEN', 'You are not assigned to this course offering.', 403);
    }

    const db = c.get('db');
    const offering = (await db.select().from(schema.courseOfferings).where(eq(schema.courseOfferings.id, parsed.data.offeringId)))[0];
    const assignment = (await db.select().from(schema.assignments).where(eq(schema.assignments.id, parsed.data.assignmentId)))[0];
    if (!offering || !assignment || assignment.offeringId !== offering.id) {
      return fail(c, 'NOT_FOUND', 'Assignment does not belong to selected offering.', 404);
    }

    // Clear previous un-published draft proposals for this assignment before regenerating
    await db
      .delete(schema.studyGroups)
      .where(and(eq(schema.studyGroups.assignmentId, assignment.id), eq(schema.studyGroups.status, 'draft_proposal')));

    const proposal = await generateDeterministicGroupProposal(db, {
      offeringId: offering.id,
      groupSize: parsed.data.groupSize,
      criteria: parsed.data.criteria,
    });

    const nowIso = new Date().toISOString();
    const createdGroups: Array<{ id: string; name: string }> = [];

    for (const grp of proposal.groups) {
      const groupId = `grp-${crypto.randomUUID()}`;
      createdGroups.push({ id: groupId, name: grp.name });

      await db.insert(schema.studyGroups).values({
        id: groupId,
        assignmentId: assignment.id,
        offeringId: offering.id,
        sectionId: offering.sectionId,
        name: grp.name,
        coordinatorId: grp.coordinatorId || null,
        status: 'draft_proposal', // NEVER auto-published!
        rationale: grp.rationale,
        imbalanceNotes: grp.imbalanceNotes,
        createdAt: nowIso,
      });

      if (grp.members.length > 0) {
        await db.insert(schema.groupMembers).values(
          grp.members.map((m) => ({
            id: `gm-${crypto.randomUUID()}`,
            groupId,
            studentId: m.studentId,
            responsibility: m.responsibility,
            status: 'assigned',
            updatedAt: nowIso,
          }))
        );
      }
    }

    return ok(c, {
      status: 'draft_proposal',
      neutralFallbackUsed: proposal.neutralFallbackUsed,
      groupsCreated: createdGroups.length,
    }, 201);
  });

  app.post('/api/teacher/groups/adjust', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const parsed = adjustGroupMemberSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', 'Invalid group adjustment payload', 400);

    const db = c.get('db');
    const [fromGrp, toGrp] = await Promise.all([
      db.select().from(schema.studyGroups).where(eq(schema.studyGroups.id, parsed.data.fromGroupId)),
      db.select().from(schema.studyGroups).where(eq(schema.studyGroups.id, parsed.data.toGroupId)),
    ]);

    const src = fromGrp[0];
    const dst = toGrp[0];
    if (!src || !dst || src.assignmentId !== dst.assignmentId) {
      return fail(c, 'BAD_REQUEST', 'Groups must belong to the same assignment.', 400);
    }
    if (!(await canTeacherAccessOffering(c, user.id, src.offeringId))) {
      return fail(c, 'FORBIDDEN', 'Unauthorized group modification.', 403);
    }

    await db
      .update(schema.groupMembers)
      .set({ groupId: dst.id, updatedAt: new Date().toISOString() })
      .where(and(eq(schema.groupMembers.groupId, src.id), eq(schema.groupMembers.studentId, parsed.data.studentId)));

    return ok(c, { moved: true });
  });

  app.post('/api/teacher/groups/approve', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const assignmentId = typeof body?.assignmentId === 'string' ? body.assignmentId : '';
    if (!assignmentId) return fail(c, 'VALIDATION_ERROR', 'assignmentId is required', 400);

    const db = c.get('db');
    const assignment = (await db.select().from(schema.assignments).where(eq(schema.assignments.id, assignmentId)))[0];
    if (!assignment || !(await canTeacherAccessOffering(c, user.id, assignment.offeringId))) {
      return fail(c, 'FORBIDDEN', 'You do not manage this assignment.', 403);
    }

    const nowIso = new Date().toISOString();
    await db
      .update(schema.studyGroups)
      .set({ status: 'approved', approvedById: user.id, approvedAt: nowIso })
      .where(and(eq(schema.studyGroups.assignmentId, assignmentId), eq(schema.studyGroups.status, 'draft_proposal')));

    return ok(c, { status: 'approved' });
  });

  app.post('/api/teacher/groups/publish', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const assignmentId = typeof body?.assignmentId === 'string' ? body.assignmentId : '';
    if (!assignmentId) return fail(c, 'VALIDATION_ERROR', 'assignmentId is required', 400);

    const db = c.get('db');
    const assignment = (await db.select().from(schema.assignments).where(eq(schema.assignments.id, assignmentId)))[0];
    if (!assignment || !(await canTeacherAccessOffering(c, user.id, assignment.offeringId))) {
      return fail(c, 'FORBIDDEN', 'You do not manage this assignment.', 403);
    }

    const approvedGroups = await db
      .select()
      .from(schema.studyGroups)
      .where(and(eq(schema.studyGroups.assignmentId, assignmentId), eq(schema.studyGroups.status, 'approved')));

    if (approvedGroups.length === 0) {
      return fail(c, 'APPROVAL_REQUIRED', 'Generated groups must be explicitly approved by the teacher before publishing.', 400);
    }

    const nowIso = new Date().toISOString();
    await db
      .update(schema.studyGroups)
      .set({ status: 'published', publishedAt: nowIso })
      .where(and(eq(schema.studyGroups.assignmentId, assignmentId), eq(schema.studyGroups.status, 'approved')));

    return ok(c, { status: 'published', count: approvedGroups.length });
  });

  // 7. Teacher Flow Coordinator
  app.get('/api/teacher/flow', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const sectionId = c.req.query('sectionId') || '';
    if (!sectionId) return fail(c, 'VALIDATION_ERROR', 'sectionId query param required', 400);

    if (user.role !== 'admin' && !(await canTeacherAccessSection(c, user.id, sectionId))) {
      return fail(c, 'FORBIDDEN', 'Section access denied', 403);
    }

    const db = c.get('db');
    const analysis = await analyzeSectionFlow(db, sectionId);
    return ok(c, analysis);
  });

  // 8. Delegated Tasks (Operational delegation without academic authority transfer)
  app.get('/api/teacher/delegated-tasks', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const offerings = await db
      .select({ sectionId: schema.courseOfferings.sectionId })
      .from(schema.courseOfferings)
      .where(eq(schema.courseOfferings.teacherId, user.id));
    const sectionIds = Array.from(new Set(offerings.map((o) => o.sectionId)));
    if (sectionIds.length === 0) return ok(c, { tasks: [], targets: { users: [], groups: [] } });

    const [tasks, users, groups] = await Promise.all([
      db
        .select()
        .from(schema.tasks)
        .where(and(inArray(schema.tasks.sectionId, sectionIds), eq(schema.tasks.taskType, 'delegated')))
        .orderBy(desc(schema.tasks.updatedAt)),
      db
        .select({ id: schema.user.id, name: schema.user.name, role: schema.user.role, sectionId: schema.user.sectionId })
        .from(schema.user)
        .where(inArray(schema.user.sectionId, sectionIds)),
      db
        .select({ id: schema.studyGroups.id, name: schema.studyGroups.name, sectionId: schema.studyGroups.sectionId })
        .from(schema.studyGroups)
        .where(and(inArray(schema.studyGroups.sectionId, sectionIds), eq(schema.studyGroups.status, 'published'))),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u.name]));
    const groupMap = new Map(groups.map((g) => [g.id, g.name]));

    return ok(c, {
      tasks: tasks.map((t) => ({
        ...t,
        assignedToName: t.assignedToId ? userMap.get(t.assignedToId) ?? null : null,
        assignedGroupName: t.assignedGroupId ? groupMap.get(t.assignedGroupId) ?? null : null,
      })),
      targets: {
        users: users.filter((u) => u.role === 'representative' || u.role === 'student'),
        groups,
      },
    });
  });

  app.post('/api/teacher/delegated-tasks', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const parsed = createTaskSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return fail(c, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid delegated task', 400);

    const db = c.get('db');
    let sectionId = '';
    if (parsed.data.offeringId) {
      if (!(await canTeacherAccessOffering(c, user.id, parsed.data.offeringId))) {
        return fail(c, 'FORBIDDEN', 'Unauthorized offering', 403);
      }
      const off = (await db.select().from(schema.courseOfferings).where(eq(schema.courseOfferings.id, parsed.data.offeringId)))[0];
      if (off) sectionId = off.sectionId;
    }

    if (!sectionId) {
      const firstOff = (await db.select().from(schema.courseOfferings).where(eq(schema.courseOfferings.teacherId, user.id)))[0];
      sectionId = firstOff?.sectionId ?? '';
    }
    if (!sectionId) return fail(c, 'BAD_REQUEST', 'No section found for delegation', 400);

    const nowIso = new Date().toISOString();
    const id = `tsk-${crypto.randomUUID()}`;
    await db.insert(schema.tasks).values({
      id,
      sectionId,
      offeringId: parsed.data.offeringId || null,
      createdById: user.id,
      assignedToId: parsed.data.assignedToId || null,
      assignedGroupId: parsed.data.assignedGroupId || null,
      taskType: 'delegated',
      title: parsed.data.title,
      description: parsed.data.description,
      priority: parsed.data.priority,
      status: 'todo',
      dueAt: parsed.data.dueAt || null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (parsed.data.assignedToId) {
      await db.insert(schema.notifications).values({
        id: `notif-${crypto.randomUUID()}`,
        userId: parsed.data.assignedToId,
        title: 'New delegated operational task',
        body: `${user.name} delegated "${parsed.data.title}".`,
        linkTab: 'shared_tasks',
        isRead: false,
        createdAt: nowIso,
      });
    }

    return ok(c, { id }, 201);
  });

  // 9. Student Feedback, Escalated Issues & Summary Reports
  app.get('/api/teacher/feedback', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const db = c.get('db');
    const offerings = await db
      .select({ sectionId: schema.courseOfferings.sectionId })
      .from(schema.courseOfferings)
      .where(eq(schema.courseOfferings.teacherId, user.id));
    const sectionIds = Array.from(new Set(offerings.map((o) => o.sectionId)));
    if (sectionIds.length === 0) return ok(c, { polls: [], escalatedRequests: [], summary: { totalPolls: 0, totalResponses: 0, escalatedCount: 0 } });

    const [polls, escalatedRequests] = await Promise.all([
      db.select().from(schema.polls).where(inArray(schema.polls.sectionId, sectionIds)).orderBy(desc(schema.polls.createdAt)),
      db
        .select({
          id: schema.studentRequests.id,
          category: schema.studentRequests.category,
          subject: schema.studentRequests.subject,
          status: schema.studentRequests.status,
          sectionId: schema.studentRequests.sectionId,
          updatedAt: schema.studentRequests.updatedAt,
        })
        .from(schema.studentRequests)
        .where(and(inArray(schema.studentRequests.sectionId, sectionIds), eq(schema.studentRequests.status, 'escalated'))),
    ]);

    const pollIds = polls.map((p) => p.id);
    const votes = pollIds.length > 0 ? await db.select().from(schema.pollVotes).where(inArray(schema.pollVotes.pollId, pollIds)) : [];

    return ok(c, {
      polls: polls.map((p) => {
        const options = JSON.parse(p.optionsJson) as string[];
        const pVotes = votes.filter((v) => v.pollId === p.id);
        return {
          id: p.id,
          kind: p.kind,
          title: p.title,
          status: p.status,
          isAnonymous: p.isAnonymous,
          totalVotes: pVotes.length,
          options: options.map((label, idx) => ({
            label,
            count: pVotes.filter((v) => v.optionIndex === idx).length,
          })),
          comments: pVotes.map((v) => v.responseText).filter((t): t is string => Boolean(t)),
        };
      }),
      escalatedRequests,
      summary: {
        totalPolls: polls.length,
        totalResponses: votes.length,
        escalatedCount: escalatedRequests.length,
      },
    });
  });

  app.patch('/api/teacher/feedback/escalated/:id', async (c) => {
    const { error, user } = requireTeacher(c);
    if (error || !user) return error!;

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const nextStatus = body?.status === 'resolved' || body?.status === 'closed' ? body.status : null;
    const responseNote = typeof body?.note === 'string' ? body.note.trim().slice(0, 1500) : '';
    if (!nextStatus) {
      return fail(c, 'VALIDATION_ERROR', 'Provide a valid status ("resolved" or "closed").', 400);
    }

    const db = c.get('db');
    const reqId = c.req.param('id');
    const existing = (await db.select().from(schema.studentRequests).where(eq(schema.studentRequests.id, reqId)))[0];
    if (!existing) return fail(c, 'NOT_FOUND', 'Escalated request not found.', 404);

    if (user.role !== 'admin' && !(await canTeacherAccessSection(c, user.id, existing.sectionId))) {
      return fail(c, 'FORBIDDEN', 'You do not teach in this section.', 403);
    }
    if (existing.status !== 'escalated') {
      return fail(c, 'INVALID_STATE', 'Only escalated requests can be resolved from Faculty Feedback.', 400);
    }

    const nowIso = new Date().toISOString();
    await db
      .update(schema.studentRequests)
      .set({ status: nextStatus, updatedAt: nowIso })
      .where(eq(schema.studentRequests.id, reqId));

    await db.insert(schema.requestHistory).values({
      id: `reqh-${crypto.randomUUID()}`,
      requestId: reqId,
      actorId: user.id,
      action: 'teacher_reviewed',
      fromStatus: existing.status,
      toStatus: nextStatus,
      note: responseNote || `Instructor marked escalated concern as ${nextStatus}`,
      createdAt: nowIso,
    });

    if (responseNote) {
      await db.insert(schema.requestComments).values({
        id: `reqc-${crypto.randomUUID()}`,
        requestId: reqId,
        authorId: user.id,
        isInternal: false,
        body: responseNote,
        createdAt: nowIso,
      });
    }

    await db.insert(schema.notifications).values({
      id: `notif-${crypto.randomUUID()}`,
      userId: existing.studentId,
      title: 'Instructor responded to escalated request',
      body: `Dr./Instructor ${user.name} marked "${existing.subject}" as ${nextStatus}.`,
      linkTab: 'ask_permission',
      isRead: false,
      createdAt: nowIso,
    });

    return ok(c, { status: nextStatus });
  });
}
