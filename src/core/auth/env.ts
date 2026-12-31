import { getWorkerEnv } from '../db/d1';

export interface AuthSecrets {
  usersSecretRaw: string | unknown[] | null;
  sessionSecret: string | null;
}

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveUsersSecretValue(cfVal: unknown, procVal: unknown): string | unknown[] | null {
  if (Array.isArray(cfVal) && cfVal.length > 0) return cfVal;
  const cfStr = readNonEmptyString(cfVal);
  if (cfStr) return cfStr;

  if (Array.isArray(procVal) && procVal.length > 0) return procVal;
  return readNonEmptyString(procVal);
}

export async function readAuthSecrets(): Promise<AuthSecrets> {
  const cfEnv = await getWorkerEnv();
  const procEnv: Record<string, string | undefined> =
    typeof process !== 'undefined' && process.env ? process.env : {};

  const usersSecretRaw = resolveUsersSecretValue(
    cfEnv.AUTH_USERS_SECRET,
    procEnv.AUTH_USERS_SECRET
  );

  const sessionSecret =
    readNonEmptyString(cfEnv.AUTH_SESSION_SECRET) ??
    readNonEmptyString(procEnv.AUTH_SESSION_SECRET);

  return {
    usersSecretRaw,
    sessionSecret,
  };
}
