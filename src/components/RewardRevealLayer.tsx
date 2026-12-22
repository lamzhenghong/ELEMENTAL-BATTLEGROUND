import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Coins, Gem, Sword, Shield, BookOpen, Package, Sparkles, Users, Award } from 'lucide-react';
import {
  createRewardPulseController,
  getRewardRevealTarget,
  INVENTORY_FALLBACK_SELECTOR,
  visibleRewardPoint,
  type RewardPulseController,
  type RewardRevealEvent,
} from '../utils/rewardReveal';

interface RewardRevealLayerProps {
  events: readonly RewardRevealEvent[];
  onComplete: (id: string) => void;
  lowGraphics: boolean;
  reduceMotion?: boolean;
}

interface RevealPoint {
  x: number;
  y: number;
}

interface MeasuredRewardReveal {
  event: RewardRevealEvent;
  source: RevealPoint;
  destination: RevealPoint;
}

const MAX_ACTIVE_REVEALS = 4;
const LOW_GRAPHICS_ACTIVE_REVEALS = 1;

const rewardLabels: Record<RewardRevealEvent['kind'], string> = {
  mora: 'Mora',
  gems: 'Gems',
  weapon: 'Weapon',
  artifact: 'Artifact',
  material: 'Material',
  item: 'Item',
  skin: 'Damage Skin',
  character: 'Hero',
  progression: 'Level Reward',
};

const rewardColors: Record<RewardRevealEvent['kind'], string> = {
  mora: '#fbbf24',
  gems: '#2dd4bf',
  weapon: '#60a5fa',
  artifact: '#c084fc',
  material: '#34d399',
  item: '#a3e635',
  skin: '#f472b6',
  character: '#fbbf24',
  progression: '#67e8f9',
};

const rewardIcons = {
  mora: Coins, gems: Gem, weapon: Sword, artifact: Shield,
  material: BookOpen, item: Package, skin: Sparkles, character: Users, progression: Award,
};

const getViewportCenter = (): RevealPoint => ({
  x: window.innerWidth / 2,
  y: window.innerHeight / 2,
});

const getCenter = (element: Element | null): RevealPoint | null => {
  if (!element) return null;
  if (element.closest('[inert]')) return null;
  const rect = element.getBoundingClientRect();
  return visibleRewardPoint(rect, { width: window.innerWidth, height: window.innerHeight });
};

const getSourceElement = (source?: string): Element | null => (
  source ? document.querySelector(`[data-reward-source="${source}"]`) : null
);

const getDestinationElement = (event: RewardRevealEvent): Element | null => (
  document.querySelector(event.target ?? getRewardRevealTarget(event.kind))
  ?? document.querySelector(INVENTORY_FALLBACK_SELECTOR)
);

const measureReveal = (event: RewardRevealEvent): MeasuredRewardReveal => ({
  event,
  source: getCenter(getSourceElement(event.source)) ?? getViewportCenter(),
  destination: getCenter(getDestinationElement(event)) ?? {
    x: window.innerWidth / 2,
    y: Math.max(32, window.innerHeight * 0.18),
  },
});

function useReducedMotionPreference() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return undefined;

    const updatePreference = () => setReducedMotion(query.matches);
    updatePreference();
    if (query.addEventListener) {
      query.addEventListener('change', updatePreference);
      return () => query.removeEventListener('change', updatePreference);
    }
    query.addListener?.(updatePreference);
    return () => query.removeListener?.(updatePreference);
  }, []);

  return reducedMotion;
}

export function RewardRevealLayer({ events, onComplete, lowGraphics, reduceMotion = false }: RewardRevealLayerProps) {
  const reducedMotion = useReducedMotionPreference() || reduceMotion;
  const measurements = useRef(new Map<string, MeasuredRewardReveal>());
  const completedIds = useRef(new Set<string>());
  const pulseController = useRef<RewardPulseController | null>(null);
  const [visibleReveals, setVisibleReveals] = useState<MeasuredRewardReveal[]>([]);

  useLayoutEffect(() => {
    const availableIds = new Set(events.map((event) => event.id));
    for (const id of measurements.current.keys()) {
      if (!availableIds.has(id)) measurements.current.delete(id);
    }
    for (const id of completedIds.current) {
      if (!availableIds.has(id)) completedIds.current.delete(id);
    }

    const limit = lowGraphics ? LOW_GRAPHICS_ACTIVE_REVEALS : MAX_ACTIVE_REVEALS;
    const next = events
      .filter((event) => !completedIds.current.has(event.id))
      .slice(0, limit)
      .map((event) => {
        const existing = measurements.current.get(event.id);
        if (existing) return existing;

        const measurement = measureReveal(event);
        measurements.current.set(event.id, measurement);
        return measurement;
      });

    setVisibleReveals(next);
  }, [events, lowGraphics]);

  useEffect(() => () => {
    pulseController.current?.reset();
    pulseController.current = null;
  }, []);

  const completeReveal = useCallback((reveal: MeasuredRewardReveal) => {
    if (completedIds.current.has(reveal.event.id)) return;
    completedIds.current.add(reveal.event.id);

    const target = getDestinationElement(reveal.event);
    if (target instanceof HTMLElement && getCenter(target)) {
      pulseController.current ??= createRewardPulseController({
        setTimeout: (callback, delay) => window.setTimeout(callback, delay),
        clearTimeout: (timer) => window.clearTimeout(timer),
      });
      pulseController.current.trigger(target);
    }

    onComplete(reveal.event.id);
  }, [onComplete]);

  if (typeof document === 'undefined') return null;

  const layer = (
    <div className="pointer-events-none fixed inset-0 z-[130] overflow-hidden" aria-hidden="true">
      {visibleReveals.map((reveal) => {
        const Icon = rewardIcons[reveal.event.kind];
        const xDistance = reveal.destination.x - reveal.source.x;
        const yDistance = reveal.destination.y - reveal.source.y;
        const curve = Math.min(180, Math.max(56, Math.abs(xDistance) * 0.25));
        const controlX = xDistance / 2;
        const controlY = (yDistance / 2) - curve;
        const style = {
          left: reducedMotion ? reveal.destination.x : reveal.source.x,
          top: reducedMotion ? reveal.destination.y : reveal.source.y,
          '--reward-reveal-color': rewardColors[reveal.event.kind],
        } as CSSProperties;

        return (
          <motion.div
            className="pointer-events-none fixed"
            data-reward-reveal={reveal.event.kind}
            initial={reducedMotion ? { opacity: 0, scale: 0.88 } : { opacity: 1, scale: 0.88, x: 0, y: 0 }}
            animate={reducedMotion
              ? { opacity: [0, 1, 0], scale: [0.88, 1, 0.96] }
              : {
                opacity: [1, 1, 0],
                scale: [0.88, 1, 0.78],
                x: [0, controlX, xDistance],
                y: [0, controlY, yDistance],
              }}
            transition={reducedMotion
              ? { duration: 0.24, times: [0, 0.35, 1] }
              : { duration: lowGraphics ? 0.42 : 0.62, times: [0, 0.58, 1], ease: 'easeInOut' }}
            key={reveal.event.id}
            onAnimationComplete={() => completeReveal(reveal)}
            style={style}
          >
            <span className="reward-flight-label" data-simple={lowGraphics || reducedMotion}>
              <Icon size={15} aria-hidden="true" />
              <span>+{reveal.event.quantity.toLocaleString()} <small>{rewardLabels[reveal.event.kind]}</small></span>
            </span>
          </motion.div>
        );
      })}
    </div>
  );

  return createPortal(layer, document.body);
}

export default RewardRevealLayer;
