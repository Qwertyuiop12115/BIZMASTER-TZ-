import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import firebaseConfig from '../../firebase-applet-config.json';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const EXPECTED_PROJECT_ID = firebaseConfig.projectId;
const EXPECTED_ISSUER = `https://securetoken.google.com/${EXPECTED_PROJECT_ID}`;

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getConfiguredAdminEmails(): string[] {
  const combined = `${process.env['ADMIN_EMAIL'] ?? ''},${process.env['ADMIN_EMAILS'] ?? ''}`;
  const seen = new Set<string>();
  for (const part of combined.split(/[,;\s]+/)) {
    const clean = part.trim().toLowerCase();
    if (clean && clean.includes('@')) {
      seen.add(clean);
    }
  }
  return Array.from(seen);
}

export function isAdminConfigured(): boolean {
  return getConfiguredAdminEmails().length > 0;
}

export function isAdminToken(decoded?: DecodedIdToken): boolean {
  if (!decoded || decoded.email_verified !== true || !decoded.email) {
    return false;
  }
  const configuredEmails = getConfiguredAdminEmails();
  if (configuredEmails.length === 0) {
    return false;
  }
  const candidate = decoded.email.trim().toLowerCase();
  return configuredEmails.some((allowed) => safeEqualStrings(candidate, allowed));
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded.aud !== EXPECTED_PROJECT_ID || decoded.iss !== EXPECTED_ISSUER) {
      res.status(401).json({ error: 'Token was not issued for this Firebase project.' });
      return;
    }
    req.user = decoded;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!isAdminConfigured()) {
      res.status(403).json({
        error: 'Admin access is disabled until ADMIN_EMAIL is configured on the server.',
        code: 'ADMIN_NOT_CONFIGURED',
      });
      return;
    }
    if (!isAdminToken(req.user)) {
      res.status(403).json({
        error: 'Forbidden: Only the authorized platform administrator can access this resource.',
        code: 'ADMIN_FORBIDDEN',
      });
      return;
    }
    next();
  });
};
