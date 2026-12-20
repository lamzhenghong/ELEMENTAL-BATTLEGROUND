import React from 'react';
import { X, Sparkles } from 'lucide-react';
import { ElementType } from '../types';
import { ELEMENTAL_REACTIONS } from '../data/elementalReactions';
import ElementSigil from './ElementSigil';
import { ELEMENT_VISUALS } from '../utils/elementVisualLanguage';

interface ElementalReactionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ElementalReactionsModal({ isOpen, onClose }: ElementalReactionsModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div 
        className="relative w-full max-w-4xl bg-gradient-to-b from-[#111625] to-[#070911] border border-white/10 rounded-2xl p-6 md:p-8 shadow-[0_20px_50px_rgba(99,102,241,0.25)] flex flex-col max-h-[85vh] overflow-hidden"
        id="reactions_cheat_sheet_modal_body" role="dialog" aria-modal="true" aria-label="Elemental Reactions"
      >
        {/* Glow decoration */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex justify-between items-center pb-5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/10 border border-indigo-500/30 rounded-xl text-indigo-400 animate-pulse">
              <Sparkles className="w-5 h-5 md:w-6 md:h-6" />
            </div>
            <div>
              <h3 className="text-xl md:text-2xl font-black text-slate-100 uppercase tracking-widest font-display">
                Elemental Reactions
              </h3>
              <p className="text-xs text-slate-400 font-mono uppercase mt-0.5">
                Element pairs and combat effects
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-100 bg-white/5 hover:bg-white/10 border border-white/5 rounded-xl cursor-pointer transition-all duration-150"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body Scrolling Content */}
        <div className="flex-1 overflow-y-auto py-6 pr-2 space-y-6">
          
          {/* Reaction Grid list */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ELEMENTAL_REACTIONS.map((rx) => (
              <div 
                key={rx.id}
                className={`p-5 rounded-xl bg-gradient-to-br ${rx.colorClass} border ${rx.badgeBorder} shadow-lg space-y-3 flex flex-col justify-between`}
              >
                <div>
                  <div className="flex justify-between items-start gap-2 border-b border-white/5 pb-2">
                    <div>
                      <h4 className="text-base font-black uppercase tracking-wider font-display">
                        {rx.name}
                      </h4>
                      <p className="text-[11px] font-mono uppercase text-slate-400 mt-0.5">
                        {rx.effect}
                      </p>
                    </div>
                    {/* Elements loop */}
                    <div className="flex items-center gap-1 bg-black/45 px-2 py-1 rounded-lg border border-white/10 shrink-0">
                      {rx.elements.map((el, i) => (
                        <div 
                          key={i} 
                          title={el}
                          className="flex items-center gap-1 text-[10px] uppercase font-black font-mono px-1.5 py-0.5 rounded-md border bg-black/35"
                          style={{ color: ELEMENT_VISUALS[el].pale, borderColor: `${ELEMENT_VISUALS[el].color}55` }}
                        >
                          <ElementSigil element={el} className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden sm:inline text-[9px]">{el}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <p className="text-sm text-slate-300 mt-3 leading-relaxed">
                    {rx.desc}
                  </p>
                </div>

                {/* Multiplier Badge Info */}
                <div className="pt-2 flex justify-between items-center text-xs">
                  <span className="text-xs text-slate-500 font-mono font-bold uppercase">Multiplication Factor:</span>
                  <span className="font-mono text-xs font-black bg-black/50 border border-white/10 rounded px-2.5 py-1 text-slate-100 uppercase tracking-tight">
                    {rx.multiplier}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Quick guide and instructional footer */}
          <div className="bg-white/[0.02] border border-white/5 p-5 rounded-xl space-y-2">
            <h5 className="text-xs font-black text-amber-400 uppercase tracking-widest font-mono">
              ★ Combat Synergy Primer
            </h5>
            <p className="text-xs text-slate-400 leading-relaxed font-sans">
              To trigger reactions, apply initial elemental states using one character's elemental skill / ultimate, then quickly swap characters with Roster keys <b className="text-[#a855f7] bg-white/5 px-1 py-0.5 rounded text-[10px] font-mono">1, 2, 3, 4</b> and hit the affected slime with a different element type!
              Colliding elements results in instantaneous micro-detonations, massive flat bonus integers, freeze controls, or shock arrays.
            </p>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="pt-4 border-t border-white/10 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="w-full sm:w-auto bg-indigo-700 hover:bg-indigo-600 border border-indigo-500/20 text-white font-black text-xs uppercase tracking-widest px-6 py-3 rounded-xl cursor-pointer active:scale-95 transition-all text-center"
          >
            Acknowledge & Close
          </button>
        </div>

      </div>
    </div>
  );
}
