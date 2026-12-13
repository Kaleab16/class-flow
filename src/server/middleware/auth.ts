import type { Context } from 'hono';
import { eq, and } from 'drizzle-orm';
import type { AppEnv } from '../types.ts';
import type { SessionUser, UserRole } from '../../shared/types.ts';
import * as schema from '../../db/schema.ts';

export function ok<T>(c: Context<AppEnv>, data: T, status: 200 | 201 = 200) {
  return c.json({ ok: true, data }, status);
}

export function fail(c: Context<AppEnv>, code: string, message: string, status: 400 | 401 | 403 | 404 | 409 | 500 = 400, details?: unknown) {
  return c.json(
    {
      ok: false,
      error: { code, message, ...(details !== undefined ? { details } : {}) },
    },
    status
  );
}

export function requireUser(c: Context<AppEnv>): SessionUser | null {
  return c.get('user');
}

export function hasRole(user: SessionUser, allowed: UserRole[]): boolean {
  return allowed.includes(user.role);
}

export async function getTeacherCourseOfferingIds(c: Context<AppEnv>, teacherId: string): Promise<string[]> {
  const db = c.get('db');
  const rows = await db
    .select({ id: schema.courseOfferings.id })
    .from(schema.courseOfferings)
    .where(eq(schema.courseOfferings.teacherId, teacherId));
  return rows.map((r) => r.id);
}

export async function canTeacherAccessOffering(c: Context<AppEnv>, teacherId: string, offeringId: string): Promise<boolean> {
  const db = c.get('db');
  const rows = await db
    .select({ id: schema.courseOfferings.id })
    .from(schema.courseOfferings)
    .where(and(eq(schema.courseOfferings.id, offeringId), eq(schema.courseOfferings.teacherId, teacherId)));
  return rows.length > 0;
}

export async function canTeacherAccessSection(c: Context<AppEnv>, teacherId: string, sectionId: string): Promise<boolean> {
  const db = c.get('db');
  const rows = await db
    .select({ id: schema.courseOfferings.id })
    .from(schema.courseOfferings)
    .where(and(eq(schema.courseOfferings.sectionId, sectionId), eq(schema.courseOfferings.teacherId, teacherId)));
  return rows.length > 0;
}
