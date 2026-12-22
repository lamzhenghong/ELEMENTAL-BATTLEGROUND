import React, { useRef } from 'react';
import type { ElementType } from '../types';
import { ELEMENT_VISUALS } from '../utils/elementVisualLanguage';
import { Sword, Zap, Sparkles, RefreshCw, ShieldAlert } from 'lucide-react';
import type { MobileControlId } from '../utils/mobileControlLayout';

interface MobileControlsProps {
  onAttack: () => void;
  onSkill: () => void;
  onUltimate: () => void;
  onDodge: () => void;
  onParry: () => void;
  onParryEnd?: (cancelled: boolean) => void;
  isParrying: boolean;
  skillCooldown: number;
  skillRecharge?: number;
  dodgeCooldown: number;
  stamina: number;
  parryCooldown: number;
  ultimateEnergy: number;
  ultimateMaxEnergy: number;
  activeElement: ElementType;
  layoutStyles: Record<MobileControlId, React.CSSProperties>;
}

export default function MobileControls({
  onAttack,
  onSkill,
  onUltimate,
  onDodge,
  onParry,
  onParryEnd,
  isParrying,
  skillCooldown,
  skillRecharge = skillCooldown > 0 ? 0 : 100,
  dodgeCooldown,
  stamina,
  parryCooldown,
  ultimateEnergy,
  ultimateMaxEnergy,
  activeElement,
  layoutStyles,
}: MobileControlsProps) {
  
  const parryPointer = useRef<number | null>(null);
  const elemColor = ELEMENT_VISUALS[activeElement].color;
  const ultReady = ultimateEnergy >= ultimateMaxEnergy;
  const ultPercent = ultReady ? 100 : Math.min(99, Math.floor(100 * ultimateEnergy / ultimateMaxEnergy));
  const dashBlocked = dodgeCooldown > 0 || stamina < 20;

  const release = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== parryPointer.current) return;
    parryPointer.current = null;
    onParryEnd?.(event.type !== 'pointerup');
  };

  // Helper to trigger actions immediately on pointer down for fast responsive gaming
  const handleAction = (e: React.PointerEvent<HTMLButtonElement>, callback: () => void) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    e.preventDefault();
    callback();
  };

  return (
    <div 
      className="mobile-combat-controls pointer-events-none fixed inset-0 z-50 select-none touch-none"
      onPointerDown={(e) => e.stopPropagation()} // Stop propagation to canvas
    >
      {/* 1. Attack Button (Center, largest) */}
      <button
        type="button" aria-label="Strike"
        data-control="strike"
        onClick={e => { if (!e.detail) onAttack(); }}
        onPointerDown={(e) => handleAction(e, onAttack)}
        className="pointer-events-auto fixed bg-[#0d131f]/80 border border-white/20 active:bg-white/10 text-white rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer overflow-hidden z-20"
        style={{
          width: '72px',
          height: '72px',
          boxShadow: `0 0 12px rgba(255, 255, 255, 0.15), inset 0 0 8px rgba(255, 255, 255, 0.05)`,
          touchAction: 'none',
          ...layoutStyles.attack,
        }}
      >
        <Sword className="w-8 h-8 text-slate-100" />
      </button>

      {/* 2. Elemental Skill Button (Top) */}
      <button
        onPointerDown={(e) => {
          if (skillCooldown <= 0) {
            handleAction(e, onSkill);
          } else {
            e.stopPropagation();
          }
        }}
        type="button" aria-label="Skill"
        data-control="skill"
        data-cooling={skillCooldown > 0}
        data-ready={skillCooldown <= 0}
        title={skillCooldown > 0 ? `Skill cooldown: ${Math.ceil(skillCooldown)}s` : 'Skill ready'}
        onClick={e => { if (!e.detail) onSkill(); }}
        disabled={skillCooldown > 0}
        className="pointer-events-auto fixed rounded-full flex flex-col items-center justify-center active:scale-95 transition-colors cursor-pointer border overflow-hidden bg-[#0d131f]/80 disabled:border-white/15 z-20"
        style={{
          width: '44px',
          height: '44px',
          borderColor: `${elemColor}80`,
          color: skillCooldown > 0 ? '#64748b' : elemColor,
          boxShadow: skillCooldown > 0 ? 'none' : `0 0 15px ${elemColor}40, inset 0 0 8px ${elemColor}15`,
          touchAction: 'none',
          ...layoutStyles.skill,
        }}
      >
        <span className="mobile-skill-charge" aria-hidden="true" style={{ '--charge': `${skillRecharge}%`, '--skill-ink': elemColor } as React.CSSProperties} />
        <Zap className="w-4 h-4 relative" />
        <span className="text-[9px] font-bold mt-0.5 leading-none">SKILL</span>
        {skillCooldown > 0 && (
          <div className="absolute inset-1 rounded-full bg-[#0d131f]/90 flex items-center justify-center text-xs font-mono font-black text-slate-100">
            {Math.ceil(skillCooldown)}s
          </div>
        )}
      </button>

      {/* 3. Parry/Block Button (Left) */}
      <button
        type="button" aria-label="Parry" aria-pressed={isParrying}
        data-control="parry"
        data-cooling={parryCooldown > 0}
        onPointerDown={e => {
          if (parryCooldown > 0 || parryPointer.current !== null || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          parryPointer.current = e.pointerId;
          handleAction(e, onParry);
        }}
        onClick={e => {
          if (!e.detail && parryCooldown <= 0) {
            onParry();
            onParryEnd?.(false);
          }
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        aria-disabled={parryCooldown > 0}
        className="pointer-events-auto fixed rounded-full flex flex-col items-center justify-center active:scale-95 transition-colors cursor-pointer border overflow-hidden bg-[#0d131f]/80 disabled:border-white/15 z-20"
        style={{
          width: '44px',
          height: '44px',
          borderColor: parryCooldown > 0 ? 'rgba(255,255,255,0.05)' : 'rgba(6, 182, 212, 0.6)',
          color: parryCooldown > 0 ? '#64748b' : '#22d3ee',
          boxShadow: parryCooldown > 0 ? 'none' : '0 0 15px rgba(6, 182, 212, 0.4), inset 0 0 8px rgba(6, 182, 212, 0.1)',
          touchAction: 'none',
          ...layoutStyles.parry,
        }}
      >
        <ShieldAlert className="w-4 h-4" />
        <span className="text-[9px] font-bold mt-0.5 leading-none">{isParrying ? 'Guard' : 'Parry'}</span>
        {parryCooldown > 0 && !isParrying && (
          <div className="absolute inset-0 bg-[#0d131f]/90 flex items-center justify-center text-xs font-mono font-black text-red-400">
            {Math.ceil(parryCooldown)}s
          </div>
        )}
      </button>

      {/* 4. Dash/Dodge Button (Bottom) */}
      <button
        onPointerDown={(e) => {
          if (!dashBlocked) {
            handleAction(e, onDodge);
          } else {
            e.stopPropagation();
          }
        }}
        type="button" aria-label="Dash"
        title={`Dash · ${stamina}/100 stamina`}
        data-control="dash"
        data-cooling={dodgeCooldown > 0}
        onClick={e => { if (!e.detail) onDodge(); }}
        disabled={dashBlocked}
        className="pointer-events-auto fixed rounded-full flex flex-col items-center justify-center active:scale-95 transition-colors cursor-pointer border overflow-hidden bg-[#0d131f]/80 disabled:border-white/15 z-20"
        style={{
          width: '44px',
          height: '44px',
          borderColor: dodgeCooldown > 0 ? 'rgba(255,255,255,0.05)' : 'rgba(16, 185, 129, 0.6)',
          color: dashBlocked ? '#94a3b8' : '#34d399',
          boxShadow: dashBlocked ? 'none' : '0 0 15px rgba(16, 185, 129, 0.4), inset 0 0 8px rgba(16, 185, 129, 0.1)',
          touchAction: 'none',
          ...layoutStyles.dash,
        }}
      >
        <span className="mobile-dash-charge" data-low={stamina < 20} style={{ '--charge': `${stamina}%` } as React.CSSProperties} aria-hidden="true" />
        <RefreshCw className="w-4 h-4 relative" />
        <span className="relative text-[9px] font-bold mt-0.5 leading-none">{stamina < 20 ? 'LOW' : 'DASH'}</span>
        {dodgeCooldown > 0 && (
          <div className="absolute inset-0 bg-[#0d131f]/90 flex items-center justify-center text-xs font-mono font-black text-red-400">
            {Math.ceil(dodgeCooldown)}s
          </div>
        )}
      </button>

      {/* 5. Ultimate Burst Button (Right) */}
      <button
        type="button" aria-label={`Burst ${ultPercent}%`}
        data-control="burst"
        data-ready={ultReady}
        onClick={e => { if (!e.detail) onUltimate(); }}
        onPointerDown={(e) => handleAction(e, onUltimate)}
        className="pointer-events-auto fixed rounded-full flex flex-col items-center justify-center active:scale-95 transition-colors cursor-pointer border overflow-hidden bg-[#0d131f]/80 z-20"
        style={{
          width: '44px',
          height: '44px',
          borderColor: ultReady ? '#eab308' : 'rgba(255, 255, 255, 0.3)',
          color: ultReady ? '#fbbf24' : '#e2e8f0',
          boxShadow: ultReady 
            ? '0 0 15px rgba(234, 179, 8, 0.4), inset 0 0 8px rgba(234, 179, 8, 0.1)' 
            : '0 0 12px rgba(255, 255, 255, 0.15), inset 0 0 6px rgba(255, 255, 255, 0.05)',
          touchAction: 'none',
          ...layoutStyles.ultimate,
        }}
      >
        <span className="mobile-burst-charge" style={{ '--charge': `${ultPercent}%` } as React.CSSProperties} aria-hidden="true" />
        <Sparkles className="w-4 h-4 relative" />
        <span className="relative text-[9px] font-bold mt-0.5 leading-none">{ultPercent}%</span>
      </button>
    </div>
  );
}
