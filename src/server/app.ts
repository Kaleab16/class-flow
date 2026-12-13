import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import type { AppEnv, StorageAdapter } from './types.ts';
import type { AppDatabase } from '../db/index.ts';
import * as schema from '../db/schema.ts';
import type { SessionUser, UserRole } from '../shared/types.ts';
import { createBetterAuth } from './auth.ts';
import { registerCommonRoutes } from './routes/common-routes.ts';
import { registerStudentRoutes } from './routes/student-routes.ts';
import { registerRepRoutes } from './routes/rep-routes.ts';
import { registerTeacherRoutes } from './routes/teacher-routes.ts';

export interface AppRuntimeResolver {
  getRuntime(req: Request, env?: AppEnv['Bindings']): {
    db: AppDatabase;
    storage: StorageAdapter;
    baseUrl: string;
    authSecret?: string;
    geminiApiKey?: string;
  };
}

export function createClassFlowApp(resolver: AppRuntimeResolver): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    const rt = resolver.getRuntime(c.req.raw, c.env);
    c.set('db', rt.db);
    c.set('storage', rt.storage);
    c.set('baseUrl', rt.baseUrl);
    c.set('authSecret', rt.authSecret);
    c.set('geminiApiKey', rt.geminiApiKey);

    const auth = createBetterAuth(rt.db, {
      baseURL: rt.baseUrl,
      secret: rt.authSecret,
    });

    if (c.req.path.startsWith('/api/auth/')) {
      return auth.handler(c.req.raw);
    }

    // CSRF protection for cookie-authenticated mutations when Bearer header is absent
    const method = c.req.method.toUpperCase();
    if (
      (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
      !c.req.header('authorization')
    ) {
      const origin = c.req.header('origin');
      if (origin) {
        const expectedHost = c.req.header('x-forwarded-host') || c.req.header('host');
        let allowed = origin === rt.baseUrl;
        if (!allowed && expectedHost) {
          try {
            allowed = new URL(origin).host === expectedHost;
          } catch {
            allowed = false;
          }
        }
        if (!allowed && process.env.APP_URL && origin === process.env.APP_URL) {
          allowed = true;
        }
        if (!allowed) {
          return c.json(
            { ok: false, error: { code: 'FORBIDDEN', message: 'Cross-origin request rejected.' } },
            403
          );
        }
      }
    }

    try {
      const sessionResult = await auth.api.getSession({ headers: c.req.raw.headers });
      if (sessionResult?.user) {
        const dbUser = (
          await rt.db.select().from(schema.user).where(eq(schema.user.id, sessionResult.user.id))
        )[0];

        if (dbUser) {
          let institutionName: string | null = null;
          let sectionName: string | null = null;
          let programName: string | null = null;
          let academicYearLabel: string | null = null;

          if (dbUser.institutionId) {
            const inst = (
              await rt.db.select().from(schema.institutions).where(eq(schema.institutions.id, dbUser.institutionId))
            )[0];
            institutionName = inst?.name ?? null;
          }
          if (dbUser.sectionId) {
            const secRows = await rt.db
              .select({
                sectionName: schema.sections.name,
                yearLabel: schema.academicYears.label,
                termLabel: schema.academicYears.termLabel,
                programName: schema.programs.name,
              })
              .from(schema.sections)
              .innerJoin(schema.academicYears, eq(schema.sections.academicYearId, schema.academicYears.id))
              .innerJoin(schema.programs, eq(schema.academicYears.programId, schema.programs.id))
              .where(eq(schema.sections.id, dbUser.sectionId));
            if (secRows[0]) {
              sectionName = secRows[0].sectionName;
              programName = secRows[0].programName;
              academicYearLabel = `${secRows[0].yearLabel} · ${secRows[0].termLabel}`;
            }
          }

          const hydrated: SessionUser = {
            id: dbUser.id,
            name: dbUser.name,
            email: dbUser.email,
            role: dbUser.role as UserRole,
            institutionId: dbUser.institutionId,
            sectionId: dbUser.sectionId,
            studentCode: dbUser.studentCode,
            availabilityHours: dbUser.availabilityHours,
            bio: dbUser.bio,
            institutionName,
            sectionName,
            programName,
            academicYearLabel,
          };
          c.set('user', hydrated);
        } else {
          c.set('user', null);
        }
      } else {
        c.set('user', null);
      }
    } catch {
      c.set('user', null);
    }

    await next();
  });

  registerCommonRoutes(app);
  registerStudentRoutes(app);
  registerRepRoutes(app);
  registerTeacherRoutes(app);

  app.notFound((c) => {
    return c.json(
      { ok: false, error: { code: 'NOT_FOUND', message: `Endpoint ${c.req.path} not found` } },
      404
    );
  });

  app.onError((err, c) => {
    console.error('ClassFlow API error:', err);
    return c.json(
      {
        ok: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected server error occurred. Please try again.',
        },
      },
      500
    );
  });

  return app;
}
