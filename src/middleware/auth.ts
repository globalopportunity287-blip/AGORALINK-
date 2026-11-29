import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export const ADMIN_EMAIL = 'globalopportunity287@gmail.com';

// Never hardcode secrets; read from env or generate ephemeral in-memory secret
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : EPHEMERAL_SECRET;
}

export interface AuthUser {
  uid: string;
  email: string;
  role: 'admin' | 'member';
  displayName?: string;
  photoURL?: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

interface TokenPayload {
  uid: string;
  email: string;
  role: 'admin' | 'member';
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signSessionToken(payload: Omit<TokenPayload, 'exp'>, ttlMs = 7 * 24 * 60 * 60 * 1000): string {
  const fullPayload: TokenPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `al.${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  try {
    if (!token.startsWith('al.')) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [, encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!decoded.uid || !decoded.email || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function verifyAnyBearerToken(token: string): Promise<AuthUser | null> {
  // 1. Check server-issued session token
  const sessionPayload = verifySessionToken(token);
  if (sessionPayload) {
    const existing = await db.select().from(users).where(eq(users.uid, sessionPayload.uid)).limit(1);
    const dbUser = existing[0];
    if (dbUser && dbUser.status === 'suspended') {
      throw new Error('ACCOUNT_SUSPENDED');
    }
    const isMainAdmin = sessionPayload.email.toLowerCase().trim() === ADMIN_EMAIL;
    return {
      uid: sessionPayload.uid,
      email: sessionPayload.email,
      role: isMainAdmin ? 'admin' : ((dbUser?.role as 'admin' | 'member') || sessionPayload.role),
    };
  }

  // 2. Fallback to Firebase ID Token verification
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    const email = (decodedToken.email || '').toLowerCase().trim();
    const isMainAdmin = email === ADMIN_EMAIL;
    const byUid = await db.select().from(users).where(eq(users.uid, decodedToken.uid)).limit(1);
    const existing = byUid[0]
      ? byUid
      : email
      ? await db.select().from(users).where(eq(users.email, email)).limit(1)
      : [];
    const dbUser = existing[0];
    if (dbUser && dbUser.status === 'suspended') {
      throw new Error('ACCOUNT_SUSPENDED');
    }
    return {
      uid: dbUser?.uid || decodedToken.uid,
      email: decodedToken.email || '',
      role: isMainAdmin ? 'admin' : ((dbUser?.role as 'admin' | 'member') || 'member'),
      displayName: decodedToken.name,
      photoURL: decodedToken.picture,
    };
  } catch (err: any) {
    if (err?.message === 'ACCOUNT_SUSPENDED') throw err;
    return null;
  }
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const authUser = await verifyAnyBearerToken(token);
    if (!authUser) {
      return res.status(401).json({ error: 'Session expirée ou jeton invalide.' });
    }
    req.user = authUser;
    return next();
  } catch (err: any) {
    if (err?.message === 'ACCOUNT_SUSPENDED') {
      return res.status(403).json({ error: 'Ce compte a été suspendu.' });
    }
    return res.status(401).json({ error: 'Jeton d’authentification invalide.' });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const authUser = await verifyAnyBearerToken(token);
    if (authUser) req.user = authUser;
  } catch {
    // ignore invalid optional token
  }
  return next();
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  const isMainAdmin = req.user.email.toLowerCase().trim() === ADMIN_EMAIL;
  if (req.user.role !== 'admin' && !isMainAdmin) {
    return res.status(403).json({ error: 'Privilèges administrateur requis.' });
  }
  return next();
};
