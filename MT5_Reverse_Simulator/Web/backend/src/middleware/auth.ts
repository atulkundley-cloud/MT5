import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { LocalStore, hashToken } from '../db/localStore';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-mt5-rev-sim-secret-change-in-prod';

export interface AuthContext {
  userId: string;
  email: string;
  source: 'jwt' | 'mt5_token';
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(key, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function signJwt(payload: { userId: string; email: string }): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyJwt(token: string): { userId: string; email: string } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as {
    userId: string;
    email: string;
    exp: number;
  };
  if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
  return { userId: decoded.userId, email: decoded.email };
}

export function createAuthMiddleware(store: LocalStore) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    // 1. Check JWT for web dashboard users
    const jwtPayload = verifyJwt(token);
    if (jwtPayload) {
      req.auth = { userId: jwtPayload.userId, email: jwtPayload.email, source: 'jwt' };
      next();
      return;
    }

    // 2. Check hashed MT5 terminal token
    const tokenHash = hashToken(token);
    const conn = store.data.connections.find((c) => c.tokenHash === tokenHash);
    if (conn) {
      req.auth = { userId: conn.userId, email: '', source: 'mt5_token' };
      next();
      return;
    }

    res.status(401).json({ error: 'Invalid or expired credentials' });
  };
}
