import crypto from 'node:crypto';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer } from 'better-auth/plugins';
import type { AppDatabase } from '../db/index.ts';
import * as schema from '../db/schema.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

export function createBetterAuth(db: AppDatabase, options: { baseURL: string; secret?: string }) {
  const secret = options.secret?.trim() || process.env.BETTER_AUTH_SECRET?.trim() || EPHEMERAL_FALLBACK_SECRET;
  const isHttps = options.baseURL.startsWith('https://');

  return betterAuth({
    baseURL: options.baseURL,
    basePath: '/api/auth',
    secret,
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
          defaultValue: 'student',
          input: false, // Security: clients CANNOT self-assign privileged roles on signup
        },
        institutionId: {
          type: 'string',
          required: false,
          defaultValue: 'inst-fit',
          input: true,
        },
        sectionId: {
          type: 'string',
          required: false,
          defaultValue: 'sec-se-3a',
          input: true,
        },
        studentCode: {
          type: 'string',
          required: false,
          input: true,
        },
        availabilityHours: {
          type: 'string',
          required: false,
          input: true,
        },
        bio: {
          type: 'string',
          required: false,
          input: true,
        },
      },
    },
    plugins: [bearer()],
    trustedOrigins: [
      options.baseURL,
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      ...(process.env.APP_URL ? [process.env.APP_URL] : []),
    ],
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const instId = typeof user.institutionId === 'string' && user.institutionId.trim()
              ? user.institutionId.trim()
              : 'inst-fit';
            let secId = typeof user.sectionId === 'string' && user.sectionId.trim()
              ? user.sectionId.trim()
              : 'sec-se-3a';

            // Verify section exists; if invalid, default cleanly to inst-fit / sec-se-3a
            const secExists = await db.select().from(schema.sections);
            if (!secExists.some((s) => s.id === secId)) {
              secId = 'sec-se-3a';
            }

            return {
              data: {
                ...user,
                role: 'student',
                institutionId: instId,
                sectionId: secId,
              },
            };
          },
        },
      },
    },
    advanced: {
      useSecureCookies: isHttps,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? 'none' : 'lax',
        partitioned: isHttps,
      },
    },
  });
}
