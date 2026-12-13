import type { AppDatabase } from '../db/index.ts';
import type { SessionUser } from '../shared/types.ts';

export interface StorageAdapter {
  put(key: string, data: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<{ data: Uint8Array; contentType?: string } | null>;
  delete(key: string): Promise<void>;
}

export interface AppBindings {
  DB?: D1Database;
  FILES?: R2Bucket;
  GEMINI_API_KEY?: string;
  BETTER_AUTH_SECRET?: string;
  APP_URL?: string;
  RESEND_API_KEY?: string;
  POSTHOG_API_KEY?: string;
}

export interface AppVariables {
  db: AppDatabase;
  storage: StorageAdapter;
  user: SessionUser | null;
  geminiApiKey?: string;
  authSecret?: string;
  baseUrl: string;
}

export type AppEnv = {
  Bindings: AppBindings;
  Variables: AppVariables;
};
