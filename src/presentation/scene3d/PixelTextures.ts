import * as THREE from 'three';

function createPixelCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D context for pixel texture');
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function finalizePixelTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createStoneFloorTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 32);
  // Deep blue-slate grout base
  ctx.fillStyle = '#121726';
  ctx.fillRect(0, 0, 32, 32);

  const tiles = [
    { x: 1, y: 1, w: 14, h: 14, c: '#263047', hi: '#34415e', lo: '#1b2234' },
    { x: 17, y: 1, w: 14, h: 14, c: '#222b40', hi: '#303c57', lo: '#192030' },
    { x: 1, y: 17, w: 14, h: 14, c: '#232c42', hi: '#323f5b', lo: '#181f30' },
    { x: 17, y: 17, w: 14, h: 14, c: '#28324a', hi: '#374666', lo: '#1d2438' },
  ];

  for (const t of tiles) {
    ctx.fillStyle = t.c;
    ctx.fillRect(t.x, t.y, t.w, t.h);
    // Top-left bevel highlight
    ctx.fillStyle = t.hi;
    ctx.fillRect(t.x, t.y, t.w, 1);
    ctx.fillRect(t.x, t.y, 1, t.h);
    // Bottom-right shadow
    ctx.fillStyle = t.lo;
    ctx.fillRect(t.x, t.y + t.h - 1, t.w, 1);
    ctx.fillRect(t.x + t.w - 1, t.y, 1, t.h);
    // Subtle stone speckles
    ctx.fillStyle = t.hi;
    ctx.fillRect(t.x + 3, t.y + 4, 2, 1);
    ctx.fillRect(t.x + 9, t.y + 10, 1, 2);
    ctx.fillStyle = t.lo;
    ctx.fillRect(t.x + 6, t.y + 7, 3, 1);
    ctx.fillRect(t.x + 11, t.y + 3, 1, 2);
  }

  return finalizePixelTexture(canvas, 6, 9);
}

export function createStoneWallTexture(repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 32);
  ctx.fillStyle = '#0e1320';
  ctx.fillRect(0, 0, 32, 32);

  const rows = [
    { y: 1, h: 7, offsets: [1, 17] },
    { y: 9, h: 7, offsets: [9, 25, -7] },
    { y: 17, h: 7, offsets: [1, 17] },
    { y: 25, h: 6, offsets: [9, 25, -7] },
  ];

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (const ox of row.offsets) {
      const shade = (r + ox) % 2 === 0 ? '#27314a' : '#212a40';
      ctx.fillStyle = shade;
      ctx.fillRect(ox, row.y, 15, row.h);
      ctx.fillStyle = '#364463';
      ctx.fillRect(ox, row.y, 15, 1);
      ctx.fillStyle = '#171d2e';
      ctx.fillRect(ox, row.y + row.h - 1, 15, 1);
      ctx.fillRect(ox + 5, row.y + 3, 2, 1);
    }
  }

  return finalizePixelTexture(canvas, repeatX, repeatY);
}

export function createBannerTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(16, 32);
  ctx.clearRect(0, 0, 16, 32);

  // Dark gold rod
  ctx.fillStyle = '#a87d36';
  ctx.fillRect(1, 0, 14, 2);
  // Crimson cloth body with swallowtail cut
  ctx.fillStyle = '#731922';
  ctx.fillRect(2, 2, 12, 25);
  ctx.fillRect(2, 27, 4, 3);
  ctx.fillRect(10, 27, 4, 3);
  ctx.fillRect(2, 30, 2, 2);
  ctx.fillRect(12, 30, 2, 2);

  // Inner highlight
  ctx.fillStyle = '#8f222d';
  ctx.fillRect(4, 3, 8, 22);

  // Gold border trim
  ctx.fillStyle = '#c89b44';
  ctx.fillRect(3, 3, 1, 23);
  ctx.fillRect(12, 3, 1, 23);
  ctx.fillRect(3, 3, 10, 1);

  // Golden arcane cross sigil
  ctx.fillStyle = '#e5bc64';
  ctx.fillRect(7, 9, 2, 10);
  ctx.fillRect(5, 13, 6, 2);
  ctx.fillRect(6, 11, 4, 1);
  ctx.fillRect(6, 16, 4, 1);

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 32x40 pixel-art Skeleton Warrior inspired by concept-07:
 * clear bone silhouette, glowing amber eyes, iron sword & round cross-shield.
 */
