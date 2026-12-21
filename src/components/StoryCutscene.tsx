import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useGameOverlay } from './ui/useGameOverlay';
import StoryDialogue from './StoryDialogue';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import type { StoryChoiceDefinition, StoryScene } from '../data/story';
import StoryChoicePrompt from './StoryChoicePrompt';
import { getStoryArtwork } from '../data/story/artwork';
import type { StoryBackgroundId } from '../data/story';

interface StoryCutsceneProps {
  scene: StoryScene;
  choice?: StoryChoiceDefinition;
  onChoice?: (decisionId: string, optionId: string) => void;
  onComplete: () => void;
  backgroundGradient?: string; // Optional custom background
  motionIntensity?: number;
  screenShakeEnabled?: boolean;
}

export default function StoryCutscene({ scene, choice, onChoice, onComplete, backgroundGradient, motionIntensity = 70, screenShakeEnabled = true }: StoryCutsceneProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isShaking, setIsShaking] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);
  const [isChoosing, setIsChoosing] = useState(false);
  const [failedArtworkId, setFailedArtworkId] = useState<StoryBackgroundId | null>(null);
  const reducedMotion = useReducedMotion() || motionIntensity === 0;
  const dialogRef = useRef<HTMLDivElement>(null);

  const slides = scene.slides;
  const currentLine = slides[currentIndex];
  const artwork = scene.backgroundId ? getStoryArtwork(scene.backgroundId) : undefined;
  const hasArtwork = Boolean(artwork && failedArtworkId !== scene.backgroundId);
  useGameOverlay(Boolean(currentLine));
  useEffect(() => { dialogRef.current?.focus({ preventScroll: true }); }, [isChoosing]);

  // Handle slide effects (shake, flash)
  useEffect(() => {
    setIsShaking(false);
    setIsFlashing(false);
    if (!currentLine || reducedMotion) return;

    if (currentLine.effect === 'shake' && screenShakeEnabled) {
      setIsShaking(true);
      const timer = setTimeout(() => setIsShaking(false), 400);
      return () => clearTimeout(timer);
    }

    if (currentLine.effect === 'flash') {
      setIsFlashing(true);
      const timer = setTimeout(() => setIsFlashing(false), 300);
      return () => clearTimeout(timer);
    }
  }, [currentIndex, currentLine, reducedMotion, screenShakeEnabled]);

  if (!currentLine) {
    onComplete();
    return null;
  }

  const handleNext = () => {
    if (currentIndex < slides.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else if (choice) {
      setIsChoosing(true);
    } else {
      onComplete();
    }
  };

  const handleSkip = () => {
    if (choice) {
      setIsChoosing(true);
    } else {
      onComplete();
    }
  };

  const handleChoice = (decisionId: string, optionId: string) => {
    if (onChoice) {
      onChoice(decisionId, optionId);
      return;
    }
    onComplete();
  };

  const defaultBg = backgroundGradient || "from-indigo-950 via-slate-900 to-black";

  return createPortal(
    <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Story dialogue" className="story-cinematic fixed inset-0 z-[95] isolate flex max-h-[100dvh] items-center justify-center overflow-hidden bg-slate-950 select-none"
      onKeyDown={event => {
        if (event.key !== 'Tab') return;
        const buttons = Array.from(dialogRef.current?.querySelectorAll('button:not([disabled])') ?? []) as HTMLButtonElement[];
        if (!buttons.length) return;
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (index < 0 || (!event.shiftKey && index === buttons.length - 1) || (event.shiftKey && index === 0)) {
          event.preventDefault();
          buttons[event.shiftKey ? buttons.length - 1 : 0].focus();
        }
      }}>
      {/* Gradient remains mounted as a fast fallback while artwork loads. */}
      <div className={`absolute inset-0 bg-gradient-to-tr ${defaultBg}`}>
        {!hasArtwork && (
          <>
            <div className="absolute top-1/4 left-1/4 w-[600px] h-[600px] bg-indigo-500/10 rounded-full blur-[140px] animate-pulse pointer-events-none" />
            <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-violet-600/10 rounded-full blur-[120px] pointer-events-none" />
          </>
        )}
      </div>

      {hasArtwork && artwork && (
        <>
          <img
            src={artwork.src}
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="async"
            onError={() => setFailedArtworkId(scene.backgroundId ?? null)}
            className={`story-cutscene-artwork absolute inset-0 h-full w-full object-cover ${isShaking ? 'animate-shake' : ''}`}
            style={{
              '--story-mobile-position': artwork.mobilePosition,
              '--story-desktop-position': artwork.desktopPosition,
            } as React.CSSProperties}
          />
        <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(2,6,23,0.18)_0%,rgba(2,6,23,0.34)_52%,rgba(2,6,23,0.88)_100%)]"
          />
        </>
      )}

      {/* Screen flash overlay */}
      <AnimatePresence>
        {isFlashing && (
          <motion.div
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 bg-amber-100/30 z-45 pointer-events-none"
          />
        )}
      </AnimatePresence>

      <div className="story-cinematic__progress" aria-label={`Dialogue ${currentIndex + 1} of ${slides.length}`}>
        <span>{String(currentIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}</span>
        <div><i style={{ width: `${(currentIndex + 1) / slides.length * 100}%` }} /></div>
      </div>

      {/* Dialogue Bottom Box overlay */}
      {isChoosing && choice ? (
        <StoryChoicePrompt choice={choice} onChoice={handleChoice} />
      ) : (
        <StoryDialogue
          key={currentIndex}
          line={currentLine}
          immediateText={Boolean(reducedMotion)}
          onNext={handleNext}
          onSkip={handleSkip}
        />
      )}
    </div>,
    document.body
  );
}
