import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS, AVATAR_PRESETS } from '../core/constants';
import { db, handleFirestoreError, OperationType } from '../core/firebase';
import { isValidUsernameFormat, normalizeUsername } from '../core/utils';
import { AppUser, UserPresence } from '../models/types';
import { trackAnalyticsEvent } from './analyticsService';

export const PRESENCE_STALE_MS = 150_000;

export function isPresenceOnline(
  presence: UserPresence | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!presence || presence.online !== true) return false;
  if (!presence.lastSeen) return true;
  const lastSeenMs =
    typeof presence.lastSeen.toMillis === 'function'
      ? presence.lastSeen.toMillis()
      : Number((presence.lastSeen as unknown as { seconds?: number })?.seconds || 0) * 1000;
  if (!Number.isFinite(lastSeenMs) || lastSeenMs <= 0) return false;
  return nowMs - lastSeenMs < PRESENCE_STALE_MS;
}

export async function setUserPresence(uid: string, online: boolean): Promise<void> {
  if (!uid) return;
  try {
    await setDoc(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.PRESENCE, 'status'), {
      online,
      lastSeen: serverTimestamp(),
    });
  } catch {
    // Non-fatal: tab close, offline state, or sign-out race should never crash the app
  }
}

export function subscribeUserPresence(
  uid: string,
  onData: (isOnline: boolean) => void,
): Unsubscribe {
  if (!uid) {
    onData(false);
    return () => {};
  }
  let latest: UserPresence | null = null;
  const emit = () => onData(isPresenceOnline(latest));

  const unsub = onSnapshot(
    doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.PRESENCE, 'status'),
    (snap) => {
      latest = snap.exists() ? (snap.data() as UserPresence) : null;
      emit();
    },
    () => {
      latest = null;
      onData(false);
    },
  );

  const timer = setInterval(emit, 30_000);
  return () => {
    clearInterval(timer);
    unsub();
  };
}

export async function isUsernameAvailable(rawUsername: string): Promise<boolean> {
  const username = normalizeUsername(rawUsername);
  if (!isValidUsernameFormat(username)) return false;
  const path = `${COLLECTIONS.USERNAMES}/${username}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.USERNAMES, username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getUserProfile(uid: string): Promise<AppUser | null> {
  const path = `${COLLECTIONS.USERS}/${uid}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.USERS, uid));
    if (!snap.exists()) return null;
    return snap.data() as AppUser;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getUserEmail(uid: string): Promise<string> {
  const path = `${COLLECTIONS.USERS}/${uid}/${COLLECTIONS.PRIVATE}/account`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.USERS, uid, COLLECTIONS.PRIVATE, 'account'));
    if (!snap.exists()) return '';
    return String(snap.data().email || '');
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (user: AppUser | null) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.USERS}/${uid}`;
  return onSnapshot(
    doc(db, COLLECTIONS.USERS, uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as AppUser) : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, path),
  );
}

export function subscribeUserProfileWithMeta(
  uid: string,
  onData: (user: AppUser | null, meta: { fromCache: boolean }) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const path = `${COLLECTIONS.USERS}/${uid}`;
  return onSnapshot(
    doc(db, COLLECTIONS.USERS, uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as AppUser) : null, {
        fromCache: snap.metadata.fromCache,
      });
    },
    (error) => {
      if (onError) {
        onError(error);
        return;
      }
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function createUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  bio?: string;
  photoUrl?: string;
}): Promise<AppUser> {
  const username = normalizeUsername(params.username);
  if (!isValidUsernameFormat(username)) {
    throw new Error('Username must be 3-30 lowercase letters, numbers, or underscores.');
  }
  const available = await isUsernameAvailable(username);
  if (!available) {
    throw new Error('That username is already taken.');
  }

  const displayName = params.displayName.trim().slice(0, 60);
  if (!displayName) {
    throw new Error('Display name is required.');
  }

  const bio = (params.bio || '').trim().slice(0, 200);
  const photoUrl = params.photoUrl || AVATAR_PRESETS[0];

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, COLLECTIONS.USERNAMES, username), {
    uid: params.uid,
    createdAt: now,
  });

  batch.set(doc(db, COLLECTIONS.USERS, params.uid), {
    uid: params.uid,
    displayName,
    username,
    bio,
    photoUrl,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, COLLECTIONS.USERS, params.uid, COLLECTIONS.PRIVATE, 'account'), {
    email: params.email.trim().slice(0, 254),
    fcmToken: '',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, COLLECTIONS.USERS, params.uid, COLLECTIONS.PRIVACY, 'call'), {
    callPrivacy: 'friends',
    silenceUnknownCallers: true,
    relayOnlyIce: false,
    updatedAt: now,
  });

  try {
    await batch.commit();
    void trackAnalyticsEvent('session_start', 'registration');
    return {
      uid: params.uid,
      displayName,
      username,
      bio,
      photoUrl,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.USERS}/${params.uid}`);
  }
}

