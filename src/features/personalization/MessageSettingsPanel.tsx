import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ChevronRight,
  CornerDownLeft,
  EyeOff,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Play,
  Type,
  UsersRound,
  Volume2,
} from 'lucide-react';
import {
  GlassSurface,
  NeonPillButton,
  NeonToggleSwitch,
} from '../../components/ui';
import {
  ChatFontScale,
  CommSettings,
  getMessageToneDisplayName,
  loadCommSettings,
  MESSAGE_TONE_CATALOG,
  MessageToneId,
  saveCommSettings,
  subscribeCommSettings,
} from '../../services/commSettingsService';
import { ringtoneService } from '../../services/ringtoneService';

export const MessageSettingsPanel: React.FC<{
  onOpenRingtones: () => void;
  onOpenChatAppearance: () => void;
}> = ({ onOpenRingtones, onOpenChatAppearance }) => {
  const [settings, setSettings] = useState<CommSettings>(() => loadCommSettings());

  useEffect(() => subscribeCommSettings(setSettings), []);

  const update = (patch: Partial<CommSettings>) => {
    setSettings(saveCommSettings(patch));
  };

  const previewFontSize =
    settings.chatFontScale === 'compact'
      ? '13px'
      : settings.chatFontScale === 'comfortable'
        ? '16px'
        : '14px';

  return (
    <div className="space-y-4 zapp-enter">
      {/* MESSAGE TONES QUICK STUDIO */}
      <GlassSurface variant="elevated" featured radius="3xl" padding="md" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">Message Alert Tones</h2>
            <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
              Direct: {getMessageToneDisplayName(settings.directMessageToneId)} · Group:{' '}
              {getMessageToneDisplayName(settings.groupMessageToneId)} · Volume{' '}
              {settings.messageVolume}%
            </p>
          </div>
          <NeonPillButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenRingtones}
            trailingIcon={<ChevronRight className="w-4 h-4" />}
            className="whitespace-nowrap"
          >
            All Sounds
          </NeonPillButton>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--zapp-muted)] inline-flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" style={{ color: 'var(--zapp-accent)' }} />
              Direct Message Tone
            </label>
            <div className="flex items-center gap-2">
              <select
                value={settings.directMessageToneId}
                onChange={(e) => {
                  const id = e.target.value as MessageToneId;
                  update({ directMessageToneId: id });
                  ringtoneService.previewMessageTone(id);
                }}
                className="zapp-input flex-1 h-11 px-4 rounded-full text-xs font-semibold"
              >
                {MESSAGE_TONE_CATALOG.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {t.mood}
                  </option>
                ))}
              </select>
              <NeonPillButton
                type="button"
                variant="icon"
                size="md"
                aria-label="Preview direct message tone"
                onClick={() => ringtoneService.previewMessageTone(settings.directMessageToneId)}
                className="w-11 h-11 p-0 shrink-0"
              >
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </NeonPillButton>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--zapp-muted)] inline-flex items-center gap-1.5">
              <UsersRound className="w-3.5 h-3.5" style={{ color: 'var(--zapp-accent)' }} />
              Group Room Tone
            </label>
            <div className="flex items-center gap-2">
              <select
                value={settings.groupMessageToneId}
                onChange={(e) => {
                  const id = e.target.value as MessageToneId;
                  update({ groupMessageToneId: id });
                  ringtoneService.previewMessageTone(id);
                }}
                className="zapp-input flex-1 h-11 px-4 rounded-full text-xs font-semibold"
              >
                {MESSAGE_TONE_CATALOG.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {t.mood}
                  </option>
                ))}
              </select>
              <NeonPillButton
                type="button"
                variant="icon"
                size="md"
                aria-label="Preview group room tone"
                onClick={() => ringtoneService.previewMessageTone(settings.groupMessageToneId)}
                className="w-11 h-11 p-0 shrink-0"
              >
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </NeonPillButton>
            </div>
          </div>
        </div>
      </GlassSurface>

      {/* MESSAGING BEHAVIOR & PRIVACY */}
      <GlassSurface variant="elevated" radius="3xl" padding="none" className="divide-y divide-[var(--zapp-border)] overflow-hidden">
        <div className="p-5">
          <h3 className="text-base font-bold">Messaging &amp; Chat Privacy</h3>
          <p className="text-xs text-[var(--zapp-muted)] mt-0.5">
            Control read receipts, typing status, keyboard sending, and media quality
          </p>
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <CheckCheck className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Read Receipts</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Let friends see when you have read their messages
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.readReceiptsEnabled}
            onChange={(v) => update({ readReceiptsEnabled: v })}
            ariaLabel="Toggle read receipts"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Typing Indicators</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Show &quot;typing...&quot; in chat headers while composing a reply
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.typingIndicatorsEnabled}
            onChange={(v) => update({ typingIndicatorsEnabled: v })}
            ariaLabel="Toggle typing indicators"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <CornerDownLeft className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Enter Key Sends Message</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Press Enter to send immediately, or turn off to send only with the Send button
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.enterToSend}
            onChange={(v) => update({ enterToSend: v })}
            ariaLabel="Toggle enter key sends message"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Volume2 className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Chat Send Sound</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Play a gentle acoustic tick when sending a message
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.inChatSendSound}
            onChange={(v) => {
              update({ inChatSendSound: v });
              if (v) ringtoneService.previewSystemCue('send');
            }}
            ariaLabel="Toggle chat send sound"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <EyeOff className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Show Message Preview in Alerts</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Turn off to hide message text on notification banners and lock screens
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.showMessagePreviewInAlerts}
            onChange={(v) => update({ showMessagePreviewInAlerts: v })}
            ariaLabel="Toggle message preview in alerts"
          />
        </div>

        <div className="p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5 zapp-icon-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">Smart Photo Compression</p>
              <p className="text-xs text-[var(--zapp-muted)]">
                Optimize large photos for faster delivery while preserving crisp detail
              </p>
            </div>
          </div>
          <NeonToggleSwitch
            checked={settings.autoCompressPhotos}
            onChange={(v) => update({ autoCompressPhotos: v })}
            ariaLabel="Toggle smart photo compression"
          />
        </div>
      </GlassSurface>

      {/* READING TEXT SIZE WITH LIVE PREVIEW */}
      <GlassSurface variant="elevated" radius="3xl" padding="md" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[var(--zapp-surface)] border border-[var(--zapp-border)] flex items-center justify-center shrink-0">
              <Type className="w-5 h-5" style={{ color: 'var(--zapp-accent)' }} />
            </div>
            <div>
              <h3 className="text-sm font-bold">Message Text Size</h3>
              <p className="text-xs text-[var(--zapp-muted)]">
                Choose the reading comfort level for private and group chats
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'compact', label: 'Compact' },
                { id: 'standard', label: 'Standard' },
                { id: 'comfortable', label: 'Large' },
              ] as { id: ChatFontScale; label: string }[]
            ).map((opt) => (
              <NeonPillButton
                key={opt.id}
                type="button"
                variant={settings.chatFontScale === opt.id ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => update({ chatFontScale: opt.id })}
                className="whitespace-nowrap"
              >
                {opt.label}
              </NeonPillButton>
            ))}
          </div>
        </div>

        {/* Live Mini Preview */}
        <div className="rounded-xl bg-[var(--zapp-chat-default-bg)] border border-[var(--zapp-border)] p-4 space-y-2.5">
          <div className="flex justify-start">
            <div
              className="px-3.5 py-2 rounded-xl rounded-bl-sm bg-[var(--zapp-received-bubble)] text-[var(--zapp-received-text)] border border-[var(--zapp-border)] max-w-[80%]"
              style={{ fontSize: previewFontSize }}
            >
              Hey! Are we still on for our call tonight?
            </div>
          </div>
          <div className="flex justify-end">
            <div
              className="px-3.5 py-2 rounded-xl rounded-br-sm max-w-[80%]"
              style={{
                fontSize: previewFontSize,
                backgroundColor: 'var(--zapp-bubble)',
                color: 'var(--zapp-button-text)',
              }}
            >
              Yes! Just picked a fresh ringtone in Zapp.
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <NeonPillButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenChatAppearance}
            leadingIcon={<Layers className="w-3.5 h-3.5" />}
          >
            Open Themes
          </NeonPillButton>
        </div>
      </GlassSurface>
    </div>
  );
};
