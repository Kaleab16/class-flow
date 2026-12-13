import crypto from 'node:crypto';
import { Hono } from 'hono';
import { eq, desc, and, inArray } from 'drizzle-orm';
import type { AppEnv } from '../types.ts';
import * as schema from '../../db/schema.ts';
import { ok, fail, requireUser } from '../middleware/auth.ts';
import { createBetterAuth } from '../auth.ts';
import { PREVIEW_SEED_PASSWORD } from '../../db/seed.ts';
import { ALLOWED_UPLOAD_MIMES, MAX_UPLOAD_BYTES, sanitizeFilename } from '../services/storage.ts';

export function registerCommonRoutes(app: Hono<AppEnv>) {
  app.get('/api/health', (c) => {
    return ok(c, { status: 'ok', service: 'classflow', timestamp: new Date().toISOString() });
  });

  app.get('/api/directory', async (c) => {
    const db = c.get('db');
    const [institutions, faculties, departments, programs, academicYears, sections] = await Promise.all([
      db.select().from(schema.institutions),
      db.select().from(schema.faculties),
      db.select().from(schema.departments),
      db.select().from(schema.programs),
      db.select().from(schema.academicYears),
      db.select().from(schema.sections),
    ]);
    return ok(c, { institutions, faculties, departments, programs, academicYears, sections });
  });

  const previewAllowed =
    process.env.NODE_ENV !== 'production' && process.env.ALLOW_PREVIEW_ACCOUNTS !== 'false';

  const previewEmailSet = new Set([
    'kaleab.yilma@frontiertech.edu',
    'liam.vance@frontiertech.edu',
    'sofia.patel@frontiertech.edu',
    'elena.rostova@frontiertech.edu',
    'noah.kim@northbridge.edu',
  ]);

  app.get('/api/preview-accounts', async (c) => {
    if (!previewAllowed) {
      return ok(c, { enabled: false, accounts: [] });
    }
    const db = c.get('db');
    const users = await db
      .select({
        id: schema.user.id,
        name: schema.user.name,
        email: schema.user.email,
        role: schema.user.role,
        institutionId: schema.user.institutionId,
        sectionId: schema.user.sectionId,
      })
      .from(schema.user);

    const institutions = await db.select().from(schema.institutions);
    const sections = await db.select().from(schema.sections);
    const instMap = new Map(institutions.map((i) => [i.id, i.shortCode]));
    const secMap = new Map(sections.map((s) => [s.id, s.code]));

    const accounts = users
      .filter((u) => previewEmailSet.has(u.email))
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        institutionCode: u.institutionId ? instMap.get(u.institutionId) ?? '' : '',
        sectionCode: u.sectionId ? secMap.get(u.sectionId) ?? '' : '',
      }));

    return ok(c, {
      enabled: true,
      accounts,
    });
  });

  app.post('/api/dev/preview-login', async (c) => {
    if (!previewAllowed) {
      return fail(c, 'FORBIDDEN', 'Preview account switching is disabled in production.', 403);
    }

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!previewEmailSet.has(email)) {
      return fail(c, 'FORBIDDEN', 'Selected account is not an authorized preview account.', 403);
    }

    const db = c.get('db');
    const auth = createBetterAuth(db, {
      baseURL: c.get('baseUrl'),
      secret: c.get('authSecret'),
    });

    const signInUrl = new URL('/api/auth/sign-in/email', c.get('baseUrl')).toString();
    const internalReq = new Request(signInUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: PREVIEW_SEED_PASSWORD }),
    });

    return auth.handler(internalReq);
  });

  app.get('/api/me', async (c) => {
    const currentUser = requireUser(c);
    if (!currentUser) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    const [notifs, sectionUsers] = await Promise.all([
      db
        .select()
        .from(schema.notifications)
        .where(eq(schema.notifications.userId, currentUser.id))
        .orderBy(desc(schema.notifications.createdAt))
        .limit(20),
      currentUser.sectionId
        ? db
            .select({
              id: schema.user.id,
              name: schema.user.name,
              email: schema.user.email,
              role: schema.user.role,
              studentCode: schema.user.studentCode,
              availabilityHours: schema.user.availabilityHours,
            })
            .from(schema.user)
            .where(eq(schema.user.sectionId, currentUser.sectionId))
        : Promise.resolve([]),
    ]);

    let offerings: Array<{
      id: string;
      courseCode: string;
      courseTitle: string;
      term: string;
      scheduleInfo: string;
      sectionId: string;
      sectionCode: string;
      teacherName: string;
    }> = [];

    if (currentUser.role === 'teacher') {
      const rows = await db
        .select({
          id: schema.courseOfferings.id,
          courseCode: schema.courses.code,
          courseTitle: schema.courses.title,
          term: schema.courseOfferings.term,
          scheduleInfo: schema.courseOfferings.scheduleInfo,
          sectionId: schema.sections.id,
          sectionCode: schema.sections.code,
          teacherName: schema.user.name,
        })
        .from(schema.courseOfferings)
        .innerJoin(schema.courses, eq(schema.courseOfferings.courseId, schema.courses.id))
        .innerJoin(schema.sections, eq(schema.courseOfferings.sectionId, schema.sections.id))
        .innerJoin(schema.user, eq(schema.courseOfferings.teacherId, schema.user.id))
        .where(eq(schema.courseOfferings.teacherId, currentUser.id));
      offerings = rows;
    } else if (currentUser.sectionId) {
      const rows = await db
        .select({
          id: schema.courseOfferings.id,
          courseCode: schema.courses.code,
          courseTitle: schema.courses.title,
          term: schema.courseOfferings.term,
          scheduleInfo: schema.courseOfferings.scheduleInfo,
          sectionId: schema.sections.id,
          sectionCode: schema.sections.code,
          teacherName: schema.user.name,
        })
        .from(schema.courseOfferings)
        .innerJoin(schema.courses, eq(schema.courseOfferings.courseId, schema.courses.id))
        .innerJoin(schema.sections, eq(schema.courseOfferings.sectionId, schema.sections.id))
        .innerJoin(schema.user, eq(schema.courseOfferings.teacherId, schema.user.id))
        .where(eq(schema.courseOfferings.sectionId, currentUser.sectionId));
      offerings = rows;
    }

    return ok(c, {
      user: currentUser,
      offerings,
      sectionMembers: sectionUsers,
      notifications: notifs,
    });
  });

  app.patch('/api/me/availability', async (c) => {
    const currentUser = requireUser(c);
    if (!currentUser) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    const availabilityHours = typeof body?.availabilityHours === 'string' ? body.availabilityHours.trim().slice(0, 120) : undefined;
    const bio = typeof body?.bio === 'string' ? body.bio.trim().slice(0, 400) : undefined;

    const db = c.get('db');
    await db
      .update(schema.user)
      .set({
        ...(availabilityHours !== undefined ? { availabilityHours } : {}),
        ...(bio !== undefined ? { bio } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.user.id, currentUser.id));

    return ok(c, { updated: true, availabilityHours, bio });
  });

  app.post('/api/notifications/:id/read', async (c) => {
    const currentUser = requireUser(c);
    if (!currentUser) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    const id = c.req.param('id');
    await db
      .update(schema.notifications)
      .set({ isRead: true })
      .where(and(eq(schema.notifications.id, id), eq(schema.notifications.userId, currentUser.id)));
    return ok(c, { read: true });
  });

  app.post('/api/notifications/read-all', async (c) => {
    const currentUser = requireUser(c);
    if (!currentUser) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    await db
      .update(schema.notifications)
      .set({ isRead: true })
      .where(eq(schema.notifications.userId, currentUser.id));
    return ok(c, { readAll: true });
  });

  // Private Authenticated File Upload
  app.post('/api/files/upload', async (c) => {
    const currentUser = requireUser(c);
    if (!currentUser) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const storage = c.get('storage');
    const db = c.get('db');

    let fileName = 'upload.txt';
    let mimeType = 'text/plain';
    let fileBytes: Uint8Array;
    let visibility: 'private_request' | 'section_resources' | 'announcement' = 'section_resources';
    let offeringId: string | null = null;
    let sectionId: string | null = currentUser.sectionId;

    const contentType = c.req.header('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      const formData = await c.req.formData();
      const file = formData.get('file');
      if (!(file instanceof File)) {
        return fail(c, 'INVALID_FILE', 'No file provided in form data', 400);
      }
      fileName = sanitizeFilename(file.name);
      mimeType = file.type || 'application/octet-stream';
      const ab = await file.arrayBuffer();
      fileBytes = new Uint8Array(ab);
      const visRaw = formData.get('visibility');
      if (visRaw === 'private_request' || visRaw === 'section_resources' || visRaw === 'announcement') {
        visibility = visRaw;
      }
      const offRaw = formData.get('offeringId');
      if (typeof offRaw === 'string' && offRaw.trim()) offeringId = offRaw.trim();
      const secRaw = formData.get('sectionId');
      if (typeof secRaw === 'string' && secRaw.trim() && currentUser.role === 'teacher') {
        sectionId = secRaw.trim();
      }
    } else {
      const body = await c.req.json<Record<string, unknown>>().catch(() => null);
      if (!body || typeof body.contentBase64 !== 'string' || typeof body.filename !== 'string') {
        return fail(c, 'INVALID_FILE', 'Provide multipart form data or filename + contentBase64', 400);
      }
      fileName = sanitizeFilename(body.filename);
      mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'text/plain';
      fileBytes = new Uint8Array(Buffer.from(body.contentBase64, 'base64'));
      if (body.visibility === 'private_request' || body.visibility === 'section_resources' || body.visibility === 'announcement') {
        visibility = body.visibility;
      }
      if (typeof body.offeringId === 'string' && body.offeringId.trim()) offeringId = body.offeringId.trim();
    }

    if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) {
      return fail(c, 'UNSUPPORTED_FILE_TYPE', `File type "${mimeType}" is not permitted. Allowed: PDF, TXT, MD, CSV, PNG, JPG, DOCX.`, 400);
    }
    if (fileBytes.byteLength === 0 || fileBytes.byteLength > MAX_UPLOAD_BYTES) {
      return fail(c, 'FILE_TOO_LARGE', 'File must be between 1 byte and 5 MB.', 400);
    }

    if (offeringId) {
      const off = (await db.select().from(schema.courseOfferings).where(eq(schema.courseOfferings.id, offeringId)))[0];
      if (!off) {
        return fail(c, 'NOT_FOUND', 'Target course offering not found.', 404);
      }
      if (currentUser.role === 'teacher') {
        if (off.teacherId !== currentUser.id) {
          return fail(c, 'FORBIDDEN', 'You are not assigned to this course offering.', 403);
        }
        sectionId = off.sectionId;
      } else if (off.sectionId !== currentUser.sectionId) {
        return fail(c, 'FORBIDDEN', 'Offering does not belong to your section.', 403);
      }
    }

    const id = `file-${crypto.randomUUID()}`;
    const storageKey = `${id}-${fileName}`;
    await storage.put(storageKey, fileBytes, mimeType);

    await db.insert(schema.storedFiles).values({
      id,
      uploadedById: currentUser.id,
      sectionId,
      offeringId,
      originalName: fileName,
      mimeType,
      sizeBytes: fileBytes.byteLength,
      storageKey,
      visibility,
      createdAt: new Date().toISOString(),
    });

    return ok(
      c,
      {
        id,
        originalName: fileName,
        mimeType,
        sizeBytes: fileBytes.byteLength,
        visibility,
      },
      201
    );
  });

  // Private Authenticated File Download (Never Unrestricted Public URLs)
  app.get('/api/files/:id', async (c) => {
    const currentUser = requireUser(c);
    if (!currentUser) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);

    const db = c.get('db');
    const storage = c.get('storage');
    const fileId = c.req.param('id');

    const fileRows = await db.select().from(schema.storedFiles).where(eq(schema.storedFiles.id, fileId));
    const file = fileRows[0];
    if (!file) return fail(c, 'NOT_FOUND', 'File not found', 404);

    // Server-side authorization check
    let authorized = file.uploadedById === currentUser.id || currentUser.role === 'admin';

    if (!authorized && file.visibility === 'private_request') {
      // Only request owner, section reps of that section, or teacher of that section
      if (
        (currentUser.role === 'representative' && currentUser.sectionId === file.sectionId) ||
        (currentUser.role === 'teacher' && file.sectionId)
      ) {
        if (currentUser.role === 'teacher' && file.sectionId) {
          const teachesSection = await db
            .select({ id: schema.courseOfferings.id })
            .from(schema.courseOfferings)
            .where(
              and(
                eq(schema.courseOfferings.teacherId, currentUser.id),
                eq(schema.courseOfferings.sectionId, file.sectionId)
              )
            );
          authorized = teachesSection.length > 0;
        } else {
          authorized = true;
        }
      }
    } else if (!authorized) {
      // section_resources or announcement attachment
      if (currentUser.sectionId && file.sectionId === currentUser.sectionId) {
        authorized = true;
      } else if (currentUser.role === 'teacher' && file.offeringId) {
        const ownsOffering = await db
          .select({ id: schema.courseOfferings.id })
          .from(schema.courseOfferings)
          .where(
            and(
              eq(schema.courseOfferings.id, file.offeringId),
              eq(schema.courseOfferings.teacherId, currentUser.id)
            )
          );
        authorized = ownsOffering.length > 0;
      } else if (currentUser.role === 'teacher' && file.sectionId) {
        const teachesSec = await db
          .select({ id: schema.courseOfferings.id })
          .from(schema.courseOfferings)
          .where(
            and(
              eq(schema.courseOfferings.sectionId, file.sectionId),
              eq(schema.courseOfferings.teacherId, currentUser.id)
            )
          );
        authorized = teachesSec.length > 0;
      }
    }

    if (!authorized) {
      return fail(c, 'FORBIDDEN', 'You are not authorized to access this file.', 403);
    }

    // Also block students from downloading unapproved/archived library files
    if (currentUser.role === 'student') {
      const libRows = await db
        .select()
        .from(schema.libraryResources)
        .where(eq(schema.libraryResources.fileId, file.id));
      if (libRows.length > 0 && libRows[0].approvalStatus !== 'approved') {
        return fail(c, 'FORBIDDEN', 'This resource is not approved for student access.', 403);
      }
    }

    const blob = await storage.get(file.storageKey);
    if (!blob) return fail(c, 'NOT_FOUND', 'Stored file payload missing', 404);

    const arrayBuffer = blob.data.slice().buffer;
    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': file.mimeType,
        'Content-Disposition': `inline; filename="${sanitizeFilename(file.originalName)}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  });

  // Helper endpoint for resolving user display names inside authorized section
  app.get('/api/section/directory', async (c) => {
    const currentUser = requireUser(c);
    if (!currentUser) return fail(c, 'UNAUTHORIZED', 'Authentication required', 401);
    if (!currentUser.sectionId) return ok(c, { members: [] });

    const db = c.get('db');
    const members = await db
      .select({
        id: schema.user.id,
        name: schema.user.name,
        role: schema.user.role,
        studentCode: schema.user.studentCode,
        availabilityHours: schema.user.availabilityHours,
      })
      .from(schema.user)
      .where(eq(schema.user.sectionId, currentUser.sectionId));

    return ok(c, { members });
  });

  // Quick check to avoid unused import warnings
  void inArray;
}
