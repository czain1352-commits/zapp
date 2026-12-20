import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
  UserCredential,
} from 'firebase/auth';
import { auth } from '../core/firebase';
import { AppUser } from '../models/types';
import { setUserPresence } from './userService';

const googleProvider = new GoogleAuthProvider();
const CACHED_PROFILE_KEY = 'zapp_cached_user_profile_v1';

export function saveCachedUserProfile(profile: AppUser): void {
  if (typeof window === 'undefined' || !profile?.uid) return;
  try {
    const safeProfile: AppUser = {
      uid: profile.uid,
      displayName: profile.displayName || 'Zapp User',
      username: profile.username || '',
      bio: profile.bio || '',
      photoUrl: profile.photoUrl || '',
    };
    window.localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(safeProfile));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function loadCachedUserProfile(expectedUid: string): AppUser | null {
  if (typeof window === 'undefined' || !expectedUid) return null;
  try {
    const raw = window.localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppUser>;
    if (!parsed || parsed.uid !== expectedUid) return null;
    return {
      uid: parsed.uid,
      displayName: typeof parsed.displayName === 'string' && parsed.displayName.trim()
        ? parsed.displayName
        : 'Zapp User',
      username: typeof parsed.username === 'string' ? parsed.username : '',
      bio: typeof parsed.bio === 'string' ? parsed.bio : '',
      photoUrl: typeof parsed.photoUrl === 'string' ? parsed.photoUrl : '',
    };
  } catch {
    return null;
  }
}

export function clearCachedUserProfile(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CACHED_PROFILE_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function buildOfflineFallbackProfile(user: User): AppUser {
  const emailPrefix = (user.email || '').split('@')[0]?.replace(/[^a-z0-9_]/gi, '').toLowerCase() || '';
  return {
    uid: user.uid,
    displayName: user.displayName?.trim() || emailPrefix || 'Zapp User',
    username: emailPrefix || `user_${user.uid.slice(0, 6).toLowerCase()}`,
    bio: '',
    photoUrl: user.photoURL || '',
  };
}

export async function loginWithGoogle(): Promise<UserCredential> {
  return signInWithPopup(auth, googleProvider);
}

export async function loginWithEmail(email: string, password: string): Promise<UserCredential> {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(email: string, password: string): Promise<UserCredential> {
  return createUserWithEmailAndPassword(auth, email.trim(), password);
}

export async function resetPasswordByEmail(email: string): Promise<void> {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function logoutUser(): Promise<void> {
  const uid = auth.currentUser?.uid;
  clearCachedUserProfile();
  if (uid && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    await setUserPresence(uid, false);
  }
  return signOut(auth);
}

export function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  switch (code) {
    case 'auth/unauthorized-domain':
      return `This domain (${host}) is not authorized in Firebase yet. Go to Firebase Console → Authentication → Settings → Authorized domains and add "${host}".`;
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication → Sign-in method → Email/Password, or use "Continue with Google".';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase. Check your internet connection and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}
