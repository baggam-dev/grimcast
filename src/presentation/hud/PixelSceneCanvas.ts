/**
 * Procedural 320x180 animated pixel-art scene renderer for Grimcast's
 * Main Title Screen (Crimson Blood Moon & Demon Castle) and Adventurer's Guild Interior
 * (Prologue Cutscene & Guild Home Hub). Zero external image slicing.
 */

const W = 320;
const H = 180;

function ensureSize(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

function rect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Animated 320x180 pixel-art Title Scene:
 * Crimson Blood Moon, gothic Demon Lord Castle on cliffs, ancient rune torch pillars,
 * hooded Apprentice Mage with glowing cyan staff, and rising golden embers.
 */
export function renderTitleSceneCanvas(canvas: HTMLCanvasElement, tSec: number): void {
  const ctx = ensureSize(canvas);
  if (!ctx) return;

  // 1) Banded dark twilight sky
  rect(ctx, 0, 0, W, 38, '#0b0a18');
  rect(ctx, 0, 38, W, 34, '#161026');
  rect(ctx, 0, 72, W, 32, '#24132b');
  rect(ctx, 0, 104, W, 28, '#33152a');
  rect(ctx, 0, 132, W, 48, '#120d1c');

  // 2) Twinkling pixel stars
  const stars: Array<[number, number, string]> = [
    [22, 16, '#fde68a'],
    [48, 28, '#bae6fd'],
    [76, 14, '#e2e8f0'],
    [104, 34, '#fde68a'],
    [136, 18, '#fca5a5'],
    [276, 14, '#fde68a'],
    [298, 28, '#e2e8f0'],
    [258, 46, '#fca5a5'],
    [62, 54, '#e2e8f0'],
    [144, 52, '#bae6fd'],
  ];
  stars.forEach(([sx, sy, col], i) => {
    const blink = Math.sin(tSec * 2.4 + i * 1.7) > -0.35;
    if (blink) rect(ctx, sx, sy, 1, 1, col);
  });

  // 3) Huge glowing Crimson Blood Moon (upper right)
  const mx = 224;
  const my = 48;
  const moonGlow = 0.22 + Math.sin(tSec * 1.6) * 0.04;
  ctx.fillStyle = `rgba(220, 38, 38, ${moonGlow.toFixed(2)})`;
  ctx.fillRect(mx - 44, my - 40, 88, 80);
  ctx.fillStyle = `rgba(239, 68, 68, ${(moonGlow * 0.7).toFixed(2)})`;
  ctx.fillRect(mx - 36, my - 34, 72, 68);

  // Pixel circle moon body
  for (let dy = -30; dy <= 30; dy++) {
    const half = Math.floor(Math.sqrt(30 * 30 - dy * dy));
    rect(ctx, mx - half, my + dy, half * 2, 1, dy < -8 ? '#f87171' : dy < 10 ? '#dc2626' : '#991b1b');
  }
  // Moon highlight & craters
  rect(ctx, mx - 18, my - 18, 12, 8, '#fca5a5');
  rect(ctx, mx - 14, my - 22, 8, 4, '#fecaca');
  rect(ctx, mx + 6, my - 6, 8, 6, '#7f1d1d');
  rect(ctx, mx - 10, my + 8, 10, 6, '#7f1d1d');
  rect(ctx, mx + 12, my + 10, 5, 4, '#7f1d1d');

  // Crimson clouds drifting slowly across moon
  const cOff = Math.floor((tSec * 2.2) % 60) - 30;
  rect(ctx, 162 + cOff, 68, 54, 4, '#3b1022');
  rect(ctx, 174 + cOff, 65, 32, 3, '#5c1428');
  rect(ctx, 232 - Math.floor(cOff * 0.5), 54, 44, 4, '#3b1022');
  rect(ctx, 88 + Math.floor(cOff * 0.4), 78, 48, 4, '#2d1229');

  // 4) Distant jagged mountain range
  const peaks: Array<[number, number, number]> = [
    [40, 128, 34],
    [95, 130, 26],
    [142, 128, 30],
    [226, 124, 48],
    [286, 130, 32],
  ];
  for (const [px, py, ph] of peaks) {
    for (let row = 0; row < ph; row++) {
      const span = Math.floor((row + 2) * 1.1);
      rect(ctx, px - span, py - ph + row, span * 2, 1, '#120d1f');
    }
  }

  // 5) Towering Gothic Demon Lord Castle (silhouetted against Blood Moon)
  const cx = 224;
  // Cliff base under castle
  rect(ctx, cx - 34, 106, 68, 74, '#0c0916');
  rect(ctx, cx - 42, 120, 84, 60, '#090712');
  rect(ctx, cx - 26, 102, 52, 12, '#130e20');
  // Winding stone bridge / stairs down cliff
  for (let i = 0; i < 8; i++) {
    rect(ctx, cx - 10 - i * 4, 114 + i * 7, 16, 4, '#1e1930');
    rect(ctx, cx - 10 - i * 4, 114 + i * 7, 16, 1, '#475569');
  }

  // Main central keep & needle spire
  rect(ctx, cx - 18, 66, 36, 40, '#0a0814');
  rect(ctx, cx - 10, 46, 20, 24, '#090712');
  rect(ctx, cx - 5, 32, 10, 18, '#080610');
  rect(ctx, cx - 2, 18, 4, 16, '#07050e');
  rect(ctx, cx - 1, 12, 2, 8, '#07050e');

  // Flanking gothic towers
  rect(ctx, cx - 30, 60, 10, 46, '#0b0816');
  rect(ctx, cx - 28, 48, 6, 14, '#090712');
  rect(ctx, cx - 26, 40, 2, 10, '#07050e');

  rect(ctx, cx + 20, 60, 10, 46, '#0b0816');
  rect(ctx, cx + 22, 48, 6, 14, '#090712');
  rect(ctx, cx + 24, 40, 2, 10, '#07050e');

  // Outer flying buttresses
  rect(ctx, cx - 38, 78, 8, 28, '#0d0a1a');
  rect(ctx, cx + 30, 78, 8, 28, '#0d0a1a');

  // Glowing castle windows & grand archway gate
  rect(ctx, cx - 1, 38, 2, 5, '#f97316');
  rect(ctx, cx - 26, 68, 2, 4, '#ef4444');
  rect(ctx, cx + 24, 68, 2, 4, '#ef4444');
  rect(ctx, cx - 10, 78, 3, 5, '#f59e0b');
  rect(ctx, cx + 7, 78, 3, 5, '#f59e0b');
  // Grand lit castle gate
  rect(ctx, cx - 5, 92, 10, 14, '#ea580c');
  rect(ctx, cx - 3, 94, 6, 12, '#fbbf24');
  rect(ctx, cx - 1, 96, 2, 10, '#fef08a');

  // 6) Foreground rocky ledge (left & right)
  rect(ctx, 0, 146, 138, 34, '#0f0d1b');
  rect(ctx, 0, 142, 122, 8, '#1e1b2e');
  rect(ctx, 8, 140, 104, 3, '#334155');
  rect(ctx, 250, 148, 70, 32, '#0f0d1b');
  rect(ctx, 260, 144, 60, 6, '#1e1b2e');

  // 7) Ancient Rune Stone Pillars with flickering pixel torches (left & right)
  const flicker = Math.sin(tSec * 14) > 0 ? 1 : 0;
  const drawPillar = (px: number, py: number, pw: number, ph: number, torchSide: 1 | -1) => {
    rect(ctx, px, py, pw, ph, '#1e2436');
    rect(ctx, px + 2, py + 2, pw - 4, ph - 4, '#2d354d');
    rect(ctx, px + 2, py, pw - 4, 2, '#475569');
    // Carved glowing rune
    rect(ctx, px + Math.floor(pw / 2) - 2, py + 12, 4, 2, '#38bdf8');
    rect(ctx, px + Math.floor(pw / 2) - 1, py + 14, 2, 8, '#38bdf8');
    rect(ctx, px + Math.floor(pw / 2) - 2, py + 22, 4, 2, '#38bdf8');

    // Iron torch sconce + animated flame
    const tx = torchSide > 0 ? px + pw : px - 5;
    const ty = py + 28;
    rect(ctx, tx, ty + 6, 5, 6, '#475569');
    // Warm torch aura
    ctx.fillStyle = 'rgba(249, 115, 22, 0.24)';
    ctx.fillRect(tx - 8, ty - 8, 22, 22);
    rect(ctx, tx, ty - 2 - flicker, 5, 8 + flicker, '#ea580c');
    rect(ctx, tx + 1, ty - 4 + flicker, 3, 7, '#f97316');
    rect(ctx, tx + 1, ty - 1, 3, 4, '#fde047');
    rect(ctx, tx + 2, ty + 1, 1, 2, '#ffffff');
  };

  drawPillar(10, 74, 22, 72, 1);
  drawPillar(288, 76, 22, 72, -1);

  // 8) Lone Hooded Apprentice Mage on left cliff gazing at Demon Castle
  const bob = Math.round(Math.sin(tSec * 2.4) * 0.8);
  const wx = 78;
  const wy = 104 + bob;
  // Cloak shadow & body
  rect(ctx, wx - 10, wy + 12, 20, 26, '#090b14');
  rect(ctx, wx - 8, wy + 13, 16, 24, '#1e293b');
  rect(ctx, wx - 5, wy + 14, 10, 22, '#334155');
  rect(ctx, wx - 7, wy + 12, 14, 5, '#475569'); // mantle shoulder highlight
  // Hooded head
  rect(ctx, wx - 6, wy + 2, 12, 11, '#090b14');
  rect(ctx, wx - 5, wy + 3, 10, 9, '#1e293b');
  rect(ctx, wx - 3, wy + 1, 6, 3, '#334155');
  // Cyan crystal staff held in right hand
  const sx = wx + 13;
  rect(ctx, sx, wy + 4, 2, 34, '#78350f');
  rect(ctx, sx, wy + 4, 1, 34, '#b45309');
  // Glowing crystal orb
  ctx.fillStyle = `rgba(56, 189, 248, ${(0.28 + Math.sin(tSec * 4) * 0.08).toFixed(2)})`;
  ctx.fillRect(sx - 8, wy - 10, 18, 18);
  rect(ctx, sx - 2, wy - 5, 6, 9, '#0284c7');
  rect(ctx, sx - 1, wy - 6, 4, 10, '#38bdf8');
  rect(ctx, sx, wy - 4, 2, 6, '#e0f2fe');
  rect(ctx, sx, wy - 3, 1, 2, '#ffffff');

  // 9) Rising golden-orange pixel embers
  for (let i = 0; i < 24; i++) {
    const seed = i * 47.3;
    const ex = ((seed * 7.1 + Math.sin(tSec * 1.2 + i) * 14) % W + W) % W;
    const ey = ((H - ((tSec * (14 + (i % 5) * 4) + seed * 3.2) % H)) + H) % H;
    const col = i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#f97316' : '#fbbf24';
    rect(ctx, ex, ey, i % 4 === 0 ? 2 : 1, 1, col);
  }
}

/**
 * Animated 320x180 pixel-art Adventurer's Guild Hall Interior:
 * Warm stone fireplace, hanging banners, wooden quest notice board,
 * wooden guild counter with candle, bookshelves, and lanterns.
 */
export function renderGuildInteriorCanvas(canvas: HTMLCanvasElement, tSec: number): void {
  const ctx = ensureSize(canvas);
  if (!ctx) return;

  // 1) Warm wooden timber wall & plank floor
  rect(ctx, 0, 0, W, 126, '#231715');
  for (let y = 0; y < 126; y += 12) {
    rect(ctx, 0, y, W, 1, '#1a100e');
  }
  // Vertical timber beams
  for (const bx of [0, 56, 118, 202, 264, 312]) {
    rect(ctx, bx, 0, 8, 126, '#18100d');
    rect(ctx, bx + 1, 0, 2, 126, '#2f1e18');
  }
  // Ceiling rafters
  rect(ctx, 0, 0, W, 10, '#140c0a');
  rect(ctx, 0, 10, W, 2, '#3a241c');

  // Wooden floor planks
  rect(ctx, 0, 126, W, 54, '#2b1b14');
  for (let y = 132; y < H; y += 9) {
    rect(ctx, 0, y, W, 1, '#1d110c');
  }
  // Crimson guild carpet runner
  rect(ctx, 96, 134, 128, 36, '#7f1d1d');
  rect(ctx, 98, 136, 124, 32, '#991b1b');
  rect(ctx, 100, 138, 120, 2, '#d97706');
  rect(ctx, 100, 164, 120, 2, '#d97706');

  // 2) Roaring Stone Fireplace on left (x: 12..54)
  rect(ctx, 12, 34, 42, 92, '#334155');
  rect(ctx, 14, 36, 38, 88, '#475569');
  rect(ctx, 10, 78, 46, 5, '#1e293b'); // mantel
  rect(ctx, 10, 77, 46, 2, '#64748b');
  // Hearth opening
  rect(ctx, 18, 88, 30, 38, '#0f0a0c');
  // Animated roaring fire
  const fl = Math.sin(tSec * 12) > 0 ? 2 : 0;
  ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
  ctx.fillRect(6, 74, 54, 58);
  rect(ctx, 22, 104 - fl, 22, 20 + fl, '#ea580c');
  rect(ctx, 25, 100 + fl, 16, 22 - fl, '#f97316');
  rect(ctx, 28, 108, 10, 14, '#fbbf24');
  rect(ctx, 31, 114, 4, 8, '#fef08a');
  // Logs
  rect(ctx, 20, 121, 26, 4, '#451a03');

  // 3) Hanging Guild Banners
  const drawBanner = (bx: number, by: number, main: string, accent: string) => {
    rect(ctx, bx, by, 18, 34, main);
    rect(ctx, bx + 2, by + 2, 14, 28, main);
    rect(ctx, bx + 1, by, 16, 2, '#fbbf24');
    rect(ctx, bx + 7, by + 10, 4, 12, accent);
    rect(ctx, bx + 5, by + 14, 8, 3, accent);
    rect(ctx, bx + 4, by + 34, 10, 4, main);
    rect(ctx, bx + 7, by + 38, 4, 3, main);
  };
  drawBanner(24, 40, '#1d4ed8', '#fbbf24');
  drawBanner(78, 18, '#991b1b', '#fde047');
  drawBanner(224, 18, '#1e3a8a', '#38bdf8');

  // 4) Wooden Quest Notice Board (center-back wall, x: 128..194)
  rect(ctx, 126, 42, 70, 48, '#451a03');
  rect(ctx, 129, 45, 64, 42, '#78350f');
  rect(ctx, 131, 47, 60, 38, '#92400e');
  // Pinned parchment quest notices
  rect(ctx, 134, 50, 14, 16, '#fef3c7');
  rect(ctx, 136, 53, 10, 2, '#92400e');
  rect(ctx, 136, 57, 8, 1, '#78350f');
  rect(ctx, 152, 49, 16, 18, '#fde68a');
  rect(ctx, 154, 52, 12, 2, '#b91c1c'); // crimson seal
  rect(ctx, 172, 52, 15, 15, '#fef3c7');
  rect(ctx, 140, 69, 18, 13, '#fde68a');
  rect(ctx, 164, 70, 18, 12, '#fef3c7');
  // Red pins
  rect(ctx, 140, 50, 2, 2, '#ef4444');
  rect(ctx, 159, 49, 2, 2, '#ef4444');
  rect(ctx, 179, 52, 2, 2, '#ef4444');

  // 5) Bookshelf on right (x: 274..310)
  rect(ctx, 274, 28, 36, 98, '#3b1e12');
  rect(ctx, 277, 31, 30, 92, '#1f120d');
  const bookColors = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0284c7'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = 48 + shelf * 22;
    rect(ctx, 277, sy, 30, 3, '#5c3317');
    for (let b = 0; b < 6; b++) {
      const bh = 11 + ((shelf + b) % 4);
      rect(ctx, 279 + b * 4, sy - bh, 3, bh, bookColors[(shelf * 3 + b) % bookColors.length]);
    }
  }

  // 6) Overhead Wrought-Iron Chandelier & Warm Candles
  rect(ctx, 159, 0, 2, 18, '#1e293b');
  rect(ctx, 136, 18, 48, 3, '#334155');
  for (const cx of [140, 152, 166, 178]) {
    rect(ctx, cx, 13, 3, 5, '#fef3c7');
    const cFl = Math.sin(tSec * 10 + cx) > 0 ? 1 : 0;
    rect(ctx, cx + 1, 10 - cFl, 1, 3 + cFl, '#fbbf24');
    ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.fillRect(cx - 6, 4, 15, 15);
  }

  // 7) Guild Wooden Counter (mid-right foreground)
  rect(ctx, 170, 104, 104, 30, '#3b1e12');
  rect(ctx, 168, 102, 108, 5, '#78350f');
  rect(ctx, 168, 102, 108, 2, '#b45309');
  // Flickering counter candle
  rect(ctx, 184, 94, 4, 8, '#fef3c7');
  ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
  ctx.fillRect(176, 82, 20, 20);
  rect(ctx, 185, 89 - (fl > 0 ? 1 : 0), 2, 5, '#fbbf24');
  rect(ctx, 185, 91, 2, 2, '#ffffff');
}

