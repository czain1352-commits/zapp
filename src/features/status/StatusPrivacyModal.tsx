import React, { useMemo, useState } from 'react';
import { Check, Lock, Shield, Users, UserX } from 'lucide-react';
import { AvatarHalo, NeonPillButton, SearchPillInput, SheetModalFrame } from '../../components/ui';
import { AppUser, StatusPrivacyMode, StatusPrivacySettings } from '../../models/types';

interface StatusPrivacyModalProps {
  title?: string;
  subtitle?: string;
  friends: AppUser[];
  blockedUids: Set<string>;
  initial: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'>;
  onSave: (
    next: Pick<StatusPrivacySettings, 'mode' | 'excludedUids' | 'allowedUids'>,
  ) => Promise<void> | void;
  onClose: () => void;
}

const MODES: Array<{
  id: StatusPrivacyMode;
  label: string;
  desc: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'contacts',
    label: 'My Contacts',
    desc: 'All accepted, unblocked friends can see this status.',
    Icon: Users,
  },
  {
    id: 'except',
    label: 'Contacts Except',
    desc: 'Hide this status from selected friends.',
    Icon: UserX,
  },
  {
    id: 'only',
    label: 'Only Share With',
    desc: 'Share only with friends you select below.',
    Icon: Lock,
  },
];

export const StatusPrivacyModal: React.FC<StatusPrivacyModalProps> = ({
  title = 'Status Privacy',
  subtitle = 'Who can see your statuses for 24 hours.',
  friends,
  blockedUids,
  initial,
  onSave,
  onClose,
}) => {
  const [mode, setMode] = useState<StatusPrivacyMode>(initial.mode);
  const [excludedSet, setExcludedSet] = useState<Set<string>>(() => new Set(initial.excludedUids));
  const [allowedSet, setAllowedSet] = useState<Set<string>>(() => new Set(initial.allowedUids));
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const eligibleFriends = useMemo(
    () => friends.filter((f) => !blockedUids.has(f.uid)),
    [friends, blockedUids],
  );

  const filteredFriends = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return eligibleFriends;
    return eligibleFriends.filter(
      (f) =>
        f.displayName.toLowerCase().includes(q) || f.username.toLowerCase().includes(q),
    );
  }, [eligibleFriends, query]);

  const toggleUid = (uid: string) => {
    if (mode === 'except') {
      setExcludedSet((prev) => {
        const next = new Set(prev);
        if (next.has(uid)) next.delete(uid);
        else next.add(uid);
        return next;
      });
    } else if (mode === 'only') {
      setAllowedSet((prev) => {
        const next = new Set(prev);
        if (next.has(uid)) next.delete(uid);
        else next.add(uid);
        return next;
      });
    }
  };

  const handleConfirm = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave({
        mode,
        excludedUids: Array.from(excludedSet),
        allowedUids: Array.from(allowedSet),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update status privacy.');
    } finally {
      setSaving(false);
    }
  };

  const activeSet = mode === 'except' ? excludedSet : allowedSet;

  return (
    <SheetModalFrame
      open
      title={title}
      subtitle={subtitle}
      leading={<Shield className="w-4 h-4 zapp-icon-accent" />}
      onClose={onClose}
      maxWidthClass="max-w-md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <NeonPillButton variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </NeonPillButton>
          <NeonPillButton
            variant="primary"
            size="sm"
            loading={saving}
            onClick={handleConfirm}
          >
            Save Privacy
          </NeonPillButton>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2">
          {MODES.map(({ id, label, desc, Icon }) => {
            const selected = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                  selected
                    ? 'border-[var(--zapp-accent)]/60 bg-[var(--zapp-accent-soft)] shadow-[0_0_16px_rgba(34,211,238,0.14)]'
                    : 'zapp-glass border-[var(--zapp-border)] hover:border-[var(--zapp-accent)]/35'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    selected
                      ? 'zapp-pill-primary'
                      : 'zapp-icon-circle text-[var(--zapp-text-muted)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--zapp-text)]">{label}</span>
                    {selected && <Check className="w-4 h-4 zapp-icon-accent shrink-0" />}
                  </div>
                  <p className="text-[11px] text-[var(--zapp-text-muted)] mt-0.5">{desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {mode !== 'contacts' && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--zapp-text)]">
                {mode === 'except' ? 'Hide from friends' : 'Share only with'}
              </span>
              <span className="text-[11px] text-[var(--zapp-text-muted)] tabular-nums">
                {activeSet.size} selected
              </span>
            </div>

            <SearchPillInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery('')}
              placeholder="Search accepted friends..."
              aria-label="Search accepted friends"
            />

            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
              {filteredFriends.length === 0 ? (
                <p className="text-xs text-[var(--zapp-text-muted)] text-center py-4">
                  No eligible friends found.
                </p>
              ) : (
                filteredFriends.map((friend) => {
                  const checked = activeSet.has(friend.uid);
                  return (
                    <button
                      key={friend.uid}
                      type="button"
                      onClick={() => toggleUid(friend.uid)}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl border transition ${
                        checked
                          ? 'bg-[var(--zapp-accent-soft)] border-[var(--zapp-accent)]/40'
                          : 'border-transparent hover:bg-[var(--zapp-card-hover)]'
                      }`}
                    >
                      <AvatarHalo
                        photoUrl={friend.photoUrl || undefined}
                        name={friend.displayName}
                        size="sm"
                        ring={checked ? 'cyan' : 'none'}
                      />
                      <div className="flex-1 min-w-0 text-left">
                        <p className="text-xs font-semibold truncate text-[var(--zapp-text)]">
                          {friend.displayName}
                        </p>
                        <p className="text-[11px] text-[var(--zapp-text-muted)] truncate">
                          @{friend.username}
                        </p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[var(--zapp-accent)] border-[var(--zapp-accent)] text-[#04121b]'
                            : 'border-[var(--zapp-border)]'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        <p className="text-[11px] text-[var(--zapp-text-muted)] leading-relaxed">
          Blocked users are always excluded automatically. Your exception and allow lists stay
          strictly private.
        </p>

        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
            {error}
          </div>
        )}
      </div>
    </SheetModalFrame>
  );
};
