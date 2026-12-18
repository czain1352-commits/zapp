import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowRight, Check, Loader2, Moon, Sun, X, Zap } from 'lucide-react';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { AVATAR_PRESETS } from '../../core/constants';
import { isValidUsernameFormat, normalizeUsername } from '../../core/utils';
import {
  formatAuthError,
  loginWithEmail,
  loginWithGoogle,
  logoutUser,
  resetPasswordByEmail,
  signUpWithEmail,
} from '../../services/authService';
import { createUserProfile, isUsernameAvailable } from '../../services/userService';
import {
  capturePendingReferralFromUrl,
  normalizeReferralCode,
  registerReferralForNewUser,
} from '../../services/referralService';
import { UserAvatar } from '../../components/UserAvatar';

type AuthMode = 'login' | 'signup' | 'reset';

export const AuthScreens: React.FC<{
  firebaseUser: User | null;
  needsOnboarding: boolean;
  darkMode: boolean;
  onToggleTheme: () => void;
  onProfileCreated: () => void;
}> = ({ firebaseUser, needsOnboarding, darkMode, onToggleTheme, onProfileCreated }) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(firebaseUser?.displayName || '');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [referralCode, setReferralCode] = useState(() => capturePendingReferralFromUrl());
  const [photoUrl, setPhotoUrl] = useState<string>(AVATAR_PRESETS[0]);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'free' | 'taken' | 'invalid'>('idle');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (firebaseUser?.displayName && !displayName) {
      setDisplayName(firebaseUser.displayName);
    }
  }, [firebaseUser, displayName]);

  // Check username availability when signed in (onboarding)
  useEffect(() => {
    if (!needsOnboarding || !firebaseUser) return;
    const cleaned = normalizeUsername(username);
    if (!cleaned) {
      setUsernameStatus('idle');
      return;
    }
    if (!isValidUsernameFormat(cleaned)) {
      setUsernameStatus('invalid');
      return;
    }
    setUsernameStatus('checking');
    const timer = setTimeout(() => {
      void isUsernameAvailable(cleaned)
        .then((free) => setUsernameStatus(free ? 'free' : 'taken'))
        .catch(() => setUsernameStatus('idle'));
    }, 300);
    return () => clearTimeout(timer);
  }, [username, needsOnboarding, firebaseUser]);

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);

    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else if (mode === 'reset') {
        await resetPasswordByEmail(email);
        setNotice('Password reset link sent to your email.');
      } else {
        const cleaned = normalizeUsername(username);
        if (!displayName.trim()) throw new Error('Please enter a display name.');
        if (!isValidUsernameFormat(cleaned)) {
          throw new Error('Username must be 3-30 lowercase letters, numbers, or underscores.');
        }
        const cred = await signUpWithEmail(email, password);
        try {
          await createUserProfile({
            uid: cred.user.uid,
            email: cred.user.email || email,
            displayName,
            username: cleaned,
            bio,
            photoUrl,
          });
          if (referralCode.trim().length >= 4) {
            void registerReferralForNewUser({
              inviteeUid: cred.user.uid,
              inviteeName: displayName,
              rawCode: referralCode,
            });
          }
          onProfileCreated();
        } catch (profileErr) {
          // User stays signed in and will land on onboarding if username was taken
          setError(profileErr instanceof Error ? profileErr.message : 'Could not complete profile.');
        }
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError('');
    setLoading(true);
    try {
      await createUserProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName,
        username,
        bio,
        photoUrl,
      });
      if (referralCode.trim().length >= 4) {
        void registerReferralForNewUser({
          inviteeUid: firebaseUser.uid,
          inviteeName: displayName,
          rawCode: referralCode,
        });
      }
      onProfileCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col lg:flex-row bg-[var(--zapp-bg)] text-[var(--zapp-text)] overflow-hidden">
      {/* Left Brand Panel */}
      <div
        className="lg:w-[46%] text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden"
        style={{
          background:
            'linear-gradient(135deg, var(--zapp-bg) 0%, var(--zapp-card) 48%, var(--zapp-primary) 100%)',
        }}
      >
        {/* Subtle ambient gradient lighting */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full blur-3xl zapp-glow-drift"
          style={{ background: 'rgba(var(--zapp-glow-rgb), 0.34)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-24 w-80 h-80 rounded-full blur-3xl"
          style={{ background: 'rgba(var(--zapp-secondary-rgb), 0.24)' }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none zapp-float absolute top-[24%] right-[18%] w-1.5 h-1.5 rounded-full bg-white/60"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none zapp-float absolute bottom-[28%] left-[18%] w-2 h-2 rounded-full bg-white/40"
          style={{ animationDelay: '3s' }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{
                background: 'linear-gradient(135deg, var(--zapp-primary), var(--zapp-secondary))',
                boxShadow: '0 8px 24px -6px rgba(var(--zapp-glow-rgb), 0.65)',
              }}
            >
              <Zap className="w-5 h-5 text-white fill-white" />
            </div>
            <span className="text-2xl font-extrabold tracking-tight font-display">Zapp</span>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 flex items-center justify-center transition-all active:scale-95"
            >
              {darkMode ? <Sun className="w-5 h-5 text-white" /> : <Moon className="w-5 h-5 text-white" />}
            </button>
          </div>
        </div>

        <div className="relative z-10 my-12 lg:my-0 max-w-md space-y-5 zapp-enter">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.1] [text-wrap:balance]">
            Hang out, talk live, and play with your crew.
          </h1>
          <p className="text-base text-white/80 leading-relaxed">
            Real-time 1-to-1 chats, persistent room voice calls, Antakshari, Quiz, Truth or Dare, and weekly room leaderboards in one place.
          </p>
          <div className="pt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-white/90 font-medium">
            <span>Direct & Group Chat</span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>WebRTC Voice Rooms</span>
            <span aria-hidden="true" className="opacity-60">·</span>
            <span>Weekly Champions</span>
          </div>
        </div>

        <p className="relative z-10 text-xs text-white/65">
          Zapp · Built for close friend circles
        </p>
      </div>

      {/* Right Auth / Onboarding Card */}
      <div className="relative flex-1 flex items-center justify-center p-6 sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-16 right-12 w-72 h-72 rounded-full blur-3xl"
          style={{ background: 'rgba(var(--zapp-glow-rgb), 0.16)' }}
        />
        <div className="relative z-10 w-full max-w-md zapp-card zapp-card-featured backdrop-blur-xl rounded-3xl p-6 sm:p-8 space-y-6 zapp-enter">
          {needsOnboarding && firebaseUser ? (
            <form onSubmit={handleOnboardingSubmit} className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold tracking-tight">Finish your Zapp profile</h2>
                <p className="text-sm text-[var(--zapp-muted)]">
                  Choose a unique username so friends can find and invite you.
                </p>
              </div>

              <div className="zapp-surface flex items-center gap-4 p-3.5 rounded-2xl border">
                <UserAvatar photoUrl={photoUrl} name={displayName || 'Z'} size="lg" />
                <div className="flex flex-wrap gap-2">
                  {AVATAR_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setPhotoUrl(preset)}
                      className={`p-0.5 rounded-full border-2 transition-all active:scale-95 ${
                        photoUrl === preset
                          ? 'border-[var(--zapp-primary)] scale-105'
                          : 'border-transparent hover:border-[var(--zapp-accent)]'
                      }`}
                    >
                      <UserAvatar photoUrl={preset} name={displayName || 'Z'} size="xs" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium">Display name</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Maya Patel"
                  className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium">Username</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                    placeholder="maya_p"
                    className="zapp-input w-full h-11 px-3.5 pr-10 rounded-xl text-sm"
                  />
                  <div className="absolute right-3 top-3">
                    {usernameStatus === 'checking' && <Loader2 className="w-5 h-5 animate-spin text-[var(--zapp-muted)]" />}
                    {usernameStatus === 'free' && <Check className="w-5 h-5 text-emerald-500" />}
                    {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                      <X className="w-5 h-5 text-rose-500" />
                    )}
                  </div>
                </div>
                <p className="text-xs text-[var(--zapp-muted)]">
                  {usernameStatus === 'free' && 'Username is available.'}
                  {usernameStatus === 'taken' && 'That username is already taken.'}
                  {usernameStatus === 'invalid' && 'Use 3-30 lowercase letters, numbers, or underscores.'}
                  {usernameStatus === 'idle' && 'Lowercase letters, numbers, and underscores only.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium">Short bio (optional)</label>
                <input
                  type="text"
                  maxLength={200}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Always down for late-night quiz rounds"
                  className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium">Invite code (optional)</label>
                <input
                  type="text"
                  maxLength={24}
                  value={referralCode}
                  onChange={(e) => setReferralCode(normalizeReferralCode(e.target.value))}
                  placeholder="ZAPP-XXXX1234"
                  className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm font-mono uppercase"
                />
              </div>

              {error && (
                <p className="text-sm text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 rounded-xl">
                  {error}
                </p>
              )}

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void logoutUser()}
                  className="zapp-btn-secondary h-11 px-4 rounded-xl text-sm font-medium"
                >
                  Switch account
                </button>
                <button
                  type="submit"
                  disabled={loading || usernameStatus === 'taken' || usernameStatus === 'invalid'}
                  className="zapp-btn-primary flex-1 h-11 px-4 rounded-xl disabled:opacity-50 text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Enter Zapp'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">
                    {mode === 'login' && 'Sign in to Zapp'}
                    {mode === 'signup' && 'Create your Zapp account'}
                    {mode === 'reset' && 'Reset your password'}
                  </h2>
                  <p className="text-sm text-[var(--zapp-muted)] mt-0.5">
                    {mode === 'login' && 'Welcome back to your hangout rooms.'}
                    {mode === 'signup' && 'Pick a handle and invite your friends.'}
                    {mode === 'reset' && 'We will send a recovery link to your inbox.'}
                  </p>
                </div>
              </div>

              {/* Primary Google Sign-In */}
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogleSignIn()}
                className="zapp-btn-primary w-full h-11 px-4 rounded-xl disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2.5"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Continue with Google
              </button>

              <div className="flex items-center gap-3 text-xs text-[var(--zapp-muted)]">
                <div className="flex-1 h-px bg-[var(--zapp-border)]" />
                <span>or use email</span>
                <div className="flex-1 h-px bg-[var(--zapp-border)]" />
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <>
                    <div className="space-y-1">
                      <label className="block text-sm font-medium">Display name</label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-sm font-medium">Username</label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                        placeholder="alex_r"
                        className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-sm font-medium">Invite code (optional)</label>
                      <input
                        type="text"
                        maxLength={24}
                        value={referralCode}
                        onChange={(e) => setReferralCode(normalizeReferralCode(e.target.value))}
                        placeholder="ZAPP-XXXX1234"
                        className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm font-mono uppercase"
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1">
                  <label className="block text-sm font-medium">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm"
                  />
                </div>

                {mode !== 'reset' && (
                  <div className="space-y-1">
                    <label className="block text-sm font-medium">Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="zapp-input w-full h-11 px-3.5 rounded-xl text-sm"
                    />
                  </div>
                )}

                {error && (
                  <p className="text-xs text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 rounded-xl leading-relaxed">
                    {error}
                  </p>
                )}

                {notice && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5 rounded-xl">
                    {notice}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="zapp-btn-secondary w-full h-11 px-4 rounded-xl text-sm font-semibold"
                >
                  {mode === 'login' && 'Sign in with email'}
                  {mode === 'signup' && 'Create account'}
                  {mode === 'reset' && 'Send reset link'}
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--zapp-muted)] pt-1">
                {mode === 'login' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signup');
                        setError('');
                        setNotice('');
                      }}
                      className="hover:text-[var(--zapp-text)] font-semibold transition-colors"
                    >
                      Create an account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setError('');
                        setNotice('');
                      }}
                      className="hover:text-[var(--zapp-text)] transition-colors"
                    >
                      Forgot password?
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                      setNotice('');
                    }}
                    className="hover:text-[var(--zapp-text)] font-semibold transition-colors"
                  >
                    Back to sign in
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
