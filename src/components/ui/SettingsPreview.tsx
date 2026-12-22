import { useEffect, useState, type CSSProperties } from 'react';
import { Play, Swords } from 'lucide-react';
import type { UiThemeId } from '../../types';
import { UI_THEMES } from '../../utils/uiThemes';
import home from '../../../assets/home_bg.jpg';

interface Props {
  themeId: UiThemeId;
  intensity: number;
  shake: boolean;
}

export default function SettingsPreview({ themeId, intensity, shake }: Props) {
  const [sample, setSample] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const unavailable = reduced || intensity === 0;
  useEffect(() => {
    if (unavailable) setPlaying(false);
  }, [unavailable]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setPlaying(false), 740);
    return () => window.clearTimeout(timer);
  }, [sample, playing]);
  const theme = UI_THEMES.find(item => item.id === themeId) ?? UI_THEMES[0];
  return (
    <div className="settings-sample" style={{
      '--sample-ink': theme.accent,
      '--sample-scale': 1 + intensity / 900,
      '--sample-kick': shake ? `${3 * intensity / 100}px` : '0px',
    } as CSSProperties}>
      <img key={sample} data-play={playing && !unavailable} src={home} alt="" />
      <div>
        <strong><Swords size={16} aria-hidden="true" /> {theme.label}</strong>
        <span>{reduced ? 'Reduced motion' : `Motion ${intensity}% / Shake ${shake && intensity > 0 ? 'on' : 'off'}`}</span>
      </div>
      <button type="button" onClick={() => { setSample(previous => previous + 1); setPlaying(true); }}
        disabled={unavailable} aria-label="Preview motion" aria-busy={playing && !unavailable}>
        <Play size={14} fill="currentColor" aria-hidden="true" /> {unavailable ? 'Motion off' : playing ? 'Playing' : 'Preview'}
      </button>
    </div>
  );
}
