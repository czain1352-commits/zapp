import { SUPER_ADMIN_EMAIL } from './constants.ts';

export const VALID_ADMIN_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export interface SuperAdminIdentity {
  uid: string;
  email?: string | null;
  emailVerified: boolean;
}

export interface SuperAdminAuthResult {
  isAdmin: boolean;
  source: 'owner_email' | 'firestore_admins' | 'none';
}

/**
 * Single trusted policy matching firestore.rules `isAdmin()`:
 * 1. Verified bootstrapped owner email (email_verified === true && email.lower() === SUPER_ADMIN_EMAIL)
 * 2. Active Firestore `/admins/{uid}` document with `role === 'super_admin'`
 *
 * No environment-variable UID overrides (which diverge from Firestore rules and cause PERMISSION_DENIED),
 * no guessed UIDs, and no stale role cache.
 */
export function isBootstrappedSuperAdminIdentity(identity: {
  email?: string | null;
  emailVerified?: boolean;
}): boolean {
  return (
    identity.emailVerified === true &&
    typeof identity.email === 'string' &&
    identity.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL
  );
}

export async function verifySuperAdminAgainstFirestoreRest(params: {
  user: SuperAdminIdentity;
  idToken: string;
  projectId: string;
  databaseId: string;
  fetchImpl?: typeof fetch;
}): Promise<SuperAdminAuthResult> {
  const { user, idToken, projectId, databaseId } = params;
  const fetchFn = params.fetchImpl ?? fetch;

  if (!user || typeof user.uid !== 'string' || !VALID_ADMIN_UID_RE.test(user.uid)) {
    return { isAdmin: false, source: 'none' };
  }

  if (isBootstrappedSuperAdminIdentity(user)) {
    return { isAdmin: true, source: 'owner_email' };
  }

  if (!projectId || !idToken) {
    return { isAdmin: false, source: 'none' };
  }

  const dbId = databaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId,
  )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(user.uid)}`;

  try {
    const resp = await fetchFn(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Cache-Control': 'no-cache',
      },
      cache: 'no-store',
    });
    if (!resp.ok) {
      return { isAdmin: false, source: 'none' };
    }
    const docJson = (await resp.json()) as {
      fields?: {
        role?: { stringValue?: string };
        uid?: { stringValue?: string };
      };
    };
    const docRole = docJson.fields?.role?.stringValue;
    const docUid = docJson.fields?.uid?.stringValue;
    const uidMatches = docUid === undefined || docUid === user.uid;
    if (docRole === 'super_admin' && uidMatches) {
      return { isAdmin: true, source: 'firestore_admins' };
    }
    return { isAdmin: false, source: 'none' };
  } catch {
    return { isAdmin: false, source: 'none' };
  }
}
