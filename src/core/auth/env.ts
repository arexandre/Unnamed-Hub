import { getWorkerEnv } from '../db/d1';

export interface AuthSecrets {
  usersSecret: string | null;
  sessionSecret: string | null;
}

export async function readAuthSecrets(): Promise<AuthSecrets> {
  const cfEnv = await getWorkerEnv();
  const procEnv: Record<string, string | undefined> =
    typeof process !== 'undefined' && process.env ? process.env : {};

  const rawUsers =
    typeof cfEnv.AUTH_USERS_SECRET === 'string'
      ? cfEnv.AUTH_USERS_SECRET
      : procEnv.AUTH_USERS_SECRET;
  const rawSession =
    typeof cfEnv.AUTH_SESSION_SECRET === 'string'
      ? cfEnv.AUTH_SESSION_SECRET
      : procEnv.AUTH_SESSION_SECRET;

  return {
    usersSecret: rawUsers && rawUsers.trim() ? rawUsers.trim() : null,
    sessionSecret: rawSession && rawSession.trim() ? rawSession.trim() : null,
  };
}