/**
 * Crisp 48x56 pixel-art half-body portrait of Guild Receptionist Lia
 * for the Story Prologue Dialogue Cutscene (matching Mockup 2).
 */
export function renderLiaBustPortraitSvg(): string {
  return `<svg class="lia-bust-svg" viewBox="0 0 48 56" shape-rendering="crispEdges" aria-hidden="true">
    <!-- Back golden hair -->
    <rect x="13" y="4" width="22" height="24" fill="#b45309"/>
    <rect x="11" y="8" width="26" height="22" fill="#d97706"/>
    <rect x="14" y="3" width="20" height="6" fill="#f59e0b"/>
    <rect x="16" y="2" width="16" height="4" fill="#fbbf24"/>
    <!-- Guild sky-blue hair ribbon -->
    <rect x="15" y="7" width="18" height="2" fill="#38bdf8"/>
    <rect x="18" y="6" width="12" height="1" fill="#bae6fd"/>
    <!-- Face -->
    <rect x="16" y="10" width="16" height="16" fill="#fed7aa"/>
    <rect x="15" y="13" width="18" height="11" fill="#fde68a"/>
    <!-- Front hair bangs -->
    <rect x="14" y="8" width="5" height="8" fill="#fbbf24"/>
    <rect x="29" y="8" width="5" height="8" fill="#fbbf24"/>
    <rect x="19" y="8" width="10" height="4" fill="#f59e0b"/>
    <rect x="21" y="9" width="5" height="2" fill="#fde047"/>
    <!-- Expressive eyes & blush -->
    <rect x="18" y="15" width="3" height="4" fill="#1e3a8a"/>
    <rect x="27" y="15" width="3" height="4" fill="#1e3a8a"/>
    <rect x="19" y="15" width="1" height="1" fill="#ffffff"/>
    <rect x="28" y="15" width="1" height="1" fill="#ffffff"/>
    <rect x="16" y="19" width="3" height="2" fill="#fb7185" fill-opacity="0.55"/>
    <rect x="29" y="19" width="3" height="2" fill="#fb7185" fill-opacity="0.55"/>
    <!-- Warm smile -->
    <rect x="22" y="21" width="4" height="2" fill="#e11d48"/>
    <rect x="23" y="21" width="2" height="1" fill="#fecdd3"/>
    <!-- Neck & white blouse collar -->
    <rect x="21" y="26" width="6" height="4" fill="#fed7aa"/>
    <rect x="15" y="29" width="18" height="7" fill="#f8fafc"/>
    <rect x="18" y="30" width="12" height="5" fill="#e2e8f0"/>
    <!-- Blue & Gold Guild Receptionist Vest -->
    <rect x="10" y="32" width="28" height="24" fill="#1e3a8a"/>
    <rect x="12" y="33" width="24" height="23" fill="#1d4ed8"/>
    <rect x="20" y="34" width="8" height="22" fill="#f8fafc"/>
    <!-- Gold vest trim & guild crest badge -->
    <rect x="19" y="34" width="1" height="22" fill="#fbbf24"/>
    <rect x="28" y="34" width="1" height="22" fill="#fbbf24"/>
    <rect x="30" y="37" width="4" height="5" fill="#fbbf24"/>
    <rect x="31" y="38" width="2" height="3" fill="#38bdf8"/>
    <!-- Puffed white sleeves -->
    <rect x="6" y="35" width="6" height="16" fill="#e2e8f0"/>
    <rect x="7" y="36" width="4" height="13" fill="#ffffff"/>
    <rect x="36" y="35" width="6" height="16" fill="#e2e8f0"/>
    <rect x="37" y="36" width="4" height="13" fill="#ffffff"/>
    <!-- Feather quill held in left hand -->
    <rect x="4" y="24" width="3" height="10" fill="#f8fafc"/>
    <rect x="5" y="21" width="3" height="6" fill="#e0f2fe"/>
    <rect x="6" y="34" width="2" height="10" fill="#d97706"/>
    <rect x="5" y="43" width="5" height="4" fill="#fed7aa"/>
  </svg>`;
}
