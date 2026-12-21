import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useGameOverlay } from './ui/useGameOverlay';
import { useTitleDialog } from './ui/useTitleDialog';
import { X, Check, Lock, Gift, Sparkles, Star, Shield, Coins, Timer } from 'lucide-react';
import { motion } from 'motion/react';
import { AetheriaAudioEngine } from '../utils/audio';

interface LoginRewardModalProps {
  isOpen: boolean;
  onClose: () => void;
  claimedDays: number[];
  unlockedDaysCount: number;
  nextRewardUnlockTime: number;
  onClaimDay: (day: number) => void;
}

export default function LoginRewardModal({ 
  isOpen, 
  onClose, 
  claimedDays, 
  unlockedDaysCount, 
  nextRewardUnlockTime, 
  onClaimDay 
}: LoginRewardModalProps) {
  const [timeLeft, setTimeLeft] = useState<string>('');
  useGameOverlay(isOpen);
  const dialog = useTitleDialog(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    if (claimedDays.length >= 7) {
      setTimeLeft('All rewards claimed!');
      return;
    }

    const updateTimer = () => {
      const now = Date.now();
      const diff = nextRewardUnlockTime - now;
      if (diff <= 0) {
        setTimeLeft('Next reward is ready!');
      } else {
        const hours = Math.floor(diff / 3600000);
        const minutes = Math.floor((diff % 3600000) / 60000);
        const seconds = Math.floor((diff % 60000) / 1000);
        setTimeLeft(`${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [isOpen, nextRewardUnlockTime, claimedDays.length]);

  if (!isOpen) return null;

  const REWARDS_INFO = [
    {
      day: 1,
      title: '4-Star Hero',
      desc: 'Get a random 4-Star companion.',
      icon: <Gift className="w-6 h-6 text-indigo-400 group-hover:scale-110 transition-transform" />,
      tag: 'HERO',
      colorClass: 'from-indigo-900/40 to-slate-900/60 border-indigo-500/30'
    },
    {
      day: 2,
      title: '4-Star Weapon',
      desc: 'Get a random 4-Star weapon.',
      icon: <Shield className="w-6 h-6 text-purple-400 group-hover:scale-110 transition-transform" />,
      tag: 'WEAPON',
      colorClass: 'from-purple-900/40 to-slate-900/60 border-purple-500/30'
    },
    {
      day: 3,
      title: '3,000 Gems',
      desc: 'Wishes for gacha summons.',
      icon: <Sparkles className="w-6 h-6 text-sky-400" />,
      tag: 'GEMS',
      colorClass: 'from-sky-900/40 to-slate-900/60 border-sky-500/35'
    },
    {
      day: 4,
      title: '20,000 Mora',
      desc: 'Gold currency for upgrades.',
      icon: <Coins className="w-6 h-6 text-yellow-500" />,
      tag: 'MORA',
      colorClass: 'from-yellow-900/30 to-slate-900/60 border-yellow-500/25'
    },
    {
      day: 5,
      title: '50,000 Mora',
      desc: 'Gold currency for upgrades.',
      icon: <Coins className="w-6 h-6 text-amber-500" />,
      tag: 'MORA',
      colorClass: 'from-amber-900/30 to-slate-900/60 border-amber-500/25'
    },
    {
      day: 6,
      title: '5,000 Gems',
      desc: 'Wishes for gacha summons.',
      icon: <Sparkles className="w-6 h-6 text-pink-400" />,
      tag: 'GEMS',
      colorClass: 'from-pink-900/40 to-slate-900/60 border-pink-500/30'
    },
    {
      day: 7,
      title: '5-Star Deity',
      desc: 'Guaranteed 5-Star Deity.',
      icon: <Star className="w-7 h-7 text-amber-400 fill-amber-400" />,
      tag: 'LEGEND',
      colorClass: 'from-amber-500/20 via-slate-900/70 to-yellow-950/30 border-amber-400/40 shadow-[0_0_15px_rgba(251,191,36,0.15)]'
    }
  ];

  const currentClaimableDay = claimedDays.length + 1;

  const handleClaim = (day: number) => {
    // Can only claim if it is the current sequential unclaimed day AND it is unlocked
    if (day !== currentClaimableDay || day > unlockedDaysCount) return;
    AetheriaAudioEngine.playWaveClear();
    onClaimDay(day);
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div 
        ref={dialog}
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -15 }}
        transition={{ duration: 0.22 }}
        className="adventure-dialog login-log relative w-full max-w-5xl bg-gradient-to-b from-[#0d1222] to-[#04060c] border border-white/10 rounded-2xl p-6 md:p-8 shadow-[0_25px_60px_rgba(0,0,0,0.8)] flex flex-col max-h-[90vh]"
        id="login_rewards_modal_body" role="dialog" aria-modal="true" aria-label="7-Day Login"
      >
        <div className="section-mast">
          <h3><Gift /> 7-Day Login <small>{claimedDays.length}/7 claimed</small></h3>
          <div className="flex flex-wrap items-center gap-2">
              {claimedDays.length < 7 && timeLeft && (
                <span className="text-[10px] bg-indigo-500/15 text-indigo-300 font-mono font-black uppercase tracking-widest px-2.5 py-0.5 rounded border border-indigo-500/30 flex items-center gap-1.5 select-none">
                  <Timer className="w-3 h-3 text-indigo-400" />
                  Next reward: <span className="font-extrabold text-white">{timeLeft}</span>
                </span>
              )}
            <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-lg border border-white/5 transition-all text-xs cursor-pointer focus:outline-none flex items-center justify-center shrink-0 self-end sm:self-auto"
            aria-label="Exit Login Rewards"
          >
            <X className="w-5 h-5" />
          </button>
          </div>
        </div>

        <div className="login-scroll">
          <div className="login-days">
            {REWARDS_INFO.map((reward) => {
              const day = reward.day;
              const isClaimed = claimedDays.includes(day);
              const isClaimable = day === currentClaimableDay && day <= unlockedDaysCount;
              const isLockedByTimer = day === currentClaimableDay && day > unlockedDaysCount;

              return (
                <div 
                  key={day}
                  data-reward-source={`login-${day}`}
                  data-login-state={isClaimed ? 'claimed' : isClaimable ? 'ready' : 'locked'}
                  data-login-day={day}
                  className={`p-4.5 rounded-xl border flex flex-col justify-between relative min-h-[220px] transition-all group ${reward.colorClass} ${
                    isClaimable 
                      ? 'ring-2 ring-amber-400 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.2)] bg-slate-900/60 scale-[1.02] -translate-y-1' 
                      : isClaimed 
                        ? 'opacity-55 bg-black/45 border-white/5' 
                        : (isLockedByTimer ? 'border-indigo-500/20 bg-indigo-950/5 opacity-85' : 'bg-black/25 border-white/5 opacity-70')
                  }`}
                >
                  {/* The footer already marks collected rewards. Keep item details visible. */}
                  {/* Day marker */}
                  <div className="flex flex-row justify-between items-center border-b border-white/5 pb-2 w-full gap-1 whitespace-nowrap overflow-hidden select-none">
                    <span className="text-xs font-black font-display text-white shrink-0">DAY {day}</span>
                    <span className="text-[7px] font-mono uppercase bg-white/5 text-slate-400 px-1.5 py-0.5 rounded leading-none font-bold shrink-0">
                      {reward.tag}
                    </span>
                  </div>

                  {/* Icon & Details */}
                  <div className="my-4 flex flex-col items-center text-center space-y-2.5 select-none">
                    <div className="login-reward-seal">
                      {reward.icon}
                    </div>
                    <div>
                      <h4 className="text-[11px] font-black text-slate-100 uppercase tracking-wide leading-tight ">{reward.title}</h4>
                      <p className="text-[9px] text-slate-400 font-medium leading-relaxed font-mono tracking-tight mt-1 ">{reward.desc}</p>
                    </div>
                  </div>

                  {/* Bottom button/status */}
                  <div className="pt-2 border-t border-white/5 mt-auto">
                    {isClaimable ? (
                      <button
                        type="button"
                        onClick={() => handleClaim(day)}
                        className="w-full py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[9.5px] rounded-sm uppercase tracking-widest transition-all hover:scale-[1.04] active:scale-[0.96] cursor-pointer"
                      >
                        CLAIM NOW
                      </button>
                    ) : isClaimed ? (
                      <div className="text-center text-[8.5px] text-emerald-400 font-mono uppercase font-black py-1.5 tracking-wider select-none">
                        <Check className="inline size-3" /> Claimed
                      </div>
                    ) : isLockedByTimer ? (
                      <div className="flex items-center justify-center gap-1 text-[8.5px] text-indigo-400 font-mono uppercase font-black py-1.5 animate-pulse select-none">
                        <Timer className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Next reward</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-1 text-[8.5px] text-slate-500 font-mono uppercase font-bold py-1.5 select-none">
                        <Lock size={12} /> Locked
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="login-note">Claim each day in order. Day 7 awards a standard 5-star hero. Reopen this log from Settings.</p>
        </div>
      </motion.div>
    </div>, document.body
  );
}
