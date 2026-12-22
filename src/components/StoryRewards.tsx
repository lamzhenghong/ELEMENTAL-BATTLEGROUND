import React from 'react';
import { Star, Trophy, CheckCircle2, Clock3, ArrowRight, CircleX } from 'lucide-react';
import type { getStoryPayout } from '../utils/storySettlement';
import StoryPayout from './StoryPayout';
import { motion, useReducedMotion } from 'motion/react';
import { formatCombatDuration } from '../utils/combatSessionPresentation';

interface StoryRewardsProps {
  title: string;
  progressLabel: string;
  payout: ReturnType<typeof getStoryPayout>;
  starsEarned: number;
  deathsCount: number;
  durationSecs: number;
  bestTimeSecs?: number;
  isNewRecord: boolean;
  onProceed: () => void;
}

export default function StoryRewards({
  title,
  progressLabel,
  payout,
  starsEarned,
  deathsCount,
  durationSecs,
  bestTimeSecs,
  isNewRecord,
  onProceed
}: StoryRewardsProps) {
  const reduced = useReducedMotion();
  return (
    <div role="dialog" aria-modal="true" aria-label="Stage cleared" className="battle-result fixed inset-0 z-55 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <motion.div
        initial={reduced ? false : { opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="battle-result-panel p-5 md:p-6 max-w-md w-full text-center flex flex-col max-h-[calc(100dvh-2rem)] relative overflow-hidden"
      >
        {/* Scrollable contents area */}
        <div className="battle-result__content min-h-0 flex-1 overflow-y-auto space-y-4 md:space-y-6 pr-1 scrollbar-thin mb-4">
          {/* Triumphant Header Icon */}
          <div className="battle-result__crest w-16 h-16 flex items-center justify-center mx-auto mt-2 battle-result__trophy">
            <Trophy className="w-8 h-8 text-amber-400" />
          </div>

          {/* Clear title */}
          <div className="battle-result__title space-y-1">
            <h3 className="text-2xl md:text-3xl font-black text-amber-400 font-display tracking-widest uppercase">
              STAGE CLEARED!
            </h3>
            <p className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">
              {progressLabel}<br /><span className="text-xs text-slate-200">{title}</span>
            </p>
          </div>

          {/* Stars calculation display */}
          <div className="battle-result__goals bg-black/45 p-4 rounded-xl border border-white/5 space-y-3">
            <div className="flex justify-center gap-2" aria-label={`${starsEarned} of 3 stars earned`}>
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  className={`w-8 h-8 ${
                    s <= starsEarned
                      ? 'text-amber-400 fill-amber-400 battle-result__star'
                      : 'text-slate-700'
                  }`}
                />
              ))}
            </div>

            {/* Checklist breakdown */}
            <div className="text-left text-[11px] space-y-2 mt-2 font-mono">
              <div className="flex items-center justify-between text-slate-300">
                <span>Clear stage</span>
                <span className="text-emerald-400 font-bold uppercase inline-flex items-center gap-1"><CheckCircle2 size={12} /> SUCCESS</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>No fallen heroes</span>
                <span className={`inline-flex items-center gap-1 ${deathsCount === 0 ? 'text-emerald-400 font-bold uppercase' : 'text-slate-300 uppercase'}`}>
                  {deathsCount === 0 ? <CheckCircle2 size={12} aria-hidden="true"/> : <CircleX size={12} aria-hidden="true"/>}
                  {deathsCount === 0 ? 'SUCCESS' : `FAILED (${deathsCount} KO)`}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Under 1 minute</span>
                <span className={`inline-flex items-center gap-1 ${durationSecs < 60 ? 'text-emerald-400 font-bold uppercase' : 'text-slate-300 uppercase'}`}>
                  {durationSecs < 60 ? <CheckCircle2 size={12} aria-hidden="true"/> : <CircleX size={12} aria-hidden="true"/>}
                  {durationSecs < 60 ? `SUCCESS (${durationSecs}s)` : `FAILED (${durationSecs}s)`}
                </span>
              </div>
            </div>
          </div>

          <div className="battle-result__time grid grid-cols-2 gap-2 text-left font-mono text-sm">
            <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/10 p-2.5">
              <span className="flex items-center gap-1 text-[10px] uppercase text-slate-300"><Clock3 size={12} /> CLEAR TIME</span>
              <span className="font-black text-cyan-300">{formatCombatDuration(durationSecs)}</span>
            </div>
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-2.5">
              <span className="block text-[10px] uppercase text-slate-300">BEST TIME</span>
              <span className="font-black text-amber-300">{formatCombatDuration(bestTimeSecs ?? durationSecs)}</span>
            </div>
            {isNewRecord && (
              <div className="col-span-2 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-2 text-center font-black uppercase text-emerald-300">
                NEW RECORD
              </div>
            )}
          </div>

          <StoryPayout payout={payout} />
        </div>

        {/* Proceed Button */}
        <button
          autoFocus onClick={onProceed} data-feedback-cue="confirm"
          className="battle-result-action w-full min-h-11 p-3.5 font-black text-xs uppercase transition-colors cursor-pointer shrink-0 flex items-center justify-center gap-2"
        >
          Confirm & Proceed <ArrowRight size={15} />
        </button>
      </motion.div>
    </div>
  );
}
