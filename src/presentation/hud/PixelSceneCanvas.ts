/**
 * Transparent 320x180 live atmosphere overlays (crisp pixel embers, sparks,
 * dust motes + soft radial torch/hearth/staff light flicker) rendered ON TOP
 * of the 480x270 32-bit pixel-art background plates (title_bg.png / guild_bg.png).
 */

const W = 320;
const H = 180;

function ensureSize(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }
  return ctx;
}

function drawSoftGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rgb: string,
  alpha: number,
): void {
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  grad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
  grad.addColorStop(0.5, `rgba(${rgb}, ${(alpha * 0.42).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Live atmospheric particle & lighting overlay for the Main Title Screen
 * (paired with ./assets/art/title_bg.png).
 */
export function renderTitleSceneCanvas(canvas: HTMLCanvasElement, tSec: number): void {
  const ctx = ensureSize(canvas);
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);

  const flickerA = 0.72 + Math.sin(tSec * 9.5) * 0.16 + Math.cos(tSec * 17.3) * 0.12;
  const flickerB = 0.72 + Math.cos(tSec * 8.7 + 1.4) * 0.16 + Math.sin(tSec * 15.1) * 0.12;
  const staffPulse = 0.65 + Math.sin(tSec * 3.8) * 0.35;

  // Soft flickering torchlight halos on left/right stone rune pillars
  drawSoftGlow(ctx, 16, 76, 22, '251, 146, 60', 0.24 * flickerA);
  drawSoftGlow(ctx, 51, 88, 18, '251, 146, 60', 0.22 * flickerB);
  drawSoftGlow(ctx, 305, 108, 22, '251, 146, 60', 0.24 * flickerA);

  // Cyan crystal staff aura & rising crisp pixel magic motes
  drawSoftGlow(ctx, 104, 76, 18, '56, 189, 248', 0.26 * staffPulse);

  for (let i = 0; i < 7; i++) {
    const phase = (tSec * 0.55 + i * 0.15) % 1;
    const sx = Math.floor(104 + Math.sin(tSec * 3.2 + i * 2.1) * 9);
    const sy = Math.floor(75 - phase * 24);
    const alpha = Math.sin(phase * Math.PI) * 0.9;
    ctx.fillStyle =
      i % 2 === 0
        ? `rgba(186, 230, 253, ${alpha.toFixed(3)})`
        : `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
    ctx.fillRect(sx, sy, 1, 1);
  }

  // Rising golden pixel embers drifting across the night valley
  for (let i = 0; i < 28; i++) {
    const speed = 7 + (i % 5) * 3.2;
    const baseX = (i * 37 + 11) % W;
    const ex = Math.floor((baseX + Math.sin(tSec * 1.4 + i) * 7 + W) % W);
    const ey = Math.floor(H - ((tSec * speed + i * 19) % (H + 16)) + 6);
    if (ey < 0 || ey >= H) continue;
    const bright = 0.45 + 0.55 * Math.abs(Math.sin(tSec * 4.5 + i));
    ctx.fillStyle =
      i % 3 === 0
        ? `rgba(254, 240, 138, ${bright.toFixed(3)})`
        : `rgba(251, 146, 60, ${(bright * 0.9).toFixed(3)})`;
    ctx.fillRect(ex, ey, i % 7 === 0 ? 2 : 1, 1);
  }
}

/**
 * Live warm hearth firelight, candle shimmer & dust motes overlay for the
 * Adventurer's Guild Hall interior (paired with ./assets/art/guild_bg.png).
 */
export function renderGuildInteriorCanvas(canvas: HTMLCanvasElement, tSec: number): void {
  const ctx = ensureSize(canvas);
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);

  const hearth = 0.72 + Math.sin(tSec * 8.4) * 0.16 + Math.cos(tSec * 14.2) * 0.12;
  const candle = 0.78 + Math.sin(tSec * 11.2 + 0.8) * 0.14 + Math.cos(tSec * 19.0) * 0.08;

  // Soft warm fireplace hearth glow on the left
  drawSoftGlow(ctx, 50, 126, 44, '251, 146, 60', 0.22 * hearth);
  // Chandelier warm ceiling glow
  drawSoftGlow(ctx, 160, 22, 40, '253, 224, 71', 0.16 * candle);
  // Reception counter candle glow
  drawSoftGlow(ctx, 212, 102, 16, '254, 240, 138', 0.24 * candle);

  // Rising crisp pixel fireplace sparks
  for (let i = 0; i < 8; i++) {
    const phase = (tSec * 0.75 + i * 0.13) % 1;
    const sx = Math.floor(42 + ((i * 7) % 20) + Math.sin(tSec * 4 + i) * 3);
    const sy = Math.floor(136 - phase * 28);
    const alpha = Math.sin(phase * Math.PI) * 0.9;
    ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(3)})`;
    ctx.fillRect(sx, sy, 1, 1);
  }

  // Gentle warm dust motes drifting in the guild hall
  for (let i = 0; i < 16; i++) {
    const mx = Math.floor(((i * 43 + tSec * (2.2 + (i % 3))) % (W - 20)) + 10);
    const my = Math.floor(28 + ((i * 29) % 120) + Math.sin(tSec * 1.3 + i) * 4);
    const alpha = 0.24 + 0.32 * Math.abs(Math.sin(tSec * 2.1 + i));
    ctx.fillStyle = `rgba(254, 243, 199, ${alpha.toFixed(3)})`;
    ctx.fillRect(mx, my, 1, 1);
  }
}
