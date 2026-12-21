import type { ElementType } from '../../types';
import { ELEMENT_VISUALS } from '../../utils/elementVisualLanguage';

const symbols = new Map<ElementType, Path2D>();

export function drawPlayerCore(
  ctx: CanvasRenderingContext2D,
  player: { x: number; y: number; radius: number; lastDirX: number; lastDirY: number },
  element: ElementType,
  color: string,
  lowGraphics: boolean,
) {
  const { x, y, radius, lastDirX, lastDirY } = player;
  ctx.save();
  ctx.translate(x, y);
  // All decoration stays inside the gameplay radius except the facing marker.
  ctx.fillStyle = '#07121d';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.globalAlpha *= .78;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha /= .78;
  ctx.strokeStyle = ELEMENT_VISUALS[element].pale;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 6, Math.PI * 1.05, Math.PI * 1.85);
  ctx.stroke();

  if (typeof Path2D !== 'undefined') {
    let path = symbols.get(element);
    if (!path) {
      path = new Path2D(ELEMENT_VISUALS[element].symbolPath);
      symbols.set(element, path);
    }
    ctx.save();
    ctx.scale(radius / 18, radius / 18);
    ctx.translate(-12, -12);
    ctx.strokeStyle = '#07121d';
    ctx.lineWidth = lowGraphics ? 2.6 : 2.1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(path);
    ctx.restore();
  }

  ctx.rotate(Math.atan2(lastDirY, lastDirX));
  ctx.fillStyle = '#f4faff';
  ctx.beginPath();
  ctx.moveTo(radius + 4, 0);
  ctx.lineTo(radius - 4, -5);
  ctx.lineTo(radius - 4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
