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
import { WoodenLeafCorner } from './WoodenNatureDecor';

/**
 * Rich miniature preview reproducing the Wooden Nature reference mockup:
 * carved wooden planks, green corner leaves, custom Zapp logo,
 * 4 rounded 3D nav tiles, cream chat list with golden selected row,
 * parchment pine-accented chat bubbles, voice waveform, composer, and dock.
 */
export const WoodenNaturePreviewCard: React.FC<{ className?: string }> = ({ className = '' }) => {
  return (
    <div
      className={`rounded-2xl overflow-hidden border-[2.5px] border-[#382013] shadow-[0_8px_22px_rgba(56,32,19,0.28)] select-none ${className}`}
      aria-label="Wooden Nature theme preview"
    >
      {/* Top Wood Plank Header */}
      <div className="wn-wood-plank relative flex items-center justify-between px-3 py-2 border-b-2 border-[#382013] overflow-hidden">
        <WoodenLeafCorner position="tl" size="sm" />
        <WoodenLeafCorner position="tr" size="sm" />

        <div className="relative z-20 flex items-center gap-1.5 pl-2">
          <img
            src="./icons/zapp-logo.png"
            alt="Zapp"
            className="w-6 h-6 rounded-lg object-cover shrink-0 border border-[#ffd97a]/75 shadow-[0_2px_5px_rgba(34,15,5,0.5)]"
          />
          <span className="text-sm font-extrabold tracking-tight text-[#fffdf7] drop-shadow-[0_2px_2px_rgba(34,15,5,0.75)]">
            Zapp
          </span>
        </div>

        <div className="relative z-20 flex items-center gap-2 pr-2">
          <span className="w-6 h-6 rounded-full bg-[#4c240c] border border-[#ffd97a]/65 flex items-center justify-center text-[#fff4df]">
            <Search className="w-3 h-3" />
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#4c240c]/85 border border-[#ffd97a]/40 text-[10px] font-semibold text-[#fff7e6]">
            <span className="w-2 h-2 rounded-full bg-[#43a047]" />
            Ali Khan
          </span>
          <span className="hidden sm:flex w-6 h-6 rounded-full bg-[#4c240c] border border-[#ffd97a]/55 items-center justify-center text-[#ffca45]">
            <Phone className="w-3 h-3" />
          </span>
          <span className="hidden sm:flex w-6 h-6 rounded-full bg-[#4c240c] border border-[#ffd97a]/55 items-center justify-center text-[#ffca45]">
            <Video className="w-3 h-3" />
          </span>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="grid grid-cols-1 sm:grid-cols-12 min-h-[210px]">
        {/* Left: Tabs + Chat List */}
        <div className="sm:col-span-5 wn-parchment border-b-2 sm:border-b-0 sm:border-r-2 border-[#8f5120] p-2 space-y-2">
          {/* 4 Rounded 3D Wood Tiles */}
          <div className="grid grid-cols-4 gap-1">
            {[
              { label: 'Chats', Icon: MessageSquare, active: true },
              { label: 'Calls', Icon: Phone, active: false },
              { label: 'Rooms', Icon: Users, active: false },
              { label: 'More', Icon: LayoutGrid, active: false },
            ].map(({ label, Icon, active }) => (
              <div
                key={label}
                className={`rounded-lg py-1 flex flex-col items-center justify-center gap-0.5 ${
                  active ? 'wn-gold-btn' : 'wn-wood-tile'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span className="text-[8px] font-bold leading-none">{label}</span>
              </div>
            ))}
          </div>

          {/* Chat Rows */}
          <div className="space-y-1">
            {/* Selected Golden Row */}
            <div className="wn-chat-row-selected rounded-lg px-2 py-1.5 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-[#663515] border border-[#fff7e6] text-[#ffca45] text-[9px] font-bold flex items-center justify-center shrink-0">
                AK
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-[#382013] truncate">Ali Khan</span>
                  <span className="text-[8px] font-semibold text-[#663515]">9:20 AM</span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9px] text-[#382013]/85 truncate">Great! See you soon</span>
                  <span className="wn-unread-badge w-3.5 h-3.5 rounded-full text-[8px] font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                </div>
              </div>
            </div>

            {/* Normal Cream Row */}
            <div className="rounded-lg px-2 py-1.5 flex items-center gap-2 border-b border-[#a85d22]/20 bg-[#fff7e6]/70">
              <span className="w-6 h-6 rounded-full bg-[#398b36] border border-[#fff7e6] text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                FG
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-[#382013] truncate">Family Group</span>
                  <span className="text-[8px] text-[#663515]">8:45 AM</span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9px] text-[#663515] truncate">Insha&apos;Allah kal milte hain</span>
                  <span className="wn-unread-badge w-3.5 h-3.5 rounded-full text-[8px] font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                </div>
              </div>
            </div>

            {/* Quiet Row */}
            <div className="rounded-lg px-2 py-1.5 flex items-center gap-2 bg-[#fff7e6]/55">
              <span className="w-6 h-6 rounded-full bg-[#a85d22] border border-[#fff7e6] text-[#fff7e6] text-[9px] font-bold flex items-center justify-center shrink-0">
                SF
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-[#382013] truncate">Sara Fatima</span>
                  <span className="text-[8px] text-[#663515]">Yesterday</span>
                </div>
                <span className="text-[9px] text-[#663515] truncate block">Thank you!</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Cream Parchment Chat Thread */}
        <div className="sm:col-span-7 flex flex-col justify-between wn-parchment">
          <div className="p-2.5 space-y-2 flex-1">
            {/* Incoming Cream Bubble */}
            <div className="flex justify-start">
              <div className="wn-bubble-in px-2.5 py-1.5 rounded-xl rounded-bl-sm text-[10px] font-medium max-w-[78%]">
                Assalam-o-Alaikum bhai!
              </div>
            </div>

            {/* Outgoing Carved Wood Bubble */}
            <div className="flex justify-end">
              <div className="wn-bubble-out px-2.5 py-1.5 rounded-xl rounded-br-sm text-[10px] font-medium max-w-[82%] flex flex-col items-end">
                <span>Wa-Alaikum-Assalam! Kaise hain?</span>
                <span className="inline-flex items-center gap-0.5 text-[8px] text-[#ffe8ad] mt-0.5">
                  9:12 AM <CheckCheck className="w-2.5 h-2.5" />
                </span>
              </div>
            </div>

            {/* Outgoing Voice Message Bar */}
            <div className="flex justify-end">
              <div className="wn-bubble-out px-2 py-1.5 rounded-xl rounded-br-sm flex items-center gap-2 max-w-[85%]">
                <span className="w-5 h-5 rounded-full bg-[#ffca45] text-[#382013] flex items-center justify-center shrink-0">
                  <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                </span>
                <div className="flex items-center gap-[2px] h-4">
                  {[35, 70, 50, 95, 65, 85, 40, 75, 55, 90, 45, 60, 35].map((h, i) => (
                    <span
                      key={i}
                      className="w-[2px] rounded-full bg-white/90"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
                <span className="text-[8px] font-semibold tabular-nums text-[#ffe8ad]">0:12</span>
              </div>
            </div>
          </div>

          {/* Recessed Wooden Composer */}
          <div className="wn-wood-plank px-2 py-1.5 flex items-center gap-1.5 border-t border-[#382013]">
            <div className="flex-1 rounded-full bg-[#4f260d] border border-[#8a4d1d] px-2 py-1 flex items-center gap-1.5 text-[#fff0d2]">
              <Smile className="w-3 h-3 text-[#ffca45] shrink-0" />
              <span className="text-[9px] opacity-80 flex-1 truncate">Type a message...</span>
              <Paperclip className="w-2.5 h-2.5 opacity-80 shrink-0" />
              <Camera className="w-2.5 h-2.5 opacity-80 shrink-0" />
            </div>
            <span className="wn-gold-btn w-6 h-6 rounded-full flex items-center justify-center shrink-0">
              <Send className="w-2.5 h-2.5" />
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Wooden Navigation Dock */}
      <div className="wn-wood-plank relative px-3 py-1.5 border-t-2 border-[#382013] overflow-hidden">
        <WoodenLeafCorner position="bl" size="sm" />
        <WoodenLeafCorner position="br" size="sm" />
        <div className="relative z-20 grid grid-cols-4 gap-2 max-w-xs mx-auto">
          {[
            { label: 'Chats', Icon: MessageSquare, active: true },
            { label: 'Calls', Icon: Phone, active: false },
            { label: 'Rooms', Icon: Users, active: false },
            { label: 'Profile', Icon: User, active: false },
          ].map(({ label, Icon, active }) => (
            <div
              key={label}
              className={`flex flex-col items-center justify-center py-1 rounded-lg ${
                active
                  ? 'wn-gold-btn text-[#382013]'
                  : 'text-[#fff4df]'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span className="text-[8px] font-bold leading-tight">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