export function createSkeletonSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 40);
  ctx.clearRect(0, 0, 32, 40);

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Dark outline helper behind body for readability against stone dungeon
  px(12, 3, 8, 9, '#090b12'); // skull outline
  px(11, 12, 10, 11, '#090b12'); // torso outline
  px(11, 23, 10, 15, '#090b12'); // legs outline

  // Skull
  px(13, 4, 6, 6, '#e7dec8');
  px(14, 3, 4, 1, '#f4eedd');
  px(14, 10, 4, 2, '#c8bca2'); // jaw
  // Glowing amber eyes
  px(14, 6, 1, 2, '#ffae33');
  px(17, 6, 1, 2, '#ffae33');
  px(15, 8, 2, 1, '#261e1a'); // nasal cavity

  // Ribcage & spine
  px(15, 12, 2, 10, '#c8bca2');
  px(12, 13, 8, 2, '#e7dec8');
  px(13, 16, 6, 1, '#dfd4ba');
  px(13, 18, 6, 1, '#c8bca2');
  px(14, 20, 4, 2, '#b5a88d'); // pelvis

  // Tattered dark cloak/loincloth
  px(12, 21, 8, 4, '#362730');
  px(13, 22, 6, 2, '#4c3542');

  // Legs
  px(12, 25, 2, 12, '#dfd4ba');
  px(18, 25, 2, 12, '#c8bca2');
  px(11, 36, 3, 2, '#9f937a'); // left foot
  px(18, 36, 4, 2, '#9f937a'); // right foot

  // Left arm holding upright iron sword
  px(8, 14, 4, 2, '#dfd4ba');
  px(7, 15, 2, 6, '#c8bca2');
  // Sword blade + hilt
  px(5, 5, 2, 12, '#9fb0c7');
  px(6, 5, 1, 12, '#dce7f5');
  px(4, 17, 5, 1, '#c89b44'); // crossguard
  px(6, 18, 1, 3, '#5c3c24'); // grip

  // Right arm & round iron-rimmed wooden shield
  px(20, 14, 3, 2, '#c8bca2');
  px(21, 14, 8, 12, '#090b12'); // shield outline
  px(22, 15, 6, 10, '#6e492e'); // wood body
  px(23, 16, 4, 8, '#875b39');
  // Steel rim + cross emblem
  px(22, 15, 6, 1, '#98a6b8');
  px(22, 24, 6, 1, '#98a6b8');
  px(22, 15, 1, 10, '#98a6b8');
  px(27, 15, 1, 10, '#98a6b8');
  px(24, 17, 2, 6, '#e5bc64');
  px(23, 19, 4, 2, '#e5bc64');

  return finalizePixelTexture(canvas);
}

/**
 * Heavy frontline Shieldbearer pixel sprite (32x40) holding a massive iron-and-gold tower shield.
 */
export function createShieldbearerSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 40);
  ctx.clearRect(0, 0, 32, 40);

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Armored helm + plume
  px(12, 2, 8, 2, '#dc2626'); // red crest
  px(10, 4, 12, 9, '#0b0e17'); // helm outline
  px(11, 5, 10, 7, '#5a6882'); // steel helm
  px(12, 6, 8, 2, '#8fa3c4'); // highlight
  px(12, 8, 8, 2, '#141926'); // visor slit
  px(13, 8, 2, 1, '#fbbf24'); // glowing left eye
  px(17, 8, 2, 1, '#fbbf24'); // glowing right eye

  // Broad armored shoulders & legs
  px(6, 13, 20, 6, '#334155');
  px(7, 14, 18, 4, '#64748b');
  px(9, 28, 5, 10, '#334155');
  px(18, 28, 5, 10, '#334155');
  px(8, 36, 6, 3, '#1e293b');
  px(18, 36, 6, 3, '#1e293b');

  // Halberd spear tip behind right shoulder
  px(25, 3, 2, 16, '#94a3b8');
  px(24, 5, 4, 4, '#cbd5e1');

  // Massive Front Tower Shield (covers center-left torso unmistakably)
  px(4, 13, 19, 21, '#070a12'); // dark outline
  px(5, 14, 17, 19, '#3b4a66'); // iron plate body
  px(6, 15, 15, 17, '#4f6282'); // inner steel
  // Gold reinforced rim
  px(5, 14, 17, 2, '#e5b95c');
  px(5, 31, 17, 2, '#e5b95c');
  px(5, 14, 2, 19, '#e5b95c');
  px(20, 14, 2, 19, '#e5b95c');
  // Glowing blue rune emblem on tower shield
  px(12, 18, 3, 11, '#7dd3fc');
  px(9, 22, 9, 3, '#7dd3fc');
  px(13, 22, 1, 3, '#f0f9ff');

  return finalizePixelTexture(canvas);
}

export function createTorchFlameTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(16, 24);
  ctx.clearRect(0, 0, 16, 24);

  // Torch wooden handle & iron sconce
  ctx.fillStyle = '#4e3322';
  ctx.fillRect(7, 14, 2, 9);
  ctx.fillStyle = '#2d3446';
  ctx.fillRect(5, 12, 6, 3);

  // Outer red-orange flame
  ctx.fillStyle = '#d94816';
  ctx.fillRect(5, 6, 6, 6);
  ctx.fillRect(6, 3, 4, 4);
  ctx.fillRect(7, 1, 2, 3);

  // Mid orange-gold flame
  ctx.fillStyle = '#ff8c1a';
  ctx.fillRect(6, 6, 4, 6);
  ctx.fillRect(7, 4, 2, 3);

  // Bright yellow-white core
  ctx.fillStyle = '#fff099';
  ctx.fillRect(7, 8, 2, 4);

  return finalizePixelTexture(canvas);
}

