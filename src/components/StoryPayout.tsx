import { Award, BookOpen, Check, Coins, ShieldAlert, Sparkles } from 'lucide-react';
import type { getStoryPayout } from '../utils/storySettlement';

export default function StoryPayout({ payout }: { payout: ReturnType<typeof getStoryPayout> }) {
  if (!payout.firstClear) {
    return (
      <p className="flex items-center gap-2 border-t border-white/10 pt-3 text-left text-xs text-slate-300">
        <Check className="size-4 shrink-0 text-emerald-300" /> First-clear rewards already collected.
      </p>
    );
  }
  return (
    <div className="space-y-2 text-left">
      <h4 className="text-[11px] text-slate-300 uppercase font-black font-mono">First-clear rewards</h4>
      <div className="flex flex-wrap gap-2 text-xs font-bold">
        {payout.gems > 0 && (
          <span className="flex items-center gap-1.5 rounded border border-cyan-400/20 bg-cyan-950/40 px-2 py-1.5 text-cyan-200">
            <Sparkles className="size-4" />+{payout.gems} Gems
          </span>
        )}
        {payout.mora > 0 && (
          <span className="flex items-center gap-1.5 rounded border border-amber-400/20 bg-amber-950/30 px-2 py-1.5 text-amber-200">
            <Coins className="size-4" />+{payout.mora.toLocaleString()} Mora
          </span>
        )}
        {payout.wit > 0 && (
          <span className="flex items-center gap-1.5 rounded border border-indigo-400/20 bg-indigo-950/40 px-2 py-1.5 text-indigo-200">
            <Award className="size-4" />+{payout.wit} Hero's Wit
          </span>
        )}
        {payout.materials > 0 && (
          <span className="flex items-center gap-1.5 rounded border border-purple-400/20 bg-purple-950/40 px-2 py-1.5 text-purple-200">
            <ShieldAlert className="size-4" />+{payout.materials} Spore Catalysts
          </span>
        )}
      </div>
      {payout.lore && (
        <p className="flex items-center gap-2 text-xs text-slate-300">
          <BookOpen className="size-4 shrink-0 text-amber-300" />Story relic: {payout.lore}
        </p>
      )}
    </div>
  );
}
