export type AuthRole = 'admin' | 'full_user' | 'restricted_resident';

export interface SecretUserEntry {
  id: string;
  username: string;
  displayName: string;
  pin: string;
  role: AuthRole;
  inHousehold: boolean;
}

export interface SessionClaims {
  sub: string;      // user id
  username: string;
  role: AuthRole;
  iat: number;      // unix seconds
  exp: number;      // unix seconds
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: AuthRole;
  inHousehold: boolean;
  aiEnabled: boolean;
  aiDailyLimit: number;
  authSource?: 'd1' | 'env';
}
