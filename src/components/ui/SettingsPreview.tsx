import { useState, type CSSProperties } from 'react';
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
  const theme = UI_THEMES.find(item => item.id === themeId) ?? UI_THEMES[0];
  return (
    <div className="settings-sample" style={{
      '--sample-ink': theme.accent,
      '--sample-scale': 1 + intensity / 900,
      '--sample-kick': shake ? '3px' : '0px',
    } as CSSProperties}>
      <img key={sample} data-play={sample > 0} src={home} alt="" />
      <div>
        <strong><Swords size={16} aria-hidden="true" /> {theme.label}</strong>
        <span>Motion {intensity}% / Shake {shake ? 'on' : 'off'}</span>
      </div>
      <button type="button" onClick={() => setSample(previous => previous + 1)}
        disabled={!intensity && !shake} aria-label="Preview motion">
        <Play size={14} fill="currentColor" aria-hidden="true" /> Preview
      </button>
    </div>
  );
}
