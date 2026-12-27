import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import {
  hashPassword,
  isValidEmail,
  normalizeEmail,
  validatePasswordStrength,
} from './server/otpService.ts';
import { getSmtpStatus } from './server/mailer.ts';
import {
  getCachedAdminConnectionReport,
  getFirebaseAdmin,
  getFirebaseAdminStatus,
  verifyCallerToken,
  verifyFirebaseAdminConnection,
} from './server/firebaseAdmin.ts';
import {
  decryptPendingPassword,
  encryptPendingPassword,
  resolvePendingCredentialKey,
  type EncryptedPasswordEnvelope,
} from './server/pendingCredentials.ts';
import { fetchExternalImageSafely } from './server/imageProxy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const VALID_ROLES = new Set(['super_admin', 'principal', 'teacher', 'student', 'guardian']);

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function sendError(res: Response, status: number, message: string, extra?: Record<string, unknown>) {
  return res.status(status).json({
    ok: false,
    message,
    ...extra,
  });
}

async function lookupAuthUserByEmail(email: string) {
  const { auth } = getFirebaseAdmin();
  try {
    return await auth.getUserByEmail(email);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/user-not-found') return null;
    throw err;
  }
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/auth/status', (_req, res) => {
    const emailStatus = getSmtpStatus();
    const admin = getFirebaseAdminStatus();
    const report = getCachedAdminConnectionReport();
    res.json({
      ok: true,
      emailProvider: emailStatus.provider,
      emailConfigured: emailStatus.configured,
      smtpConfigured: emailStatus.configured,
      firebaseAdminConfigured: admin.configured,
      firebaseAdminProjectIdMatched: admin.projectIdMatched,
      firebaseAdminErrorCode: admin.errorCode ?? report?.errorCode ?? null,
      firebaseAdminInitialized: report?.initialized ?? false,
      firebaseAdminAuthOk: report?.authPermissionOk ?? false,
      firebaseAdminRtdbOk: report?.rtdbPermissionOk ?? false,
      firebaseAdminAuthErrorCode: report?.authErrorCode ?? null,
      firebaseAdminRtdbErrorCode: report?.rtdbErrorCode ?? null,
      firebaseAdminCheckedAt: report?.checkedAt ?? null,
      missingSmtpKeys: emailStatus.missingKeys,
    });
  });

  /**
   * Protected diagnostic route: Super Admin can trigger a live read-only check of
   * Firebase Admin SDK initialization and IAM permissions (Auth + RTDB).
   * Never returns credentials, private keys, or user records.
   */
  app.get('/api/auth/admin/verify', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      if (caller.role !== 'super_admin') {
        return sendError(res, 403, 'শুধুমাত্র সুপার এডমিন এই যাচাইকরণ দেখতে পারবেন।');
      }
      const report = await verifyFirebaseAdminConnection();
      return res.json({ ok: true, report });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'Firebase Admin যাচাই করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  /**
   * Authenticated image proxy for PDF generation: safely fetches external school logos
   * and student photos server-side (SSRF-guarded, image MIME only, 5MB cap) so html-to-image
   * can inline them as data URLs without CORS canvas tainting.
   */
  app.get('/api/image-proxy', async (req, res) => {
    try {
      await verifyCallerToken(req.headers.authorization);
      const rawUrl = String(req.query?.url || '').trim();
      if (!rawUrl) {
        return sendError(res, 400, 'ছবির URL প্রয়োজন।');
      }
      const result = await fetchExternalImageSafely(rawUrl);
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      // Prevent any active script execution if an SVG is ever opened directly
      if (result.contentType.includes('svg')) {
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      }
      return res.status(200).send(result.buffer);
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 400;
      const message = err instanceof Error ? err.message : 'ছবি লোড করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  /**
   * Protected route: Super Admin creates a platform user directly with email + password
   * (no OTP sent). Never stores plain-text passwords in RTDB.
   */
  app.post('/api/admin/users', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      if (caller.role !== 'super_admin') {
        return sendError(res, 403, 'শুধুমাত্র সুপার এডমিন নতুন ব্যবহারকারী তৈরি করতে পারবেন।');
      }

      const email = normalizeEmail(req.body?.email);
      const name = String(req.body?.name || '').trim();
      const targetRole = String(req.body?.role || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const confirmPassword = String(req.body?.confirmPassword || '');
      const institutionId = req.body?.institutionId ? String(req.body.institutionId).trim() : undefined;
      const institutionName = req.body?.institutionName ? String(req.body.institutionName).trim() : undefined;

      if (!isValidEmail(email)) {
        return sendError(res, 400, 'সঠিক ইমেইল ঠিকানা দিন।');
      }
      if (!name || name.length < 2) {
        return sendError(res, 400, 'ব্যবহারকারীর পূর্ণ নাম লিখুন।');
      }
      if (!VALID_ROLES.has(targetRole)) {
        return sendError(res, 400, 'ব্যবহারকারীর ভূমিকা সঠিক নয়।');
      }
      if (password !== confirmPassword) {
        return sendError(res, 400, 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      }
      const strength = validatePasswordStrength(password);
      if (!strength.ok) {
        return sendError(res, 400, strength.message, { code: 'WEAK_PASSWORD' });
      }

      const { auth, db } = getFirebaseAdmin();
      const existingAuthUser = await lookupAuthUserByEmail(email);
      if (existingAuthUser) {
        return sendError(
          res,
          409,
          'এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে ভিন্ন ইমেইল ব্যবহার করুন।'
        );
      }

      const nowIso = new Date().toISOString();
      const userRecord = await auth.createUser({
        email,
        password,
        displayName: name,
        emailVerified: true,
      });

      const passwordHash = await hashPassword(password);
      const userProfile = {
        uid: userRecord.uid,
        email,
        name,
        role: targetRole,
        status: 'Active',
        emailVerified: true,
        ...(institutionId ? { institutionId } : {}),
        ...(institutionName ? { institutionName } : {}),
        createdAt: nowIso,
        createdBy: caller.email,
      };

      try {
        await db.ref().update({
          [`server_auth_credentials/${userRecord.uid}`]: {
            passwordHash,
            algorithm: 'scrypt',
            updatedAt: nowIso,
            updatedBy: caller.email,
          },
          [`users/${userRecord.uid}`]: userProfile,
        });
      } catch (dbErr) {
        await auth.deleteUser(userRecord.uid).catch(() => {});
        throw dbErr;
      }

      return res.status(201).json({
        ok: true,
        user: {
          uid: userRecord.uid,
          email,
          name,
          role: targetRole,
          status: 'Active',
        },
        message: `${name} (${email}) এর অ্যাকাউন্ট সরাসরি পাসওয়ার্ডসহ তৈরি ও সক্রিয় করা হয়েছে।`,
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'নতুন ব্যবহারকারী তৈরি করতে সমস্যা হয়েছে।';
      return sendError(res, status, message);
    }
  });

  /**
   * Protected route: Super Admin (any role) or Principal (own institution teacher/student/guardian)
   * manually marks a user's email verified/unverified in Firebase Auth + RTDB.
   */
  app.post('/api/auth/admin/verify-email', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      const targetUid = String(req.body?.uid || '').trim();
      const verified = req.body?.verified !== false;
      if (!targetUid) {
        return sendError(res, 400, 'ব্যবহারকারীর UID পাওয়া যায়নি।');
      }

      const { auth, db } = getFirebaseAdmin();
      const targetSnap = await db.ref(`users/${targetUid}`).get();
      if (!targetSnap.exists()) {
        return sendError(res, 404, 'ব্যবহারকারীর প্রোফাইল ডাটাবেসে পাওয়া যায়নি।');
      }
      const targetProfile = targetSnap.val() as Record<string, unknown>;
      const targetRole = String(targetProfile.role || '').toLowerCase();
      const targetInst = targetProfile.institutionId ? String(targetProfile.institutionId) : undefined;

      if (caller.role === 'super_admin') {
        // Allowed for any role
      } else if (caller.role === 'principal' || caller.role === 'secretary') {
        if (!['teacher', 'student', 'guardian'].includes(targetRole)) {
          return sendError(res, 403, 'শুধুমাত্র শিক্ষক, শিক্ষার্থী বা অভিভাবকের ইমেইল যাচাই করা যাবে।');
        }
        if (!caller.institutionId || targetInst !== caller.institutionId) {
          return sendError(res, 403, 'অন্য প্রতিষ্ঠানের ব্যবহারকারীর ইমেইল যাচাই করার অনুমতি নেই।');
        }
      } else {
        return sendError(res, 403, 'ইমেইল যাচাই পরিবর্তনের অনুমতি আপনার নেই।');
      }

      const nowIso = new Date().toISOString();
      await auth.updateUser(targetUid, { emailVerified: verified });
      const updates: Record<string, unknown> = {
        emailVerified: verified,
        verificationMethod: verified ? 'manual' : null,
        verifiedBy: verified ? caller.email : null,
        verifiedAt: verified ? nowIso : null,
      };
      if (verified && targetProfile.status === 'PendingVerification') {
        updates.status = 'Active';
      }
      await db.ref(`users/${targetUid}`).update(updates);

      return res.json({
        ok: true,
        emailVerified: verified,
        message: verified
          ? 'ব্যবহারকারীর ইমেইল ম্যানুয়ালি যাচাই সম্পন্ন হয়েছে।'
          : 'ব্যবহারকারীর ইমেইল যাচাইকরণ বাতিল করা হয়েছে।',
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'ইমেইল যাচাই আপডেট করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  /**
   * Protected route: Super Admin (any role) or Principal (own institution teacher/student/guardian)
   * sets a new strong password for a user without ever storing plain-text passwords in RTDB.
   */
  app.post('/api/auth/admin/reset-password', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      const targetUid = String(req.body?.uid || '').trim();
      const targetEmail = normalizeEmail(req.body?.email);
      const password = String(req.body?.password || '');
      const confirmPassword = String(req.body?.confirmPassword || '');

      if (password !== confirmPassword) {
        return sendError(res, 400, 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      }
      const strength = validatePasswordStrength(password);
      if (!strength.ok) {
        return sendError(res, 400, strength.message, { code: 'WEAK_PASSWORD' });
      }

      const { auth, db } = getFirebaseAdmin();
      let resolvedUid = targetUid;
      if (!resolvedUid && isValidEmail(targetEmail)) {
        const found = await lookupAuthUserByEmail(targetEmail);
        if (found) resolvedUid = found.uid;
      }
      if (!resolvedUid) {
        return sendError(res, 404, 'এই ব্যবহারকারীর Firebase অ্যাকাউন্ট পাওয়া যায়নি।');
      }

      const targetSnap = await db.ref(`users/${resolvedUid}`).get();
      if (!targetSnap.exists()) {
        return sendError(res, 404, 'ব্যবহারকারীর প্রোফাইল ডাটাবেসে পাওয়া যায়নি।');
      }
      const targetProfile = targetSnap.val() as Record<string, unknown>;
      const targetRole = String(targetProfile.role || '').toLowerCase();
      const targetInst = targetProfile.institutionId ? String(targetProfile.institutionId) : undefined;

      if (caller.role === 'super_admin') {
        // Allowed for any role
      } else if (caller.role === 'principal') {
        if (!['teacher', 'student', 'guardian', 'secretary'].includes(targetRole)) {
          return sendError(res, 403, 'অধ্যক্ষ শুধুমাত্র সেক্রেটারি, শিক্ষক, শিক্ষার্থী বা অভিভাবকের পাসওয়ার্ড পরিবর্তন করতে পারবেন।');
        }
        if (!caller.institutionId || targetInst !== caller.institutionId) {
          return sendError(res, 403, 'অন্য প্রতিষ্ঠানের ব্যবহারকারীর পাসওয়ার্ড পরিবর্তনের অনুমতি নেই।');
        }
      } else if (caller.role === 'secretary') {
        if (!['teacher', 'student', 'guardian'].includes(targetRole)) {
          return sendError(res, 403, 'সেক্রেটারি অধ্যক্ষ বা অন্য সেক্রেটারির পাসওয়ার্ড পরিবর্তন করতে পারবেন না।');
        }
        if (!caller.institutionId || targetInst !== caller.institutionId) {
          return sendError(res, 403, 'অন্য প্রতিষ্ঠানের ব্যবহারকারীর পাসওয়ার্ড পরিবর্তনের অনুমতি নেই।');
        }
      } else {
        return sendError(res, 403, 'পাসওয়ার্ড পরিবর্তনের অনুমতি আপনার নেই।');
      }

      const passwordHash = await hashPassword(password);
      const nowIso = new Date().toISOString();

      await auth.updateUser(resolvedUid, { password });
      await db.ref(`server_auth_credentials/${resolvedUid}`).set({
        passwordHash,
        algorithm: 'scrypt',
        updatedAt: nowIso,
        updatedBy: caller.email,
      });
      await db.ref(`users/${resolvedUid}`).update({
        passwordUpdatedAt: nowIso,
      });

      return res.json({
        ok: true,
        message: 'নতুন পাসওয়ার্ড নিরাপদে আপডেট করা হয়েছে।',
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'পাসওয়ার্ড পরিবর্তন করতে সমস্যা হয়েছে।';
      return sendError(res, status, message);
    }
  });

  /* ───────────── Principal-only Secretary Management APIs ───────────── */
  const VALID_SECRETARY_STATUSES = new Set(['Pending', 'Active', 'Blocked', 'Disabled', 'Denied']);
  const sanitizeInstKey = (raw: string) =>
    raw.trim().replace(/[.#$[\]/\s]+/g, '_') || 'default_institution';
  const isSafeHttpUrl = (raw: string): boolean => {
    try {
      const u = new URL(raw);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  };
  const writePrincipalSecretaryAudit = async (
    db: ReturnType<typeof getFirebaseAdmin>['db'],
    institutionId: string,
    caller: { uid: string; email: string },
    action: string,
    detail: string
  ) => {
    const instKey = sanitizeInstKey(institutionId);
    const id = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowLabel = new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }) + ' · আজ';
    await db.ref(`institutions_data/${instKey}/auditLogs/${id}`).set({
      id,
      timestamp: nowLabel,
      actor: caller.email,
      actorUid: caller.uid,
      actorRoleLabel: 'অধ্যক্ষ',
      role: 'principal',
      scope: 'institution',
      action,
      category: 'ব্যবহারকারী',
      detail,
      ipAddress: 'Web App',
      device: 'Web Browser',
    });
  };

  app.post('/api/secretaries', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      if (caller.role !== 'principal') {
        return sendError(res, 403, 'শুধুমাত্র অধ্যক্ষ সেক্রেটারি অ্যাকাউন্ট তৈরি করতে পারবেন।');
      }
      if (!caller.institutionId) {
        return sendError(res, 400, 'অধ্যক্ষের প্রতিষ্ঠানের তথ্য পাওয়া যায়নি।');
      }

      const name = String(req.body?.name || '').trim();
      const email = normalizeEmail(req.body?.email);
      const phone = String(req.body?.phone || '').trim();
      const photoUrl = String(req.body?.photoUrl || '').trim();
      const password = String(req.body?.password || '');
      const confirmPassword = String(req.body?.confirmPassword || '');
      const initialStatusRaw = String(req.body?.status || 'Active').trim();
      const initialStatus = initialStatusRaw === 'Pending' ? 'Pending' : 'Active';

      if (!name || name.length < 2) {
        return sendError(res, 400, 'সেক্রেটারির পূর্ণ নাম লিখুন।');
      }
      if (!isValidEmail(email)) {
        return sendError(res, 400, 'সঠিক ইমেইল ঠিকানা দিন।');
      }
      if (!phone || phone.length < 7) {
        return sendError(res, 400, 'সঠিক মোবাইল নম্বর দিন।');
      }
      if (photoUrl && !isSafeHttpUrl(photoUrl)) {
        return sendError(res, 400, 'ছবির জন্য বৈধ http:// বা https:// Image URL দিন।');
      }
      if (password !== confirmPassword) {
        return sendError(res, 400, 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      }
      const strength = validatePasswordStrength(password);
      if (!strength.ok) {
        return sendError(res, 400, strength.message, { code: 'WEAK_PASSWORD' });
      }

      const { auth, db } = getFirebaseAdmin();
      const existing = await lookupAuthUserByEmail(email);
      if (existing) {
        return sendError(res, 409, 'এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে।');
      }

      const callerSnap = await db.ref(`users/${caller.uid}`).get();
      const callerProfile = (callerSnap.val() || {}) as Record<string, unknown>;
      const institutionName = String(callerProfile.institutionName || '').trim();

      const nowIso = new Date().toISOString();
      const userRecord = await auth.createUser({
        email,
        password,
        displayName: name,
        disabled: initialStatus !== 'Active',
      });

      const passwordHash = await hashPassword(password);
      const instKey = sanitizeInstKey(caller.institutionId);

      const userProfile = {
        uid: userRecord.uid,
        email,
        name,
        phone,
        role: 'secretary',
        status: initialStatus,
        institutionId: caller.institutionId,
        ...(institutionName ? { institutionName } : {}),
        ...(photoUrl ? { photoUrl } : {}),
        createdByPrincipalUid: caller.uid,
        createdAt: nowIso,
      };

      const secretaryRecord = {
        id: userRecord.uid,
        uid: userRecord.uid,
        name,
        email,
        phone,
        ...(photoUrl ? { photoUrl } : {}),
        status: initialStatus,
        institutionId: caller.institutionId,
        createdByPrincipalUid: caller.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await db.ref().update({
        [`server_auth_credentials/${userRecord.uid}`]: {
          passwordHash,
          algorithm: 'scrypt',
          updatedAt: nowIso,
          updatedBy: caller.email,
        },
        [`users/${userRecord.uid}`]: userProfile,
        [`institutions_data/${instKey}/secretaries/${userRecord.uid}`]: secretaryRecord,
      });

      await writePrincipalSecretaryAudit(
        db,
        caller.institutionId,
        caller,
        'নতুন সেক্রেটারি অ্যাকাউন্ট তৈরি',
        `${name} (${email}) — অবস্থা: ${initialStatus}`
      );

      return res.status(201).json({
        ok: true,
        secretary: secretaryRecord,
        message: 'নতুন সেক্রেটারি অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে।',
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'সেক্রেটারি তৈরি করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  app.patch('/api/secretaries/:uid/status', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      if (caller.role !== 'principal') {
        return sendError(res, 403, 'শুধুমাত্র অধ্যক্ষ সেক্রেটারির অবস্থা পরিবর্তন করতে পারবেন।');
      }
      if (!caller.institutionId) {
        return sendError(res, 400, 'অধ্যক্ষের প্রতিষ্ঠানের তথ্য পাওয়া যায়নি।');
      }

      const targetUid = String(req.params.uid || '').trim();
      const nextStatus = String(req.body?.status || '').trim();
      if (!targetUid || !VALID_SECRETARY_STATUSES.has(nextStatus)) {
        return sendError(res, 400, 'বৈধ সেক্রেটারি UID এবং অবস্থা নির্বাচন করুন।');
      }
      if (targetUid === caller.uid) {
        return sendError(res, 403, 'অধ্যক্ষ নিজের অ্যাকাউন্ট পরিবর্তন করতে পারবেন না।');
      }

      const { auth, db } = getFirebaseAdmin();
      const targetSnap = await db.ref(`users/${targetUid}`).get();
      if (!targetSnap.exists()) {
        return sendError(res, 404, 'সেক্রেটারি অ্যাকাউন্টটি পাওয়া যায়নি।');
      }
      const target = targetSnap.val() as Record<string, unknown>;
      if (String(target.role || '').toLowerCase() !== 'secretary') {
        return sendError(res, 403, 'শুধুমাত্র সেক্রেটারি অ্যাকাউন্টের অবস্থা এখান থেকে পরিবর্তন করা যাবে।');
      }
      if (String(target.institutionId || '') !== caller.institutionId) {
        return sendError(res, 403, 'অন্য প্রতিষ্ঠানের সেক্রেটারি পরিবর্তন করার অনুমতি নেই।');
      }

      const shouldDisableAuth = nextStatus !== 'Active';
      await auth.updateUser(targetUid, { disabled: shouldDisableAuth });
      if (shouldDisableAuth) {
        await auth.revokeRefreshTokens(targetUid);
      }

      const nowIso = new Date().toISOString();
      const instKey = sanitizeInstKey(caller.institutionId);
      await db.ref().update({
        [`users/${targetUid}/status`]: nextStatus,
        [`users/${targetUid}/statusUpdatedAt`]: nowIso,
        [`users/${targetUid}/statusUpdatedBy`]: caller.email,
        [`institutions_data/${instKey}/secretaries/${targetUid}/status`]: nextStatus,
        [`institutions_data/${instKey}/secretaries/${targetUid}/updatedAt`]: nowIso,
      });

      await writePrincipalSecretaryAudit(
        db,
        caller.institutionId,
        caller,
        'সেক্রেটারির অবস্থা পরিবর্তন',
        `${String(target.name || target.email || targetUid)} → ${nextStatus}`
      );

      return res.json({
        ok: true,
        status: nextStatus,
        message:
          nextStatus === 'Active'
            ? 'সেক্রেটারি অ্যাকাউন্টটি পুনরায় সক্রিয় করা হয়েছে।'
            : `সেক্রেটারির অবস্থা "${nextStatus}" করা হয়েছে এবং চলমান সেশন বাতিল করা হয়েছে।`,
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'অবস্থা আপডেট করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  app.delete('/api/secretaries/:uid', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      if (caller.role !== 'principal') {
        return sendError(res, 403, 'শুধুমাত্র অধ্যক্ষ সেক্রেটারি অ্যাকাউন্ট অপসারণ করতে পারবেন।');
      }
      if (!caller.institutionId) {
        return sendError(res, 400, 'অধ্যক্ষের প্রতিষ্ঠানের তথ্য পাওয়া যায়নি।');
      }

      const targetUid = String(req.params.uid || '').trim();
      if (!targetUid || targetUid === caller.uid) {
        return sendError(res, 403, 'অবৈধ অনুরোধ।');
      }

      const { auth, db } = getFirebaseAdmin();
      const targetSnap = await db.ref(`users/${targetUid}`).get();
      if (!targetSnap.exists()) {
        return sendError(res, 404, 'সেক্রেটারি অ্যাকাউন্টটি পাওয়া যায়নি।');
      }
      const target = targetSnap.val() as Record<string, unknown>;
      if (String(target.role || '').toLowerCase() !== 'secretary') {
        return sendError(res, 403, 'শুধুমাত্র সেক্রেটারি অ্যাকাউন্ট অপসারণ করা যাবে।');
      }
      if (String(target.institutionId || '') !== caller.institutionId) {
        return sendError(res, 403, 'অন্য প্রতিষ্ঠানের সেক্রেটারি অপসারণ করার অনুমতি নেই।');
      }

      await auth.revokeRefreshTokens(targetUid).catch(() => {});
      await auth.deleteUser(targetUid).catch(() => {});

      const instKey = sanitizeInstKey(caller.institutionId);
      await db.ref().update({
        [`users/${targetUid}`]: null,
        [`server_auth_credentials/${targetUid}`]: null,
        [`institutions_data/${instKey}/secretaries/${targetUid}`]: null,
      });

      await writePrincipalSecretaryAudit(
        db,
        caller.institutionId,
        caller,
        'সেক্রেটারি অ্যাকাউন্ট স্থায়ীভাবে অপসারণ',
        `${String(target.name || target.email || targetUid)} (${String(target.email || '')})`
      );

      return res.json({
        ok: true,
        message: 'সেক্রেটারি অ্যাকাউন্ট স্থায়ীভাবে অপসারণ করা হয়েছে।',
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'সেক্রেটারি অপসারণ করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  /**
   * Protected route: Principal or active Secretary creates a Teacher account directly
   * with email + password (no OTP sent). Never stores plain-text passwords in RTDB.
   */
  app.post('/api/teachers', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      if (caller.role !== 'principal' && caller.role !== 'secretary') {
        return sendError(res, 403, 'শুধুমাত্র অধ্যক্ষ বা সেক্রেটারি শিক্ষক অ্যাকাউন্ট তৈরি করতে পারবেন।');
      }
      if (!caller.institutionId) {
        return sendError(res, 400, 'প্রতিষ্ঠানের তথ্য পাওয়া যায়নি।');
      }

      const name = String(req.body?.name || '').trim();
      const email = normalizeEmail(req.body?.email);
      const phone = String(req.body?.phone || '').trim();
      const designation = String(req.body?.designation || 'সহকারী শিক্ষক').trim();
      const department = String(req.body?.department || 'সাধারণ').trim();
      const qualification = String(req.body?.qualification || '').trim();
      const photoUrl = String(req.body?.photoUrl || '').trim();
      const academicYear = String(req.body?.academicYear || '').trim();
      const recordId = String(req.body?.id || `tch-${Date.now()}`).trim();
      const teacherCode = String(req.body?.teacherId || '').trim();
      const password = String(req.body?.password || '');
      const confirmPassword = String(req.body?.confirmPassword || '');

      if (name.length < 2) {
        return sendError(res, 400, 'শিক্ষকের পূর্ণ নাম লিখুন।');
      }
      if (!phone || phone.length < 7) {
        return sendError(res, 400, 'শিক্ষকের মোবাইল নম্বর দিন।');
      }
      if (!isValidEmail(email)) {
        return sendError(res, 400, 'সঠিক ইমেইল ঠিকানা লিখুন।');
      }
      if (photoUrl && !isSafeHttpUrl(photoUrl)) {
        return sendError(res, 400, 'শিক্ষকের ছবির জন্য বৈধ http:// বা https:// Image URL দিন।');
      }
      if (password !== confirmPassword) {
        return sendError(res, 400, 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      }
      const strength = validatePasswordStrength(password);
      if (!strength.ok) {
        return sendError(res, 400, strength.message, { code: 'WEAK_PASSWORD' });
      }

      const { auth, db } = getFirebaseAdmin();
      const existing = await lookupAuthUserByEmail(email);
      if (existing) {
        return sendError(
          res,
          409,
          'এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে ভিন্ন ইমেইল ব্যবহার করুন।'
        );
      }

      const callerSnap = await db.ref(`users/${caller.uid}`).get();
      const callerProfile = (callerSnap.val() || {}) as Record<string, unknown>;
      const institutionName = String(callerProfile.institutionName || '').trim();
      const actorRoleLabel = caller.role === 'secretary' ? 'সেক্রেটারি' : 'অধ্যক্ষ';

      const instKey = sanitizeInstKey(caller.institutionId);
      const teachersSnap = await db.ref(`institutions_data/${instKey}/teachers`).get();
      const existingCount = teachersSnap.exists()
        ? Object.keys(teachersSnap.val() as Record<string, unknown>).length
        : 0;
      const finalTeacherCode = teacherCode || `TCH-${205 + existingCount}`;

      const nowIso = new Date().toISOString();
      const userRecord = await auth.createUser({
        email,
        password,
        displayName: name,
      });

      const passwordHash = await hashPassword(password);
      const teacherRecord = {
        id: recordId,
        uid: userRecord.uid,
        teacherId: finalTeacherCode,
        name,
        designation,
        department,
        qualification,
        phone,
        email,
        ...(photoUrl ? { photoUrl } : {}),
        ...(academicYear ? { academicYear } : {}),
        assignments: [],
        accountStatus: 'Active',
      };

      const userProfile = {
        uid: userRecord.uid,
        email,
        name,
        phone,
        role: 'teacher',
        status: 'Active',
        institutionId: caller.institutionId,
        ...(institutionName ? { institutionName } : {}),
        ...(photoUrl ? { photoUrl } : {}),
        teacherId: finalTeacherCode,
        createdAt: nowIso,
      };

      const auditId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nowLabel = new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }) + ' · আজ';

      try {
        await db.ref().update({
          [`server_auth_credentials/${userRecord.uid}`]: {
            passwordHash,
            algorithm: 'scrypt',
            updatedAt: nowIso,
            updatedBy: caller.email,
          },
          [`users/${userRecord.uid}`]: userProfile,
          [`institutions_data/${instKey}/teachers/${recordId}`]: teacherRecord,
          [`institutions_data/${instKey}/auditLogs/${auditId}`]: {
            id: auditId,
            timestamp: nowLabel,
            actor: String(callerProfile.name || caller.email),
            actorUid: caller.uid,
            actorRoleLabel,
            role: 'principal',
            scope: 'institution',
            action: 'নতুন শিক্ষক অ্যাকাউন্ট তৈরি',
            category: 'ব্যবহারকারী',
            detail: `${name} (${email}, ${department}) — সরাসরি পাসওয়ার্ডসহ সক্রিয় অ্যাকাউন্ট তৈরি করা হয়েছে।`,
            ipAddress: 'Web App',
            device: 'Web Browser',
            ...(academicYear ? { academicYear } : {}),
          },
        });
      } catch (dbErr) {
        await auth.deleteUser(userRecord.uid).catch(() => {});
        throw dbErr;
      }

      return res.status(201).json({
        ok: true,
        teacher: teacherRecord,
        message: `${name} এর শিক্ষক অ্যাকাউন্ট সফলভাবে তৈরি ও সক্রিয় করা হয়েছে।`,
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'শিক্ষক অ্যাকাউন্ট তৈরি করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  /**
   * Protected route: Principal or active Secretary admits a Student AND creates a
   * separate Firebase Auth account immediately with email + password (no OTP sent,
   * never signs out the caller). Never stores plain-text passwords in RTDB.
   */
  app.post('/api/students', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      if (caller.role !== 'principal' && caller.role !== 'secretary') {
        return sendError(res, 403, 'শুধুমাত্র অধ্যক্ষ বা সেক্রেটারি শিক্ষার্থী ভর্তি ও অ্যাকাউন্ট তৈরি করতে পারবেন।');
      }
      if (!caller.institutionId) {
        return sendError(res, 400, 'প্রতিষ্ঠানের তথ্য পাওয়া যায়নি।');
      }

      const name = String(req.body?.name || '').trim();
      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password || '');
      const confirmPassword = String(req.body?.confirmPassword || '');
      const className = String(req.body?.className || '').trim();
      const section = String(req.body?.section || '').trim();
      const group = String(req.body?.group || 'সাধারণ').trim();
      const roll = Number(req.body?.roll) || 1;
      const session = String(req.body?.session || req.body?.academicYear || '').trim();
      const academicYear = String(req.body?.academicYear || session || '').trim();
      const fatherName = String(req.body?.fatherName || '').trim();
      const motherName = String(req.body?.motherName || '').trim();
      const guardianName = String(req.body?.guardianName || fatherName || '').trim();
      const guardianPhone = String(req.body?.guardianPhone || '').trim();
      const address = String(req.body?.address || '').trim();
      const fourthSubject = String(req.body?.fourthSubject || '').trim();
      const dob = String(req.body?.dob || '').trim();
      const gender = String(req.body?.gender || 'ছাত্র').trim();
      const bloodGroup = String(req.body?.bloodGroup || '').trim();
      const previousSchool = String(req.body?.previousSchool || '').trim();
      const photoUrl = String(req.body?.photoUrl || '').trim();
      const recordId = String(req.body?.id || `std-${Date.now()}`).trim();
      const requestedStudentId = String(req.body?.studentId || '').trim();

      if (name.length < 2) {
        return sendError(res, 400, 'শিক্ষার্থীর পূর্ণ নাম লিখুন।');
      }
      if (!guardianPhone || guardianPhone.length < 7) {
        return sendError(res, 400, 'অভিভাবকের মোবাইল নম্বর দিন।');
      }
      if (!isValidEmail(email)) {
        return sendError(res, 400, 'শিক্ষার্থীর জন্য সঠিক ইমেইল ঠিকানা লিখুন।');
      }
      if (photoUrl && !isSafeHttpUrl(photoUrl) && !photoUrl.startsWith('data:image/')) {
        return sendError(res, 400, 'শিক্ষার্থীর ছবির জন্য বৈধ http:// বা https:// Image URL দিন অথবা ছবি আপলোড করুন।');
      }
      if (password !== confirmPassword) {
        return sendError(res, 400, 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      }
      const strength = validatePasswordStrength(password);
      if (!strength.ok) {
        return sendError(res, 400, strength.message, { code: 'WEAK_PASSWORD' });
      }

      const { auth, db } = getFirebaseAdmin();
      const existing = await lookupAuthUserByEmail(email);
      if (existing) {
        return sendError(
          res,
          409,
          'এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে ভিন্ন ইমেইল ব্যবহার করুন।'
        );
      }

      const callerSnap = await db.ref(`users/${caller.uid}`).get();
      const callerProfile = (callerSnap.val() || {}) as Record<string, unknown>;
      const institutionName = String(callerProfile.institutionName || '').trim();
      const actorRoleLabel = caller.role === 'secretary' ? 'সেক্রেটারি' : 'অধ্যক্ষ';

      const instKey = sanitizeInstKey(caller.institutionId);
      const studentsSnap = await db.ref(`institutions_data/${instKey}/students`).get();
      const existingCount = studentsSnap.exists()
        ? Object.keys(studentsSnap.val() as Record<string, unknown>).length
        : 0;
      const yearEng = normalizeDigitsServer(academicYear || '2026').replace(/[^\d]/g, '') || '2026';
      const finalStudentId = requestedStudentId || `STU-${yearEng}-${901 + existingCount}`;

      const nowIso = new Date().toISOString();
      const userRecord = await auth.createUser({
        email,
        password,
        displayName: name,
        emailVerified: true,
      });

      const passwordHash = await hashPassword(password);
      const studentRecord = {
        id: recordId,
        uid: userRecord.uid,
        studentId: finalStudentId,
        name,
        roll,
        className,
        section,
        group,
        session: session || academicYear,
        academicYear: academicYear || session,
        dob,
        gender,
        fatherName,
        motherName,
        guardianName,
        guardianPhone,
        address,
        previousSchool,
        email,
        status: 'Active',
        attendanceRate: 100,
        accountStatus: 'Active',
        emailVerified: true,
        ...(fourthSubject ? { fourthSubject } : {}),
        ...(bloodGroup ? { bloodGroup } : {}),
        ...(photoUrl ? { photoUrl } : {}),
      };

      const userProfile = {
        uid: userRecord.uid,
        email,
        name,
        phone: guardianPhone,
        role: 'student',
        status: 'Active',
        emailVerified: true,
        institutionId: caller.institutionId,
        ...(institutionName ? { institutionName } : {}),
        ...(photoUrl && isSafeHttpUrl(photoUrl) ? { photoUrl } : {}),
        studentId: finalStudentId,
        createdAt: nowIso,
      };

      const auditId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nowLabel = new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }) + ' · আজ';

      try {
        await db.ref().update({
          [`server_auth_credentials/${userRecord.uid}`]: {
            passwordHash,
            algorithm: 'scrypt',
            updatedAt: nowIso,
            updatedBy: caller.email,
          },
          [`users/${userRecord.uid}`]: userProfile,
          [`institutions_data/${instKey}/students/${recordId}`]: studentRecord,
          [`institutions_data/${instKey}/auditLogs/${auditId}`]: {
            id: auditId,
            timestamp: nowLabel,
            actor: String(callerProfile.name || caller.email),
            actorUid: caller.uid,
            actorRoleLabel,
            role: 'principal',
            scope: 'institution',
            action: 'নতুন শিক্ষার্থী ভর্তি ও অ্যাকাউন্ট তৈরি',
            category: 'ব্যবহারকারী',
            detail: `${name} (${finalStudentId}, ${email}) — ${className} শ্রেণি · শাখা ${section}, রোল ${roll}। সরাসরি পাসওয়ার্ডসহ সক্রিয় অ্যাকাউন্ট তৈরি করা হয়েছে।`,
            ipAddress: 'Web App',
            device: 'Web Browser',
            ...(academicYear ? { academicYear } : {}),
          },
        });
      } catch (dbErr) {
        await auth.deleteUser(userRecord.uid).catch(() => {});
        throw dbErr;
      }

      return res.status(201).json({
        ok: true,
        student: studentRecord,
        message: `${name} (${finalStudentId}) সফলভাবে ভর্তি হয়েছেন এবং শিক্ষার্থী অ্যাকাউন্ট সক্রিয় করা হয়েছে।`,
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'শিক্ষার্থী ভর্তি ও অ্যাকাউন্ট তৈরি করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  /* ───────────── Institution Registration & Password-Based Approval APIs ───────────── */
  const registerRateMap = new Map<string, number[]>();
  const checkRegisterRateLimit = (ip: string): boolean => {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const recent = (registerRateMap.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= 10) {
      registerRateMap.set(ip, recent);
      return false;
    }
    recent.push(now);
    registerRateMap.set(ip, recent);
    return true;
  };
  const normalizeDigitsServer = (raw: string): string => {
    const bn = '০১২৩৪৫৬৭৮৯';
    return raw.replace(/[০-৯]/g, (d) => String(bn.indexOf(d)));
  };

  /**
   * Public route: Save a pending school registration with an encrypted principal password.
   * NEVER creates a Firebase Auth account or writes plaintext passwords to RTDB.
   * Principal account is created ONLY when Super Admin approves the application.
   */
  app.post('/api/institutions/register', async (req, res) => {
    try {
      if (!checkRegisterRateLimit(getClientIp(req))) {
        return sendError(res, 429, 'অতিরিক্ত আবেদন জমা দেওয়া হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।');
      }

      const institutionName = String(req.body?.institutionName || '').trim();
      const institutionType = String(req.body?.institutionType || 'স্কুল').trim();
      const rawEiin = String(req.body?.eiin || '').trim();
      const normalizedEiin = normalizeDigitsServer(rawEiin);
      const address = String(req.body?.address || '').trim();
      const division = String(req.body?.division || '').trim();
      const district = String(req.body?.district || '').trim();
      const upazila = String(req.body?.upazila || '').trim();
      const location = String(req.body?.location || '').trim();
      const logoUrl = String(req.body?.logoUrl || '').trim();
      const rawStudentCount = String(req.body?.studentCount || '').trim();
      const parsedStudentCount = Number.parseInt(
        normalizeDigitsServer(rawStudentCount).replace(/[^\d]/g, ''),
        10
      );
      const studentCount = Number.isFinite(parsedStudentCount) && parsedStudentCount > 0 ? parsedStudentCount : 0;
      const designation = String(req.body?.designation || 'অধ্যক্ষ / প্রধান শিক্ষক').trim();
      const principalName = String(req.body?.principalName || '').trim();
      const rawPhone = String(req.body?.principalPhone || '').trim();
      const normalizedPhone = normalizeDigitsServer(rawPhone).replace(/[\s-]/g, '');
      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password || '');
      const confirmPassword = String(req.body?.confirmPassword || '');

      if (institutionName.length < 3) {
        return sendError(res, 400, 'প্রতিষ্ঠানের পূর্ণ নাম লিখুন।');
      }
      if (!/^\d{6}$/.test(normalizedEiin)) {
        return sendError(res, 400, 'সঠিক ৬ সংখ্যার EIIN নম্বর দিন।');
      }
      if (!division || !district || upazila.length < 2 || location.length < 2) {
        return sendError(res, 400, 'বিভাগ, জেলা, উপজেলা ও স্থানের নাম সঠিকভাবে দিন।');
      }
      if (logoUrl && !isSafeHttpUrl(logoUrl)) {
        return sendError(res, 400, 'স্কুলের লোগোর জন্য বৈধ http:// বা https:// Image URL দিন।');
      }
      if (principalName.length < 2) {
        return sendError(res, 400, 'প্রধান / দায়িত্বপ্রাপ্ত ব্যক্তির পূর্ণ নাম লিখুন।');
      }
      if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(normalizedPhone)) {
        return sendError(res, 400, 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01711002233)।');
      }
      if (!isValidEmail(email)) {
        return sendError(res, 400, 'সঠিক ইমেইল ঠিকানা লিখুন।');
      }
      if (password !== confirmPassword) {
        return sendError(res, 400, 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
      }
      const strength = validatePasswordStrength(password);
      if (!strength.ok) {
        return sendError(res, 400, strength.message, { code: 'WEAK_PASSWORD' });
      }

      const credKey = resolvePendingCredentialKey();
      if (!credKey) {
        return sendError(res, 503, 'সার্ভারের নিরাপত্তা কনফিগারেশন অসম্পূর্ণ। অনুগ্রহ করে পরে চেষ্টা করুন।');
      }

      const { db } = getFirebaseAdmin();
      const existingAuth = await lookupAuthUserByEmail(email);
      if (existingAuth) {
        return sendError(
          res,
          409,
          'এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে ভিন্ন ইমেইল ব্যবহার করুন।'
        );
      }

      const pendingSnap = await db.ref('pending_institutions').get();
      if (pendingSnap.exists()) {
        const allPending = pendingSnap.val() as Record<string, Record<string, unknown>>;
        const duplicatePending = Object.values(allPending).some(
          (row) => normalizeEmail(String(row?.email || '')) === email
        );
        if (duplicatePending) {
          return sendError(
            res,
            409,
            'এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি নিবন্ধন আবেদন যাচাইয়ের অপেক্ষায় রয়েছে।'
          );
        }
      }

      const newRef = db.ref('pending_institutions').push();
      const firebaseKey = newRef.key;
      if (!firebaseKey) {
        return sendError(res, 500, 'ইউনিক আবেদন আইডি তৈরি করা যায়নি।');
      }

      const nowIso = new Date().toISOString();
      const bnDigits = '০১২৩৪৫৬৭৮৯';
      const registeredAt = nowIso.slice(0, 10).replace(/\d/g, (d) => bnDigits[Number(d)]);
      const institutionId = `INS-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

      const encryptedEnvelope = encryptPendingPassword(password, credKey);
      const pendingRecord = {
        id: firebaseKey,
        institutionId,
        institutionName,
        institutionType,
        eiin: normalizedEiin,
        address: address || `${location}, ${upazila}, ${district}, ${division}`,
        division,
        district,
        upazila,
        location,
        ...(logoUrl ? { logoUrl } : {}),
        studentCount,
        designation,
        principalName,
        principalPhone: normalizedPhone,
        email,
        status: 'Pending',
        hasRegistrationPassword: true,
        createdAt: nowIso,
        registeredAt,
        source: 'firebase',
      };

      await db.ref().update({
        [`pending_institutions/${firebaseKey}`]: pendingRecord,
        [`server_pending_credentials/${firebaseKey}`]: encryptedEnvelope,
      });

      return res.status(201).json({
        ok: true,
        firebaseKey,
        institutionId,
        message: 'নিবন্ধন আবেদন সফলভাবে জমা হয়েছে। অনুমোদনের পর আপনার অধ্যক্ষের অ্যাকাউন্ট তৈরি ও সক্রিয় হবে।',
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'আবেদন জমা দেওয়া যায়নি।';
      return sendError(res, status, message);
    }
  });

  /**
   * Super Admin route: Approve a pending institution WITHOUT sending any OTP.
   * Creates the real Principal account using the encrypted password submitted during
   * school registration (or an optional fallback password for legacy applications).
   */
  app.post('/api/institutions/:key/approve', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      if (caller.role !== 'super_admin') {
        return sendError(res, 403, 'শুধুমাত্র সুপার এডমিন প্রতিষ্ঠান অনুমোদন করতে পারবেন।');
      }

      const firebaseKey = String(req.params.key || '').trim();
      if (!firebaseKey) {
        return sendError(res, 400, 'বৈধ প্রতিষ্ঠান আবেদন আইডি পাওয়া যায়নি।');
      }

      const { auth, db } = getFirebaseAdmin();
      const pendingSnap = await db.ref(`pending_institutions/${firebaseKey}`).get();
      if (!pendingSnap.exists()) {
        return sendError(res, 404, 'অপেক্ষমাণ আবেদনটি ডাটাবেসে পাওয়া যায়নি।');
      }

      const pendingData = pendingSnap.val() as Record<string, unknown>;
      const email = normalizeEmail(String(pendingData.email || ''));
      if (!isValidEmail(email)) {
        return sendError(res, 400, 'এই প্রতিষ্ঠানের আবেদনে সঠিক ইমেইল ঠিকানা পাওয়া যায়নি।');
      }

      const existingAuth = await lookupAuthUserByEmail(email);
      if (existingAuth) {
        return sendError(
          res,
          409,
          'এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট সক্রিয় রয়েছে।'
        );
      }

      const credSnap = await db.ref(`server_pending_credentials/${firebaseKey}`).get();
      let principalPassword = '';
      if (credSnap.exists()) {
        const credKey = resolvePendingCredentialKey();
        if (!credKey) {
          return sendError(res, 503, 'সার্ভারের নিরাপত্তা কনফিগারেশন অসম্পূর্ণ।');
        }
        principalPassword = decryptPendingPassword(
          credSnap.val() as Partial<EncryptedPasswordEnvelope>,
          credKey
        );
      } else {
        const fallbackPw = String(req.body?.password || '');
        const fallbackConfirm = String(req.body?.confirmPassword || '');
        if (!fallbackPw) {
          return sendError(
            res,
            400,
            'এই পুরোনো আবেদনে নিবন্ধনের সময় পাসওয়ার্ড সংরক্ষিত হয়নি। অনুগ্রহ করে অধ্যক্ষের জন্য একটি নতুন পাসওয়ার্ড নির্ধারণ করুন।',
            { code: 'NEEDS_PASSWORD' }
          );
        }
        if (fallbackPw !== fallbackConfirm) {
          return sendError(res, 400, 'পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড একই হতে হবে।');
        }
        const strength = validatePasswordStrength(fallbackPw);
        if (!strength.ok) {
          return sendError(res, 400, strength.message, { code: 'WEAK_PASSWORD' });
        }
        principalPassword = fallbackPw;
      }

      const principalName = String(pendingData.principalName || 'অধ্যক্ষ').trim();
      const institutionId = String(pendingData.institutionId || firebaseKey).trim();
      const institutionName = String(pendingData.institutionName || '').trim();
      const nowIso = new Date().toISOString();

      const userRecord = await auth.createUser({
        email,
        password: principalPassword,
        displayName: principalName,
      });

      const passwordHash = await hashPassword(principalPassword);
      const instKey = sanitizeInstKey(institutionId);

      const { hasRegistrationPassword: _omitFlag, ...cleanPendingData } = pendingData;
      const approvedRecord = {
        ...cleanPendingData,
        id: firebaseKey,
        status: 'Approved',
        approvedAt: nowIso,
        approvedBy: caller.email,
        principalUid: userRecord.uid,
        source: 'firebase',
      };

      const userProfile = {
        uid: userRecord.uid,
        email,
        role: 'principal',
        name: principalName,
        phone: String(pendingData.principalPhone || ''),
        institutionId,
        institutionName,
        status: 'Active',
        createdAt: nowIso,
      };

      try {
        await db.ref().update({
          [`approved_institutions/${firebaseKey}`]: approvedRecord,
          [`users/${userRecord.uid}`]: userProfile,
          [`server_auth_credentials/${userRecord.uid}`]: {
            passwordHash,
            algorithm: 'scrypt',
            updatedAt: nowIso,
            updatedBy: caller.email,
          },
          [`pending_institutions/${firebaseKey}`]: null,
          [`server_pending_credentials/${firebaseKey}`]: null,
          [`institutions_data/${instKey}/settings/schoolName`]: institutionName,
          [`institutions_data/${instKey}/settings/eiin`]: String(pendingData.eiin || ''),
          [`institutions_data/${instKey}/settings/address`]: String(pendingData.address || ''),
          [`institutions_data/${instKey}/settings/phone`]: String(pendingData.principalPhone || ''),
          [`institutions_data/${instKey}/settings/email`]: email,
          ...(pendingData.division
            ? { [`institutions_data/${instKey}/settings/division`]: String(pendingData.division) }
            : {}),
          ...(pendingData.district
            ? { [`institutions_data/${instKey}/settings/district`]: String(pendingData.district) }
            : {}),
          ...(pendingData.upazila
            ? { [`institutions_data/${instKey}/settings/upazila`]: String(pendingData.upazila) }
            : {}),
          ...(pendingData.location
            ? { [`institutions_data/${instKey}/settings/location`]: String(pendingData.location) }
            : {}),
          ...(pendingData.logoUrl
            ? { [`institutions_data/${instKey}/settings/logoUrl`]: String(pendingData.logoUrl) }
            : {}),
        });
      } catch (dbErr) {
        await auth.deleteUser(userRecord.uid).catch(() => {});
        throw dbErr;
      }

      return res.json({
        ok: true,
        principalUid: userRecord.uid,
        email,
        institutionName,
        message: `${institutionName} অনুমোদিত হয়েছে এবং অধ্যক্ষের অ্যাকাউন্ট (${email}) সফলভাবে তৈরি ও সক্রিয় করা হয়েছে।`,
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'প্রতিষ্ঠান অনুমোদন করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  /**
   * Super Admin route: Reject a pending institution and immediately wipe any stored
   * encrypted pending password. NEVER creates a Principal account.
   */
  app.post('/api/institutions/:key/reject', async (req, res) => {
    try {
      const caller = await verifyCallerToken(req.headers.authorization);
      if (caller.role !== 'super_admin') {
        return sendError(res, 403, 'শুধুমাত্র সুপার এডমিন আবেদন প্রত্যাখ্যান করতে পারবেন।');
      }

      const firebaseKey = String(req.params.key || '').trim();
      const reason = String(req.body?.reason || '').trim() || 'তথ্য অসম্পূর্ণ।';
      if (!firebaseKey) {
        return sendError(res, 400, 'বৈধ প্রতিষ্ঠান আবেদন আইডি পাওয়া যায়নি।');
      }

      const { db } = getFirebaseAdmin();
      const pendingSnap = await db.ref(`pending_institutions/${firebaseKey}`).get();
      if (!pendingSnap.exists()) {
        return sendError(res, 404, 'অপেক্ষমাণ আবেদনটি ডাটাবেসে পাওয়া যায়নি।');
      }

      const pendingData = pendingSnap.val() as Record<string, unknown>;
      const nowIso = new Date().toISOString();
      const { hasRegistrationPassword: _omitFlag, ...cleanPendingData } = pendingData;

      const rejectedRecord = {
        ...cleanPendingData,
        id: firebaseKey,
        status: 'Rejected',
        rejectionReason: reason,
        rejectedAt: nowIso,
        rejectedBy: caller.email,
        source: 'firebase',
      };

      await db.ref().update({
        [`rejected_institutions/${firebaseKey}`]: rejectedRecord,
        [`pending_institutions/${firebaseKey}`]: null,
        [`server_pending_credentials/${firebaseKey}`]: null,
      });

      return res.json({
        ok: true,
        message: `${String(pendingData.institutionName || 'প্রতিষ্ঠান')} প্রত্যাখ্যাত হয়েছে এবং কোনো অধ্যক্ষ অ্যাকাউন্ট তৈরি করা হয়নি।`,
      });
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode || 500;
      const message = err instanceof Error ? err.message : 'প্রত্যাখ্যান করা যায়নি।';
      return sendError(res, status, message);
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Academia server listening on http://localhost:${PORT}`);
    void verifyFirebaseAdminConnection()
      .then((report) => {
        console.log(
          `[Firebase Admin] configured=${report.configured} projectMatch=${report.projectIdMatched} initialized=${report.initialized} authOk=${report.authPermissionOk} rtdbOk=${report.rtdbPermissionOk}` +
            (report.errorCode ? ` error=${report.errorCode}` : '') +
            (report.authErrorCode ? ` authError=${report.authErrorCode}` : '') +
            (report.rtdbErrorCode ? ` rtdbError=${report.rtdbErrorCode}` : '')
        );
      })
      .catch(() => {
        console.log('[Firebase Admin] verification check failed unexpectedly');
      });
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
