import React from 'react';
import {
  Camera,
  CheckCheck,
  LayoutGrid,
  MessageSquare,
  Paperclip,
  Phone,
  Play,
  Search,
  Send,
  Smile,
  User,
  Users,
  Video,
} from 'lucide-react';
import { MaterialThemeDefinition } from '../theme/materialThemes';
import { MaterialDecorCorner } from './MaterialDecor';

/**
 * Reusable live miniature messenger preview card rendering any of the 11 physical
 * material themes with its actual bevels, geometry, SVG corner ornaments, chat list,
 * shaped message bubbles, voice waveform player, composer, and bottom dock.
 */
export const MaterialThemePreviewCard: React.FC<{
  theme: MaterialThemeDefinition;
  compact?: boolean;
  className?: string;
}> = ({ theme, compact = false, className = '' }) => {
  const p = theme.preview;

  return (
    <div
      className={`overflow-hidden select-none border-2 transition-transform ${className}`}
      style={{
        borderRadius: p.radiusCard,
        borderColor: p.barBorder,
        boxShadow: '0 8px 22px rgba(10, 14, 24, 0.22)',
      }}
      aria-label={`${theme.name} theme preview`}
    >
      {/* Top Sculpted Bar */}
      <div
        className="relative flex items-center justify-between px-3 py-2 border-b-2 overflow-hidden"
        style={{
          background: p.barBg,
          borderColor: p.barBorder,
          color: p.barText,
        }}
      >
        <MaterialDecorCorner skin={theme.id} position="tl" size="sm" />
        <MaterialDecorCorner skin={theme.id} position="tr" size="sm" />

        <div className="relative z-20 flex items-center gap-1.5 pl-1.5">
          <img
            src="./icons/zapp-logo.png"
            alt="Zapp"
            className="w-5 h-5 rounded-md object-cover shrink-0 border"
            style={{ borderColor: p.highlightColor }}
          />
          <span className="text-xs font-extrabold tracking-tight leading-none">
            Zapp
          </span>
        </div>

        <div className="relative z-20 flex items-center gap-1.5 pr-1">
          <span
            className="w-5 h-5 flex items-center justify-center border"
            style={{
              background: p.tileBg,
              color: p.tileText,
              borderColor: p.barBorder,
              borderRadius: p.radiusButton,
            }}
          >
            <Search className="w-2.5 h-2.5" />
          </span>
          {!compact && (
            <>
              <span
                className="w-5 h-5 flex items-center justify-center border"
                style={{
                  background: p.tileBg,
                  color: p.highlightColor,
                  borderColor: p.barBorder,
                  borderRadius: p.radiusButton,
                }}
              >
                <Phone className="w-2.5 h-2.5" />
              </span>
              <span
                className="w-5 h-5 flex items-center justify-center border"
                style={{
                  background: p.tileBg,
                  color: p.highlightColor,
                  borderColor: p.barBorder,
                  borderRadius: p.radiusButton,
                }}
              >
                <Video className="w-2.5 h-2.5" />
              </span>
            </>
          )}
        </div>
      </div>

      {/* Main Split Body */}
      <div
        className={`grid ${compact ? 'grid-cols-12 min-h-[152px]' : 'grid-cols-1 sm:grid-cols-12 min-h-[214px]'}`}
        style={{ background: p.canvasBg }}
      >
        {/* Left Pane: 4 Nav Tiles + Chat Rows */}
        <div
          className={`${compact ? 'col-span-5 p-1.5 space-y-1.5' : 'sm:col-span-5 p-2 space-y-2'} border-r`}
          style={{ borderColor: p.bubbleInBorder }}
        >
          <div className="grid grid-cols-4 gap-1">
            {[
              { label: 'Chats', Icon: MessageSquare, active: true },
              { label: 'Calls', Icon: Phone, active: false },
              { label: 'Rooms', Icon: Users, active: false },
              { label: 'More', Icon: LayoutGrid, active: false },
            ].map(({ label, Icon, active }) => (
              <div
                key={label}
                className="py-1 flex flex-col items-center justify-center gap-0.5 border"
                style={{
                  background: active ? p.ctaBg : p.tileBg,
                  color: active ? p.ctaText : p.tileText,
                  borderColor: active ? p.ctaBorder : p.tileBorder,
                  borderRadius: p.radiusButton,
                }}
              >
                <Icon className="w-2.5 h-2.5" />
                {!compact && <span className="text-[7px] font-bold leading-none">{label}</span>}
              </div>
            ))}
          </div>

          <div className="space-y-1">
            {/* Selected Chat Row */}
            <div
              className="px-1.5 py-1 flex items-center gap-1.5 border"
              style={{
                background: p.selectedRowBg,
                color: p.selectedRowText,
                borderColor: p.selectedRowBorder,
                borderRadius: p.radiusButton,
              }}
            >
              <span
                className="w-5 h-5 rounded-full text-[8px] font-bold flex items-center justify-center shrink-0 border"
                style={{
                  background: p.barBg,
                  color: p.barText,
                  borderColor: p.highlightColor,
                }}
              >
                AK
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9px] font-bold truncate">Ali Khan</span>
                  <span
                    className="w-3.5 h-3.5 rounded-full text-[7px] font-bold flex items-center justify-center shrink-0"
                    style={{ background: p.badgeBg, color: p.badgeText }}
                  >
                    2
                  </span>
                </div>
                {!compact && <span className="block text-[8px] opacity-85 truncate">Great! See you</span>}
              </div>
            </div>

            {/* Second Row */}
            <div
              className="px-1.5 py-1 flex items-center gap-1.5 border"
              style={{
                background: p.bubbleInBg,
                color: p.bubbleInText,
                borderColor: p.bubbleInBorder,
                borderRadius: p.radiusButton,
              }}
            >
              <span
                className="w-5 h-5 rounded-full text-[8px] font-bold flex items-center justify-center shrink-0"
                style={{ background: p.badgeBg, color: p.badgeText }}
              >
                SF
              </span>
              <div className="min-w-0 flex-1">
                <span className="block text-[9px] font-semibold truncate">Sara Fatima</span>
                {!compact && <span className="block text-[8px] opacity-75 truncate">Ready for call</span>}
              </div>
            </div>
          </div>
        </div>

        {/* Right Pane: Shaped Material Bubbles + Voice Waveform + Composer */}
        <div className={`${compact ? 'col-span-7' : 'sm:col-span-7'} flex flex-col justify-between`}>
          <div className={`${compact ? 'p-1.5 space-y-1.5' : 'p-2.5 space-y-2'} flex-1`}>
            {/* Incoming Bubble */}
            <div className="flex justify-start">
              <div
                className="px-2 py-1 text-[9px] font-medium max-w-[84%] border"
                style={{
                  background: p.bubbleInBg,
                  color: p.bubbleInText,
                  borderColor: p.bubbleInBorder,
                  borderRadius: p.radiusBubbleIn,
                }}
              >
                Assalam-o-Alaikum!
              </div>
            </div>

            {/* Outgoing Bubble */}
            <div className="flex justify-end">
              <div
                className="px-2 py-1 text-[9px] font-medium max-w-[86%] border flex flex-col items-end"
                style={{
                  background: p.bubbleOutBg,
                  color: p.bubbleOutText,
                  borderColor: p.bubbleOutBorder,
                  borderRadius: p.radiusBubbleOut,
                }}
              >
                <span>Looks amazing!</span>
                <span className="inline-flex items-center gap-0.5 text-[7px] opacity-85 mt-0.5">
                  9:12 <CheckCheck className="w-2.5 h-2.5" />
                </span>
              </div>
            </div>

            {/* Voice Message Bar */}
            <div className="flex justify-end">
              <div
                className="px-1.5 py-1 flex items-center gap-1.5 border max-w-[88%]"
                style={{
                  background: p.bubbleOutBg,
                  color: p.bubbleOutText,
                  borderColor: p.bubbleOutBorder,
                  borderRadius: p.radiusBubbleOut,
                }}
              >
                <span
                  className="w-4 h-4 flex items-center justify-center shrink-0 border"
                  style={{
                    background: p.ctaBg,
                    color: p.ctaText,
                    borderColor: p.ctaBorder,
                    borderRadius: p.radiusButton,
                  }}
                >
                  <Play className="w-2 h-2 fill-current ml-0.5" />
                </span>
                <div className="flex items-center gap-[1.5px] h-3">
                  {[35, 72, 48, 94, 62, 85, 42, 74, 54, 88].map((h, i) => (
                    <span
                      key={i}
                      className="w-[2px] rounded-full bg-current opacity-85"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
                <span className="text-[7px] font-semibold tabular-nums opacity-90">0:12</span>
              </div>
            </div>
          </div>

          {/* Sculpted Composer */}
          <div
            className="px-1.5 py-1 flex items-center gap-1 border-t"
            style={{ background: p.barBg, borderColor: p.barBorder }}
          >
            <div
              className="flex-1 rounded-full px-2 py-0.5 flex items-center gap-1 border min-w-0"
              style={{
                background: p.composerInputBg,
                borderColor: p.composerInputBorder,
                color: p.composerInputText,
              }}
            >
              <Smile className="w-2.5 h-2.5 shrink-0" style={{ color: p.highlightColor }} />
              <span className="text-[8px] opacity-80 flex-1 truncate">Message...</span>
              {!compact && <Paperclip className="w-2.5 h-2.5 opacity-75 shrink-0" />}
              {!compact && <Camera className="w-2.5 h-2.5 opacity-75 shrink-0" />}
            </div>
            <span
              className="w-5 h-5 flex items-center justify-center shrink-0 border"
              style={{
                background: p.ctaBg,
                color: p.ctaText,
                borderColor: p.ctaBorder,
                borderRadius: p.radiusButton,
              }}
            >
              <Send className="w-2.5 h-2.5" />
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Sculpted Navigation Dock */}
      {!compact && (
        <div
          className="relative px-3 py-1 border-t-2 overflow-hidden"
          style={{
            background: p.barBg,
            borderColor: p.barBorder,
          }}
        >
          <MaterialDecorCorner skin={theme.id} position="bl" size="sm" />
          <MaterialDecorCorner skin={theme.id} position="br" size="sm" />
          <div className="relative z-20 grid grid-cols-4 gap-1.5 max-w-xs mx-auto">
            {[
              { label: 'Chats', Icon: MessageSquare, active: true },
              { label: 'Calls', Icon: Phone, active: false },
              { label: 'Rooms', Icon: Users, active: false },
              { label: 'Profile', Icon: User, active: false },
            ].map(({ label, Icon, active }) => (
              <div
                key={label}
                className="flex flex-col items-center justify-center py-0.5 border"
                style={{
                  background: active ? p.ctaBg : 'transparent',
                  color: active ? p.ctaText : p.barText,
                  borderColor: active ? p.ctaBorder : 'transparent',
                  borderRadius: p.radiusButton,
                }}
              >
                <Icon className="w-2.5 h-2.5" />
                <span className="text-[7px] font-bold leading-tight">{label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