export function createRuneCircleTexture(hexColor: string): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);

  const cx = 32;
  const cy = 32;

  // Outer crisp pixel ring
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dist = Math.hypot(x - cx + 0.5, y - cy + 0.5);
      if (dist >= 27.5 && dist <= 30.5) {
        ctx.fillStyle = hexColor;
        ctx.fillRect(x, y, 1, 1);
      } else if (dist >= 21 && dist <= 22.5) {
        ctx.fillStyle = hexColor;
        ctx.globalAlpha = 0.65;
        ctx.fillRect(x, y, 1, 1);
        ctx.globalAlpha = 1;
      } else if (dist < 27.5) {
        ctx.fillStyle = hexColor;
        ctx.globalAlpha = 0.18;
        ctx.fillRect(x, y, 1, 1);
        ctx.globalAlpha = 1;
      }
    }
  }

  // Cardinal tick marks
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(31, 2, 2, 5);
  ctx.fillRect(31, 57, 2, 5);
  ctx.fillRect(2, 31, 5, 2);
  ctx.fillRect(57, 31, 5, 2);

  return finalizePixelTexture(canvas);
}

export function createTelegraphIconTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(16, 16);
  ctx.clearRect(0, 0, 16, 16);

  // Dark diamond outline
  ctx.fillStyle = '#090b12';
  ctx.fillRect(5, 1, 6, 14);
  ctx.fillRect(3, 3, 10, 10);
  ctx.fillRect(1, 5, 14, 6);

  // Urgent red-amber interior
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(6, 2, 4, 12);
  ctx.fillRect(4, 4, 8, 8);
  ctx.fillRect(2, 6, 12, 4);

  // Crisp bright yellow exclamation mark
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(7, 3, 2, 6);
  ctx.fillRect(7, 11, 2, 2);

  return finalizePixelTexture(canvas);
}

export function createRangedTelegraphTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(16, 16);
  ctx.clearRect(0, 0, 16, 16);

  // Outer cyan ring [◎] signaling reflectable ranged attack
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const dist = Math.hypot(x - 7.5, y - 7.5);
      if (dist >= 5.2 && dist <= 7.2) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x, y, 1, 1);
      } else if (dist <= 2.6) {
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return finalizePixelTexture(canvas);
}

/**
 * Crisp 32x40 pixel-art Abyssal Mage (inspired by concept-07 right-side lightning caster).
 */
export function createMageSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 40);
  ctx.clearRect(0, 0, 32, 40);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Dark silhouette outline
  px(11, 3, 10, 10, '#090b12');
  px(9, 13, 14, 24, '#090b12');

  // Hood & glowing cyan eyes
  px(12, 4, 8, 8, '#3b2454');
  px(13, 5, 6, 6, '#140c24');
  px(14, 7, 1, 2, '#38bdf8');
  px(17, 7, 1, 2, '#38bdf8');

  // Arcane purple robe with gold trim
  px(10, 13, 12, 22, '#4a2159');
  px(12, 14, 8, 20, '#622b75');
  px(15, 13, 2, 22, '#d4a24c'); // central gold sash
  px(11, 21, 10, 2, '#c89b44'); // belt
  px(10, 35, 12, 2, '#2d153b');

  // Left outstretched hand with arcane spark
  px(5, 16, 5, 2, '#4a2159');
  px(3, 15, 3, 3, '#38bdf8');
  px(4, 16, 1, 1, '#ffffff');

  // Right arcane staff with glowing orb
  px(23, 8, 2, 28, '#5c3c24');
  px(22, 6, 4, 4, '#38bdf8');
  px(23, 7, 2, 2, '#e0f2fe');

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 40x48 pixel-art Abyssal Lich Lord boss sprite.
 */
export function createBossLichSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(40, 48);
  ctx.clearRect(0, 0, 40, 48);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Horned golden crown
  px(13, 3, 2, 5, '#e6bf6a');
  px(25, 3, 2, 5, '#e6bf6a');
  px(15, 5, 10, 3, '#c89b44');
  px(19, 2, 2, 4, '#fde047');

  // Skull face + violet eyes
  px(15, 8, 10, 9, '#090b12');
  px(16, 9, 8, 7, '#e2d7c5');
  px(17, 11, 2, 2, '#c084fc');
  px(21, 11, 2, 2, '#c084fc');
  px(19, 14, 2, 2, '#1f1629');

  // Broad royal dark-crimson & violet mantle
  px(8, 17, 24, 28, '#170d26');
  px(10, 18, 20, 25, '#3b1548');
  px(12, 19, 16, 22, '#581c5c');
  // Gold shoulder pauldrons & chest rune
  px(8, 17, 6, 4, '#c89b44');
  px(26, 17, 6, 4, '#c89b44');
  px(18, 21, 4, 14, '#e6bf6a');
  px(15, 25, 10, 2, '#e6bf6a');

  // Arcane scepter on right
  px(33, 8, 2, 36, '#7c5329');
  px(31, 5, 6, 6, '#a855f7');
  px(32, 6, 4, 4, '#f3e8ff');

  return finalizePixelTexture(canvas);
}