export async function updateUserProfile(params: {
  uid: string;
  currentUsername: string;
  displayName: string;
  username: string;
  bio: string;
  photoUrl: string;
}): Promise<void> {
  const newUsername = normalizeUsername(params.username);
  if (!isValidUsernameFormat(newUsername)) {
    throw new Error('Username must be 3-30 lowercase letters, numbers, or underscores.');
  }

  const displayName = params.displayName.trim().slice(0, 60);
  if (!displayName) {
    throw new Error('Display name cannot be empty.');
  }

  const bio = params.bio.trim().slice(0, 200);
  const photoUrl = params.photoUrl.slice(0, 150000);
  const batch = writeBatch(db);
  const now = serverTimestamp();

  if (newUsername !== params.currentUsername) {
    const available = await isUsernameAvailable(newUsername);
    if (!available) {
      throw new Error('That username is already taken.');
    }
    batch.delete(doc(db, COLLECTIONS.USERNAMES, params.currentUsername));
    batch.set(doc(db, COLLECTIONS.USERNAMES, newUsername), {
      uid: params.uid,
      createdAt: now,
    });
  }

  batch.update(doc(db, COLLECTIONS.USERS, params.uid), {
    displayName,
    username: newUsername,
    bio,
    photoUrl,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.USERS}/${params.uid}`);
  }
}

export async function searchUsersByUsername(rawQuery: string, excludeUid: string): Promise<AppUser[]> {
  const qText = normalizeUsername(rawQuery);
  if (!qText) return [];
  const path = COLLECTIONS.USERS;
  try {
    const resultsByUid = new Map<string, AppUser>();

    // Fast exact-username lookup via /usernames/{username} index
    if (isValidUsernameFormat(qText)) {
      try {
        const claimSnap = await getDoc(doc(db, COLLECTIONS.USERNAMES, qText));
        if (claimSnap.exists()) {
          const claimUid = String(claimSnap.data()?.uid || '');
          if (claimUid && claimUid !== excludeUid) {
            const userSnap = await getDoc(doc(db, COLLECTIONS.USERS, claimUid));
            if (userSnap.exists()) {
              const user = userSnap.data() as AppUser;
              resultsByUid.set(user.uid, user);
            }
          }
        }
      } catch {
        // Continue to prefix query even if exact lookup misses
      }
    }

    const q = query(
      collection(db, COLLECTIONS.USERS),
      where('username', '>=', qText),
      where('username', '<=', `${qText}\uf8ff`),
      limit(15),
    );
    const snap = await getDocs(q);
    snap.docs.forEach((d) => {
      const user = d.data() as AppUser;
      if (user.uid && user.uid !== excludeUid) {
        resultsByUid.set(user.uid, user);
      }
    });

    return Array.from(resultsByUid.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUsersMap(uids: string[]): Promise<Record<string, AppUser>> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const result: Record<string, AppUser> = {};
  if (unique.length === 0) return result;

  await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, COLLECTIONS.USERS, uid));
        if (snap.exists()) {
          result[snap.id] = snap.data() as AppUser;
        }
      } catch {
        // Skip unreadable or missing profile record
      }
    }),
  );
  return result;
}

export async function listDirectoryUsers(excludeUid: string, max = 20): Promise<AppUser[]> {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(max)));
  try {
    const q = query(collection(db, COLLECTIONS.USERS), limit(safeLimit));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AppUser)
      .filter((u) => Boolean(u.uid) && u.uid !== excludeUid);
  } catch {
    return [];
  }
}

