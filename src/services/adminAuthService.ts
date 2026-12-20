import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { resolveApiUrl } from '../core/apiOrigin';
import { COLLECTIONS } from '../core/constants';
import { auth, db, handleFirestoreError, OperationType } from '../core/firebase';
import { isBootstrappedSuperAdminIdentity } from '../core/superAdminPolicy';
import { AdminAuditLog } from '../models/types';

export interface AdminVerifyResult {
  isAdmin: boolean;
  verifiedBy: 'server' | 'firestore' | 'none';
  uid: string;
  email: string;
}

/**
 * Verifies Super Admin status via the server-side RS256 ID token verifier first,
 * falling back to Firestore /admins/{uid} + verified owner email if running offline/static.
 * Both paths enforce the exact same single source of truth as firestore.rules.
 */
export async function verifySuperAdminStatus(firebaseUser: User | null): Promise<AdminVerifyResult> {
  if (!firebaseUser) {
    return { isAdmin: false, verifiedBy: 'none', uid: '', email: '' };
  }

  const email = (firebaseUser.email || '').trim().toLowerCase();
  const uid = firebaseUser.uid;

  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
  const verifyUrl = resolveApiUrl('/api/admin/verify');
  if (isOnline && verifyUrl) {
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(verifyUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as { isAdmin?: boolean };
        if (data.isAdmin === true) {
          return { isAdmin: true, verifiedBy: 'server', uid, email };
        }
        return { isAdmin: false, verifiedBy: 'server', uid, email };
      }
    } catch {
      // Static GitHub Pages hosting has no Express API; fall through to Firestore verification
    }
  }

  if (isBootstrappedSuperAdminIdentity({ email, emailVerified: firebaseUser.emailVerified })) {
    return { isAdmin: true, verifiedBy: 'firestore', uid, email };
  }

  if (isOnline) {
    try {
      const snap = await getDoc(doc(db, COLLECTIONS.ADMINS, uid));
      if (snap.exists() && snap.data()?.role === 'super_admin') {
        return { isAdmin: true, verifiedBy: 'firestore', uid, email };
      }
    } catch {
      // Non-admin or unreadable
    }
  }

  return { isAdmin: false, verifiedBy: 'none', uid, email };
}

export async function recordAdminAuditLog(params: {
  action: string;
  targetType: AdminAuditLog['targetType'];
  targetId: string;
  summary: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `${COLLECTIONS.ADMIN_AUDIT_LOGS}/${logId}`;
  try {
    await setDoc(doc(db, COLLECTIONS.ADMIN_AUDIT_LOGS, logId), {
      adminUid: user.uid,
      adminEmail: (user.email || '').slice(0, 254),
      action: params.action.trim().slice(0, 80) || 'admin_action',
      targetType: params.targetType,
      targetId: params.targetId.trim().slice(0, 128),
      summary: params.summary.trim().slice(0, 300) || 'Administrative action recorded',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAdminAuditLogs(maxCount = 50): Promise<AdminAuditLog[]> {
  const path = COLLECTIONS.ADMIN_AUDIT_LOGS;
  try {
    const q = query(
      collection(db, COLLECTIONS.ADMIN_AUDIT_LOGS),
      orderBy('createdAt', 'desc'),
      limit(Math.min(Math.max(1, maxCount), 100)),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AdminAuditLog, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchDelegatedAdmins(): Promise<Array<{ uid: string; role: string; grantedByUid: string }>> {
  const path = COLLECTIONS.ADMINS;
  try {
    const snap = await getDocs(query(collection(db, COLLECTIONS.ADMINS), limit(50)));
    return snap.docs.map((d) => ({
      uid: d.id,
      role: String(d.data().role || 'super_admin'),
      grantedByUid: String(d.data().grantedByUid || ''),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantSuperAdminByUid(targetUid: string): Promise<void> {
  const user = auth.currentUser;
  const cleanUid = targetUid.trim();
  if (!user || !cleanUid || !/^[a-zA-Z0-9_-]{4,128}$/.test(cleanUid)) {
    throw new Error('Provide a valid Firebase user UID.');
  }
  const path = `${COLLECTIONS.ADMINS}/${cleanUid}`;
  try {
    await setDoc(doc(db, COLLECTIONS.ADMINS, cleanUid), {
      uid: cleanUid,
      role: 'super_admin',
      grantedByUid: user.uid,
      createdAt: serverTimestamp(),
    });
    await recordAdminAuditLog({
      action: 'grant_super_admin',
      targetType: 'admin',
      targetId: cleanUid,
      summary: `Granted Super Admin access to UID ${cleanUid}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeSuperAdminByUid(targetUid: string): Promise<void> {
  const cleanUid = targetUid.trim();
  if (!cleanUid) return;
  const path = `${COLLECTIONS.ADMINS}/${cleanUid}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.ADMINS, cleanUid));
    await recordAdminAuditLog({
      action: 'revoke_super_admin',
      targetType: 'admin',
      targetId: cleanUid,
      summary: `Revoked Super Admin access for UID ${cleanUid}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
