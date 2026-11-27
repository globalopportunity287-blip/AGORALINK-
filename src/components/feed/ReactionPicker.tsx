import React, { useState } from 'react';
import type { ReactionType } from '../../firebase/types';

export const REACTION_CONFIG: Record<
  ReactionType,
  { label: string; emoji: string; color: string; bgColor: string }
> = {
  like: { label: "J'aime", emoji: '👍', color: 'text-blue-600', bgColor: 'bg-blue-50' },
  love: { label: "J'adore", emoji: '❤️', color: 'text-rose-600', bgColor: 'bg-rose-50' },
  care: { label: 'Solidaire', emoji: '🤗', color: 'text-amber-500', bgColor: 'bg-amber-50' },
  haha: { label: 'Haha', emoji: '😂', color: 'text-yellow-600', bgColor: 'bg-yellow-50' },
  wow: { label: 'Wouah', emoji: '😮', color: 'text-amber-600', bgColor: 'bg-amber-50' },
  sad: { label: 'Triste', emoji: '😢', color: 'text-blue-500', bgColor: 'bg-blue-50' },
  angry: { label: 'Grr', emoji: '😡', color: 'text-orange-600', bgColor: 'bg-orange-50' },
};

interface ReactionPickerProps {
  currentReaction?: ReactionType;
  onSelectReaction: (type: ReactionType) => void;
  onQuickToggle: () => void;
}

export function ReactionPicker({
  currentReaction,
  onSelectReaction,
  onQuickToggle,
}: ReactionPickerProps) {
  const [showPicker, setShowPicker] = useState(false);
  let timer: NodeJS.Timeout | null = null;

  const handleMouseEnter = () => {
    timer = setTimeout(() => {
      setShowPicker(true);
    }, 250);
  };

  const handleMouseLeave = () => {
    if (timer) clearTimeout(timer);
    setShowPicker(false);
  };

  const currentCfg = currentReaction ? REACTION_CONFIG[currentReaction] : null;

  return (
    <div
      className="relative inline-block"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* FLOATING FACEBOOK EMOJI BAR ON HOVER / LONG-PRESS */}
      {showPicker && (
        <div
          className="absolute -top-12 left-0 z-30 flex items-center gap-1.5 px-3 py-1.5 bg-white/95 backdrop-blur-md rounded-full shadow-xl border border-slate-200/90 animate-bounce-subtle"
          onMouseEnter={() => setShowPicker(true)}
          onMouseLeave={handleMouseLeave}
        >
          {(Object.keys(REACTION_CONFIG) as ReactionType[]).map((type) => {
            const item = REACTION_CONFIG[type];
            return (
              <button
                key={type}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectReaction(type);
                  setShowPicker(false);
                }}
                className="group relative text-2xl hover:scale-135 transition-transform duration-150 p-1 flex flex-col items-center"
                title={item.label}
              >
                <span>{item.emoji}</span>
                <span className="absolute -top-7 text-[10px] font-bold text-white bg-slate-900/90 px-1.5 py-0.5 rounded-md opacity-0 group-hover:opacity-100 transition pointer-events-none whitespace-nowrap shadow-xs">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* MAIN BUTTON (J'AIME OU RÉACTION SÉLECTIONNÉE) */}
      <button
        type="button"
        onClick={onQuickToggle}
        className={`flex items-center gap-1.5 font-semibold text-xs px-2.5 py-1.5 rounded-xl transition active:scale-95 ${
          currentCfg
            ? `${currentCfg.color} ${currentCfg.bgColor}`
            : 'text-slate-600 hover:text-blue-600 hover:bg-slate-50'
        }`}
      >
        <span className="text-base leading-none">
          {currentCfg ? currentCfg.emoji : '👍'}
        </span>
        <span>{currentCfg ? currentCfg.label : "J'aime"}</span>
      </button>
    </div>
  );
}
