import React from 'react';
import { Mic, MicOff, Phone, PhoneOff, Volume2 } from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { AppUser, CallParticipant } from '../../models/types';

export const ActiveCallStrip: React.FC<{
  roomName: string;
  participants: CallParticipant[];
  isMuted: boolean;
  onToggleMute: () => void;
  onLeave: () => void;
}> = ({ roomName, participants, isMuted, onToggleMute, onLeave }) => {
  const speakingCount = participants.filter((p) => p.speaking && !p.muted).length;

  return (
    <div className="px-4 py-2.5 bg-violet-600 text-white flex items-center justify-between gap-4 border-b border-violet-700">
      <div className="flex items-center gap-3 min-w-0">
        <Volume2 className="w-4 h-4 shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-semibold truncate">
            Voice Call · {roomName}
          </p>
          <p className="text-[11px] text-violet-100 truncate">
            {participants.length} in call{speakingCount > 0 ? ` · ${speakingCount} speaking` : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          className="h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span>{isMuted ? 'Unmute' : 'Mute'}</span>
        </button>
        <button
          type="button"
          onClick={onLeave}
          className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <PhoneOff className="w-3.5 h-3.5" />
          <span>Leave</span>
        </button>
      </div>
    </div>
  );
};

export const CallPanel: React.FC<{
  myUid: string;
  participants: CallParticipant[];
  usersMap: Record<string, AppUser>;
  inThisRoomCall: boolean;
  isJoining: boolean;
  isMuted: boolean;
  micNotice: string;
  onJoin: () => void;
  onLeave: () => void;
  onToggleMute: () => void;
}> = ({
  myUid,
  participants,
  usersMap,
  inThisRoomCall,
  isJoining,
  isMuted,
  micNotice,
  onJoin,
  onLeave,
  onToggleMute,
}) => {
  return (
    <div className="bg-white dark:bg-[#14121D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold">Room Voice Call</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            WebRTC peer audio · stays connected while you browse chat or leaderboard
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {inThisRoomCall ? (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                  isMuted
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{isMuted ? 'Muted' : 'Mic On'}</span>
              </button>
              <button
                type="button"
                onClick={onLeave}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <PhoneOff className="w-4 h-4" />
                <span>Leave Call</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isJoining}
              onClick={onJoin}
              className="min-h-[42px] px-5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>{isJoining ? 'Connecting...' : 'Join Voice Call'}</span>
            </button>
          )}
        </div>
      </div>

      {micNotice && (
        <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 rounded-xl">
          {micNotice}
        </p>
      )}

      {participants.length === 0 ? (
        <div className="py-5 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          No one is in the voice call right now. Join to start talking.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {participants.map((p) => {
            const u = usersMap[p.uid];
            const speaking = p.speaking && !p.muted;
            return (
              <div
                key={p.uid}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                  speaking
                    ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/40'
                    : 'border-slate-200 dark:border-slate-800 bg-[#F8F7FB] dark:bg-[#0B0A10]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`rounded-full p-0.5 ${speaking ? 'ring-2 ring-violet-500' : ''}`}>
                    <UserAvatar photoUrl={u?.photoUrl} name={u?.displayName || 'Member'} size="sm" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {u?.displayName || 'Member'}
                      {p.uid === myUid ? ' (You)' : ''}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.muted ? 'Muted' : speaking ? 'Speaking' : 'Listening'}
                    </p>
                  </div>
                </div>
                {p.muted ? (
                  <MicOff className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <Mic className={`w-4 h-4 shrink-0 ${speaking ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400'}`} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
