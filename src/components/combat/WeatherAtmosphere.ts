import type { CombatWeather } from '../../utils/combatPolish';

const wrap = (value: number, range: number) => ((value % range) + range) % range;
const fraction = (value: number) => value - Math.floor(value);

// Pure deterministic motion keeps atmospheric VFX out of the gameplay RNG.
export function weatherMote(index: number, seconds: number, width: number, height: number, speed: number, drift: number) {
  const phase = fraction((index + 1) * 0.61803398875);
  const offset = fraction((index + 1) * 0.41421356237);
  return {
    x: wrap(offset * width + drift * seconds + Math.sin(seconds * 1.4 + index) * 9, width),
    y: wrap(phase * height + seconds * speed, height),
    scale: 0.65 + phase * 0.7,
  };
}

export class WeatherAtmosphere {
  private elapsed = 0;
  private weather: CombatWeather = 'Sunny';

  reset() { this.elapsed = 0; this.weather = 'Sunny'; }

  draw(ctx: CanvasRenderingContext2D, weather: CombatWeather, width: number, height: number, deltaMs: number, mobile: boolean, motion: number) {
    if (weather !== this.weather) { this.weather = weather; this.elapsed = 0; }
    if (motion <= 0 || width <= 0 || height <= 0 || weather === 'Sunny' || weather === 'Blood Moon' || weather === 'Eclipse') return;
    this.elapsed += Math.min(50, Math.max(0, deltaMs)) / 1000 * Math.min(1, motion / 70);
    const time = this.elapsed;
    ctx.save();
    if (weather === 'Rain' || weather === 'Thunderstorm') {
      ctx.strokeStyle = weather === 'Thunderstorm' ? '#adc8ed55' : '#8fb9e847';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < (mobile ? 18 : 28); i++) {
        const p = weatherMote(i, time, width, height, 380, -155);
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 8 * p.scale, p.y + 20 * p.scale);
      }
      ctx.stroke();
    } else if (weather === 'Snow') {
      ctx.fillStyle = '#e3f6ff70'; ctx.beginPath();
      for (let i = 0; i < (mobile ? 14 : 24); i++) {
        const p = weatherMote(i, time, width, height, 27, 12);
        ctx.moveTo(p.x + p.scale * 1.7, p.y); ctx.arc(p.x, p.y, p.scale * 1.7, 0, Math.PI * 2);
      }
      ctx.fill();
    } else if (weather === 'Aurora') {
      for (let i = 0; i < (mobile ? 2 : 3); i++) {
        const y = 28 + i * 22 + Math.sin(time * 0.8 + i) * 7;
        ctx.strokeStyle = i % 2 ? '#a1f0c72b' : '#81baf536'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(width * .25, y - 17, width * .7, y + 22, width, y - 8); ctx.stroke();
      }
    } else if (weather === 'Blossom Wind') {
      ctx.fillStyle = '#f9b9c76b'; ctx.beginPath();
      for (let i = 0; i < (mobile ? 8 : 14); i++) {
        const p = weatherMote(i, time, width, height, 32, 45);
        ctx.moveTo(p.x + 3 * p.scale, p.y); ctx.ellipse(p.x, p.y, 3 * p.scale, 1.6 * p.scale, time + i, 0, Math.PI * 2);
      }
      ctx.fill();
    } else if (weather === 'Meteor Shower') {
      ctx.strokeStyle = '#ffb87b52'; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < (mobile ? 4 : 7); i++) {
        const p = weatherMote(i, time, width, height * .55, 185, -125);
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 18 * p.scale, p.y + 28 * p.scale);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
