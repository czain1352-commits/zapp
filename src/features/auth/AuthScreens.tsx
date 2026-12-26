import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, ArrowRight, Check, ChevronRight, Loader2, Moon, Sun, X } from 'lucide-react';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import {
  AuroraHeroBanner,
  GlassSurface,
  NeonPillButton,
} from '../../components/ui';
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
  const [mobileShowForm, setMobileShowForm] = useState<boolean>(needsOnboarding);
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
    if (needsOnboarding) setMobileShowForm(true);
  }, [needsOnboarding]);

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

  const showMobileWelcome = !needsOnboarding && !mobileShowForm;

  const openMobileAuth = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setNotice('');
    setMobileShowForm(true);
  };

  return (
    <div className="min-h-[100dvh] relative flex flex-col lg:flex-row bg-[var(--zapp-bg)] text-[var(--zapp-text)] overflow-x-hidden">
      {/* Left / Mobile Welcome Aurora Showcase */}
      <AuroraHeroBanner
        radius="none"
        padding="none"
        bordered={false}
        className={`${
          showMobileWelcome ? 'flex-1 min-h-[100dvh]' : 'hidden lg:flex'
        } lg:w-[46%] lg:min-h-[100dvh] p-6 sm:p-10 lg:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-cyan-400/20`}
        style={{
          paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
          paddingBottom: 'max(1.75rem, env(safe-area-inset-bottom))',
        }}
      >
        {/* Top Utility Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="./icons/zapp-logo.png"
              alt="Zapp"
              className="w-9 h-9 rounded-xl object-cover ring-1 ring-cyan-300/50 shadow-[0_0_20px_rgba(34,211,238,0.35)] lg:block hidden"
            />
            <span className="text-xl font-extrabold tracking-tight font-display hidden lg:inline">
              Zapp
            </span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/18 border border-cyan-300/25 flex items-center justify-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-cyan-100" />
              ) : (
                <Moon className="w-4 h-4 text-cyan-100" />
              )}
            </button>
          </div>
        </div>

        {/* Center Brand Focal Point (matches reference Welcome screen on mobile & polished desktop hero) */}
        <div className="my-auto py-8 flex flex-col items-center lg:items-start text-center lg:text-left gap-6 max-w-md mx-auto lg:mx-0 zapp-enter">
          <div className="relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute w-40 h-40 sm:w-44 sm:h-44 rounded-full blur-2xl opacity-55"
              style={{
                background:
                  'radial-gradient(circle, rgba(34, 211, 238, 0.72) 0%, rgba(14, 165, 233, 0.25) 48%, transparent 72%)',
              }}
            />
            <div className="relative rounded-[28px] p-1.5 bg-gradient-to-br from-cyan-300/65 via-sky-400/35 to-teal-300/45 shadow-[0_0_46px_rgba(34,211,238,0.48)]">
              <img
                src="./icons/zapp-logo.png"
                alt="Zapp"
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-[22px] object-cover"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight font-display zapp-title-glow leading-none">
              Zapp
            </h1>
            <p className="text-base sm:text-lg font-medium text-cyan-100/90 tracking-wide">
              Chat • Share • Connect
            </p>
            <p className="hidden lg:block text-sm text-cyan-50/75 leading-relaxed pt-2 max-w-sm">
              Private messaging, stories, HD voice and video calls, hangout rooms, and multiplayer games built around your circle.
            </p>
          </div>

          {/* Mobile Primary CTAs */}
          <div className="w-full max-w-xs flex flex-col items-center gap-3.5 pt-4 lg:hidden">
            <NeonPillButton
              variant="primary"
              size="lg"
              fullWidth
              trailingIcon={<ChevronRight className="w-5 h-5" />}
              onClick={() => openMobileAuth('signup')}
              className="text-base"
            >
              Get Started
            </NeonPillButton>
            <button
              type="button"
              onClick={() => openMobileAuth('login')}
              className="min-h-[44px] px-6 rounded-full text-sm font-semibold text-cyan-50/95 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              Sign In
            </button>
          </div>
        </div>

        {/* Bottom Subtle Metadata */}
        <p className="text-xs text-cyan-100/65 text-center lg:text-left">
          Chats &amp; Stories · HD Voice &amp; Video · Rooms &amp; Games
        </p>
      </AuroraHeroBanner>

      {/* Right / Mobile Auth & Onboarding Surface */}
      <div
        className={`${
          showMobileWelcome ? 'hidden lg:flex' : 'flex'
        } relative flex-1 flex-col items-center justify-center p-5 sm:p-10`}
        style={{
          paddingTop: 'max(1.25rem, env(safe-area-inset-top))',
          paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-16 right-12 w-72 h-72 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(var(--zapp-glow-rgb), 0.16) 0%, transparent 70%)',
          }}
        />

        {/* Mobile back-to-welcome & theme toggle bar */}
        {!needsOnboarding && (
          <div className="lg:hidden relative z-10 w-full max-w-md flex items-center justify-between mb-4">
            <NeonPillButton
              variant="icon"
              size="md"
              onClick={() => setMobileShowForm(false)}
              aria-label="Back to welcome"
              className="w-10 h-10"
            >
              <ArrowLeft className="w-5 h-5" />
            </NeonPillButton>
            <div className="flex items-center gap-2">
              <img
                src="./icons/zapp-logo.png"
                alt="Zapp"
                className="w-7 h-7 rounded-lg object-cover ring-1 ring-cyan-400/40"
              />
              <span className="text-base font-extrabold tracking-tight font-display">Zapp</span>
            </div>
            <NeonPillButton
              variant="icon"
              size="md"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="w-10 h-10"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </NeonPillButton>
          </div>
        )}

        <GlassSurface
          variant="elevated"
          radius="3xl"
          padding="lg"
          className="relative z-10 w-full max-w-md space-y-6 zapp-enter"
        >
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
                <NeonPillButton
                  variant="secondary"
                  size="md"
                  onClick={() => void logoutUser()}
                >
                  Switch account
                </NeonPillButton>
                <NeonPillButton
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={loading}
                  disabled={usernameStatus === 'taken' || usernameStatus === 'invalid'}
                  trailingIcon={<ArrowRight className="w-4 h-4" />}
                  className="flex-1"
                >
                  Enter Zapp
                </NeonPillButton>
              </div>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight font-display">
                    {mode === 'login' && 'Sign in to Zapp'}
                    {mode === 'signup' && 'Create your account'}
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
              <NeonPillButton
                variant="primary"
                size="md"
                fullWidth
                loading={loading}
                onClick={() => void handleGoogleSignIn()}
              >
                Continue with Google
              </NeonPillButton>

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

                <NeonPillButton
                  type="submit"
                  variant="secondary"
                  size="md"
                  fullWidth
                  disabled={loading}
                >
                  {mode === 'login' && 'Sign in with email'}
                  {mode === 'signup' && 'Create account'}
                  {mode === 'reset' && 'Send reset link'}
                </NeonPillButton>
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
        </GlassSurface>
      </div>
    </div>
  );
};
