import React, { useState, useEffect } from 'react';
import { ElementType } from '../types';
import { ChevronRight, ChevronsRight, UserRound } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { PLAYABLE_CHARACTERS } from '../data/characters';
import HeroPortrait from './ui/HeroPortrait';
import ElementSigil from './ElementSigil';
import { AetheriaAudioEngine } from '../utils/audio';

export interface StoryDialogueLine {
  speaker: string;
  isPlayer?: boolean;
  text: string;
  element?: ElementType;
  portraitSide?: 'left' | 'right';
  effect?: 'fade-in' | 'shake' | 'flash';
}

interface StoryDialogueProps {
  key?: React.Key;
  line: StoryDialogueLine;
  onNext: () => void;
  onSkip: () => void;
  immediateText?: boolean;
}

export default function StoryDialogue({ line, onNext, onSkip, immediateText = false }: StoryDialogueProps) {
  const reducedMotion = useReducedMotion() || immediateText;
  const [currentIndex, setCurrentIndex] = useState(reducedMotion ? line.text.length : 0);
  const [isTyping, setIsTyping] = useState(!reducedMotion);

  // Typewriter effect
  useEffect(() => {
    setCurrentIndex(reducedMotion ? line.text.length : 0);
    setIsTyping(!reducedMotion);
  }, [line.text, reducedMotion]);

  useEffect(() => {
    if (currentIndex >= line.text.length) {
      setIsTyping(false);
      return;
    }

    const timer = setTimeout(() => {
      setCurrentIndex((prev) => prev + 1);
    }, 15);

    return () => clearTimeout(timer);
  }, [currentIndex, line.text]);

  const displayedText = line.text.slice(0, currentIndex);

  const handleBoxClick = () => {
    if (isTyping) {
      // Complete typing instantly
      setCurrentIndex(line.text.length);
      setIsTyping(false);
    } else {
      onNext();
    }
  };

  // Helper for element border & name color
  const getElementStyles = (elem?: ElementType) => {
    switch (elem) {
      case 'Pyro': return { text: 'text-orange-400', border: 'border-orange-500/50', glow: 'shadow-[0_0_15px_rgba(249,115,22,0.25)]', bg: 'bg-orange-500' };
      case 'Hydro': return { text: 'text-sky-400', border: 'border-sky-500/50', glow: 'shadow-[0_0_15px_rgba(56,189,248,0.25)]', bg: 'bg-sky-500' };
      case 'Cryo': return { text: 'text-cyan-300', border: 'border-cyan-400/50', glow: 'shadow-[0_0_15px_rgba(103,232,249,0.25)]', bg: 'bg-cyan-400' };
      case 'Electro': return { text: 'text-purple-400', border: 'border-purple-500/50', glow: 'shadow-[0_0_15px_rgba(168,85,247,0.25)]', bg: 'bg-purple-500' };
      case 'Anemo': return { text: 'text-emerald-400', border: 'border-emerald-500/50', glow: 'shadow-[0_0_15px_rgba(52,211,153,0.25)]', bg: 'bg-emerald-500' };
      case 'Geo': return { text: 'text-amber-400', border: 'border-amber-500/50', glow: 'shadow-[0_0_15px_rgba(245,158,11,0.25)]', bg: 'bg-amber-500' };
      case 'Dendro': return { text: 'text-green-400', border: 'border-green-500/50', glow: 'shadow-[0_0_15px_rgba(34,197,94,0.25)]', bg: 'bg-green-500' };
      default: return { text: 'text-indigo-400', border: 'border-indigo-500/30', glow: 'shadow-none', bg: 'bg-indigo-600' };
    }
  };

  const elemStyles = getElementStyles(line.element);
  const speakerHero = line.isPlayer ? undefined : PLAYABLE_CHARACTERS.find(hero =>
    hero.name.toLowerCase() === line.speaker.toLowerCase() ||
    hero.name.split(' ')[0].toLowerCase() === line.speaker.toLowerCase());
  const portrait = <span className={`story-dialogue__portrait ${elemStyles.text} ${elemStyles.border}`} aria-hidden="true">
    {speakerHero ? <HeroPortrait hero={speakerHero} /> : line.element ? <ElementSigil element={line.element} /> : <UserRound />}
  </span>;

  return (
    <div className="story-dialogue absolute inset-x-0 bottom-0 z-40 pointer-events-auto flex flex-col items-center">
      {/* Dialogue Area Container */}
      <div className="story-dialogue__layout">
        
        {/* Skip Cutscene Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSkip();
          }}
          className="story-dialogue__skip self-end flex items-center gap-1 cursor-pointer"
        >
          <span>Skip Dialogue</span>
          <ChevronsRight className="w-4 h-4 text-amber-400" />
        </button>

        {/* dialogue box frame */}
        <div className={`story-dialogue__panel ${elemStyles.border}`} onClick={() => {
          AetheriaAudioEngine.playClick();
          handleBoxClick();
        }}>
          {/* Left Speaker Portrait */}
          {line.portraitSide !== 'right' && (
            portrait
          )}

          {/* Dialogue Text Content */}
          <div className="flex-1 flex flex-col gap-1 md:gap-1.5 overflow-hidden">
            {/* Speaker Name Tag */}
            <span className={`text-[10px] md:text-xs font-black uppercase tracking-wider font-display ${elemStyles.text}`}>
              {line.speaker}
            </span>
            {/* Dialogue text box */}
            <p className="story-dialogue__text" aria-hidden="true">
              {displayedText}
              {isTyping && <span className="inline-block w-1.5 h-3 bg-amber-400 ml-0.5 animate-pulse" />}
            </p>
            <p className="sr-only">{line.text}</p>
          </div>

          {/* Right Speaker Portrait */}
          {line.portraitSide === 'right' && (
            portrait
          )}

          {/* Indicator that text is done */}
          <button type="button" className="story-dialogue__advance" onClick={event => { event.stopPropagation(); handleBoxClick(); }}
            data-ready={!isTyping}
            aria-label={isTyping ? 'Complete dialogue text' : 'Next dialogue'}>
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
