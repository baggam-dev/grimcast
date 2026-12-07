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

/**
 * Crisp 160x112 pixel-art Gothic Rune Archway Portal for the Main Title Screen (Concept B).
 */
export function createTitlePortalArchTexture(): THREE.CanvasTexture {
  const W = 160;
  const H = 112;
  const { canvas, ctx } = createPixelCanvas(W, H);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Base dark gothic stone masonry
  px(0, 0, W, H, '#121524');
  for (let row = 0; row < H; row += 8) {
    const offset = ((row / 8) % 2) * 8;
    for (let col = -8; col < W; col += 16) {
      const hash = ((row * 31 + col * 17) & 7);
      const tone = hash < 2 ? '#1c2135' : hash < 5 ? '#181c2e' : '#141827';
      px(col + offset + 1, row + 1, 14, 6, tone);
      px(col + offset + 1, row + 1, 14, 1, '#242a42');
    }
  }

  // Outer carved stone columns flanking the portal
  const drawColumn = (x: number) => {
    px(x, 0, 14, H, '#0b0e18');
    px(x + 1, 0, 12, H, '#23283d');
    px(x + 2, 0, 4, H, '#2e3550');
    px(x + 10, 0, 3, H, '#171b2b');
    for (let y = 0; y < H; y += 12) {
      px(x + 1, y, 12, 1, '#0e111d');
      px(x + 1, y + 1, 12, 1, '#394261');
    }
    // Column plinth base
    px(x - 1, H - 12, 16, 12, '#1e2336');
    px(x - 1, H - 12, 16, 2, '#3d4666');
  };
  drawColumn(24);
  drawColumn(122);

  // Archway geometry (center x=80, arch center y=54)
  const cx = 80;
  const archCy = 54;
  const outerR = 46;
  const runeRInner = 36;
  const doorR = 30;

  for (let y = 0; y < H; y++) {
    for (let x = 24; x < 136; x++) {
      const dx = x - cx;
      const dy = y < archCy ? y - archCy : 0;
      const dist = y < archCy ? Math.hypot(dx, dy) : Math.abs(dx);

      if (dist <= doorR) {
        // Deep abyssal dungeon doorway
        const depthFade = dist > doorR - 5 ? '#0b0e19' : '#03050b';
        px(x, y, 1, 1, depthFade);
      } else if (dist <= runeRInner) {
        // Inner carved stone rim
        const isSeam =
          y >= archCy
            ? y % 10 === 0
            : Math.abs(Math.atan2(dy, dx) * 18) % 3 < 0.22;
        px(x, y, 1, 1, isSeam ? '#0d101c' : '#20263b');
      } else if (dist <= outerR) {
        // Outer rune-carved gothic arch band
        const isBorder = dist > outerR - 2 || dist < runeRInner + 1.5;
        const isBlockSeam =
          y >= archCy
            ? y % 12 === 0
            : Math.abs(Math.atan2(dy, dx) * 14) % 2.4 < 0.18;
        px(x, y, 1, 1, isBorder ? '#0b0d17' : isBlockSeam ? '#131726' : '#2a314a');
      }
    }
  }

  // Subtle open heavy dungeon doors inside left/right edges of doorway
  px(51, 56, 7, 56, '#141016');
  px(52, 58, 5, 52, '#211920');
  px(52, 70, 5, 2, '#3c4359');
  px(52, 92, 5, 2, '#3c4359');
  px(102, 56, 7, 56, '#141016');
  px(103, 58, 5, 52, '#211920');
  px(103, 70, 5, 2, '#3c4359');
  px(103, 92, 5, 2, '#3c4359');

  // Glowing cyan arcane runes along the pillars and arch
  const drawRuneGlyph = (gx: number, gy: number, variant: number) => {
    // Soft cyan halo
    px(gx - 1, gy - 1, 5, 7, 'rgba(56, 189, 248, 0.22)');
    const c = '#38bdf8';
    const hi = '#e0f2fe';
    if (variant % 4 === 0) {
      px(gx + 1, gy, 1, 5, c);
      px(gx, gy + 1, 3, 1, hi);
      px(gx + 2, gy + 3, 1, 1, c);
    } else if (variant % 4 === 1) {
      px(gx, gy, 1, 5, c);
      px(gx + 1, gy + 1, 1, 1, hi);
      px(gx + 2, gy + 2, 1, 2, c);
      px(gx + 1, gy + 4, 1, 1, c);
    } else if (variant % 4 === 2) {
      px(gx, gy + 1, 3, 1, c);
      px(gx + 1, gy, 1, 5, hi);
      px(gx, gy + 4, 2, 1, c);
    } else {
      px(gx + 1, gy, 1, 5, c);
      px(gx, gy + 1, 1, 2, c);
      px(gx + 2, gy + 2, 1, 2, hi);
    }
  };

  // Vertical pillar runes (left & right)
  for (let i = 0; i < 6; i++) {
    const ry = 58 + i * 9;
    drawRuneGlyph(39, ry, i);
    drawRuneGlyph(118, ry, i + 2);
  }
  // Curved arch runes
  const archAngles = [-2.7, -2.35, -2.0, -1.57, -1.14, -0.79, -0.44];
  archAngles.forEach((ang, idx) => {
    const rx = Math.round(cx + Math.cos(ang) * 41) - 1;
    const ry = Math.round(archCy + Math.sin(ang) * 41) - 2;
    drawRuneGlyph(rx, ry, idx + 1);
  });

  // Tattered crimson banners on far left & right
  const drawTatteredBanner = (bx: number) => {
    px(bx, 0, 16, 48, '#3f0c16');
    px(bx + 2, 0, 12, 46, '#7f1d1d');
    px(bx + 4, 0, 8, 42, '#991b1b');
    px(bx + 7, 4, 2, 26, '#c89b44');
    // Tattered bottom notches
    px(bx, 44, 4, 6, '#121524');
    px(bx + 6, 46, 3, 4, '#121524');
    px(bx + 12, 42, 4, 8, '#121524');
  };
  drawTatteredBanner(3);
  drawTatteredBanner(W - 19);

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 32x48 pixel-art tall wrought-iron brazier stand with glowing embers.
 */
export function createBrazierStandTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 48);
  ctx.clearRect(0, 0, 32, 48);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Glowing hot coal bed at top of bowl
  px(7, 11, 18, 4, '#9a3412');
  px(9, 10, 14, 3, '#f97316');
  px(11, 10, 10, 2, '#facc15');
  px(14, 9, 4, 2, '#fef08a');

  // Iron brazier cage & rim
  px(5, 12, 22, 3, '#0b0e17');
  px(6, 13, 20, 2, '#475569');
  px(7, 15, 18, 6, '#1e293b');
  px(9, 16, 14, 4, '#334155');
  // Vertical iron cage bars
  px(8, 13, 2, 7, '#0f172a');
  px(15, 13, 2, 7, '#0f172a');
  px(22, 13, 2, 7, '#0f172a');
  // Bowl tapered base
  px(10, 21, 12, 3, '#1e293b');
  px(12, 24, 8, 2, '#334155');

  // Tall tripod iron legs
  px(14, 26, 4, 20, '#1e293b');
  px(15, 26, 1, 20, '#475569');
  // Left angled leg
  for (let i = 0; i < 20; i++) {
    px(12 - Math.floor(i * 0.25), 26 + i, 2, 1, i % 3 === 0 ? '#334155' : '#1e293b');
    px(18 + Math.floor(i * 0.25), 26 + i, 2, 1, i % 3 === 0 ? '#334155' : '#1e293b');
  }
  // Crossbar ring & feet
  px(9, 36, 14, 2, '#334155');
  px(6, 45, 5, 3, '#0f172a');
  px(13, 45, 6, 3, '#0f172a');
  px(21, 45, 5, 3, '#0f172a');

  return finalizePixelTexture(canvas);
}

/**
 * Pure blazing 24x28 pixel-art fire tongues (no wooden handle) for iron braziers.
 */
export function createBrazierFlameTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(24, 28);
  ctx.clearRect(0, 0, 24, 28);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Outer deep orange-red flame tongues
  px(5, 18, 14, 8, '#dc2626');
  px(4, 15, 16, 8, '#ea580c');
  px(6, 11, 12, 7, '#ea580c');
  px(8, 7, 8, 6, '#f97316');
  px(10, 3, 4, 5, '#f97316');
  px(11, 1, 2, 3, '#fb923c');
  // Side flame licks
  px(3, 12, 3, 5, '#ea580c');
  px(18, 11, 3, 6, '#ea580c');

  // Mid bright amber flame
  px(7, 17, 10, 7, '#f59e0b');
  px(8, 12, 8, 7, '#fbbf24');
  px(10, 7, 4, 6, '#fbbf24');

  // Hot yellow-white core
  px(9, 19, 6, 5, '#fef08a');
  px(10, 15, 4, 5, '#fef9c3');
  px(11, 12, 2, 3, '#ffffff');

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 32x40 pixel-art Goblin Raider (agile flanker with pointed ears, hood, and curved dagger).
 */
export function createGoblinSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 40);
  ctx.clearRect(0, 0, 32, 40);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Dark outline silhouette (shorter crouched posture)
  px(10, 8, 12, 9, '#090b12');
  px(8, 17, 16, 16, '#090b12');
  px(9, 33, 5, 6, '#090b12');
  px(18, 33, 5, 6, '#090b12');

  // Pointed green goblin ears sticking out left & right
  px(6, 11, 4, 3, '#22c55e');
  px(7, 12, 3, 1, '#4ade80');
  px(22, 11, 4, 3, '#22c55e');
  px(22, 12, 3, 1, '#4ade80');

  // Hooded head & fierce glowing yellow eyes
  px(11, 9, 10, 7, '#166534');
  px(12, 10, 8, 6, '#22c55e');
  px(11, 8, 10, 3, '#3f2e1f'); // leather hood top
  px(13, 12, 2, 2, '#facc15');
  px(17, 12, 2, 2, '#facc15');
  px(14, 15, 4, 1, '#090b12'); // grin

  // Tattered dark-leather vest & crimson scarf
  px(10, 17, 12, 3, '#991b1b'); // scarf
  px(10, 20, 12, 11, '#3f2e1f');
  px(12, 21, 8, 9, '#573d29');
  px(10, 25, 12, 2, '#c89b44'); // belt buckle

  // Legs & boots
  px(10, 31, 4, 7, '#166534');
  px(18, 31, 4, 7, '#166534');
  px(9, 36, 5, 3, '#292524');
  px(18, 36, 5, 3, '#292524');

  // Curved steel dagger raised on left
  px(5, 19, 4, 3, '#22c55e');
  px(3, 12, 2, 8, '#cbd5e1');
  px(4, 10, 2, 3, '#f8fafc');
  px(3, 20, 4, 2, '#b45309'); // hilt

  // Off-hand dagger on right
  px(23, 21, 4, 3, '#22c55e');
  px(26, 16, 2, 7, '#94a3b8');
  px(25, 22, 3, 2, '#b45309');

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 32x40 pixel-art Bomber Goblin hoisting a glowing lit iron bomb overhead.
 */
export function createBomberSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 40);
  ctx.clearRect(0, 0, 32, 40);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Lit spark & fuse at top
  px(18, 1, 3, 2, '#fef08a');
  px(19, 0, 1, 4, '#f97316');
  px(16, 3, 3, 2, '#d4a24c'); // fuse cord

  // Giant iron bomb held overhead
  px(9, 4, 14, 12, '#090b12');
  px(10, 5, 12, 10, '#1e293b');
  px(11, 6, 10, 8, '#334155');
  px(12, 6, 3, 3, '#94a3b8'); // metallic specular highlight
  px(14, 10, 4, 3, '#ef4444'); // glowing danger core
  px(15, 11, 2, 1, '#fef08a');

  // Goblin raised arms holding bomb
  px(6, 10, 4, 8, '#166534');
  px(7, 11, 2, 6, '#22c55e');
  px(22, 10, 4, 8, '#166534');
  px(23, 11, 2, 6, '#22c55e');

  // Pointed goblin ears & mischievous face under bomb
  px(6, 18, 4, 3, '#22c55e');
  px(22, 18, 4, 3, '#22c55e');
  px(10, 16, 12, 8, '#090b12');
  px(11, 17, 10, 6, '#22c55e');
  px(12, 19, 2, 2, '#f97316'); // manic fiery eyes
  px(18, 19, 2, 2, '#f97316');
  px(13, 22, 6, 1, '#fef08a'); // toothy grin

  // Crimson powder vest & legs
  px(10, 24, 12, 9, '#7f1d1d');
  px(12, 25, 8, 7, '#b91c1c');
  px(10, 28, 12, 2, '#f59e0b');
  px(10, 33, 4, 5, '#166534');
  px(18, 33, 4, 5, '#166534');
  px(9, 37, 5, 2, '#292524');
  px(18, 37, 5, 2, '#292524');

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 32x40 pixel-art Abyssal Priest (healer cultist with emerald-gold censer staff).
 */
export function createPriestSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 40);
  ctx.clearRect(0, 0, 32, 40);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Dark silhouette outline
  px(11, 3, 10, 10, '#090b12');
  px(9, 13, 14, 24, '#090b12');

  // Emerald-trimmed mitre hood & glowing green eyes
  px(12, 4, 8, 8, '#14532d');
  px(14, 2, 4, 3, '#e6bf6a'); // gold crest
  px(13, 6, 6, 5, '#091510');
  px(14, 7, 1, 2, '#4ade80');
  px(17, 7, 1, 2, '#4ade80');

  // Deep teal-emerald priest robe with gold cross stole
  px(10, 13, 12, 22, '#064e3b');
  px(12, 14, 8, 20, '#047857');
  px(15, 14, 2, 20, '#fde047'); // gold stole
  px(13, 18, 6, 2, '#fde047'); // cross bar
  px(10, 35, 12, 2, '#022c22');

  // Left hand channeling healing sigil
  px(5, 16, 5, 2, '#064e3b');
  px(3, 14, 4, 4, '#34d399');
  px(4, 15, 2, 2, '#ecfdf5');

  // Right golden healing censer staff
  px(23, 7, 2, 29, '#c89b44');
  px(21, 5, 6, 5, '#10b981');
  px(22, 6, 4, 3, '#a7f3d0');
  px(23, 7, 2, 1, '#ffffff');

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 44x52 pixel-art Lava Golem Lord boss sprite (obsidian basalt armor + blazing magma core).
 */
export function createLavaGolemBossSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(44, 52);
  ctx.clearRect(0, 0, 44, 52);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Volcanic crown horns
  px(12, 2, 4, 7, '#f97316');
  px(28, 2, 4, 7, '#f97316');
  px(13, 1, 2, 3, '#fef08a');
  px(29, 1, 2, 3, '#fef08a');

  // Massive basalt head
  px(13, 7, 18, 11, '#0c0a09');
  px(15, 8, 14, 9, '#292524');
  px(16, 9, 12, 7, '#44403c');
  // Blazing molten eyes & lava jaw crack
  px(17, 11, 3, 2, '#fef08a');
  px(24, 11, 3, 2, '#fef08a');
  px(18, 14, 8, 2, '#ef4444');
  px(20, 14, 4, 1, '#fde047');

  // Colossal jagged shoulders & torso
  px(4, 15, 36, 20, '#0c0a09');
  px(5, 16, 10, 14, '#292524'); // left pauldrons
  px(29, 16, 10, 14, '#292524'); // right pauldrons
  px(6, 17, 8, 5, '#57534e');
  px(30, 17, 8, 5, '#57534e');
  // Lava veins on shoulders
  px(8, 22, 4, 2, '#f97316');
  px(32, 22, 4, 2, '#f97316');

  // Armored obsidian chest with blazing magma core
  px(12, 18, 20, 17, '#1c1917');
  px(14, 19, 16, 15, '#44403c');
  px(17, 21, 10, 10, '#dc2626');
  px(18, 22, 8, 8, '#f97316');
  px(20, 24, 4, 4, '#fef08a');
  // Cracked lava seams
  px(14, 25, 3, 2, '#f97316');
  px(27, 25, 3, 2, '#f97316');
  px(21, 31, 2, 3, '#f97316');

  // Heavy molten fists
  px(2, 29, 9, 11, '#0c0a09');
  px(3, 30, 7, 9, '#44403c');
  px(4, 34, 5, 4, '#f97316');
  px(5, 35, 3, 2, '#fef08a');

  px(33, 29, 9, 11, '#0c0a09');
  px(34, 30, 7, 9, '#44403c');
  px(35, 34, 5, 4, '#f97316');
  px(36, 35, 3, 2, '#fef08a');

  // Thick basalt pillar legs
  px(12, 35, 8, 15, '#0c0a09');
  px(13, 36, 6, 13, '#292524');
  px(14, 41, 4, 2, '#ef4444');

  px(24, 35, 8, 15, '#0c0a09');
  px(25, 36, 6, 13, '#292524');
  px(26, 41, 4, 2, '#ef4444');

  return finalizePixelTexture(canvas);
}

/**
 * PixelCore-inspired procedural pixel-art Form (Normal) & Emissive pipeline:
 * keeps every normal/emissive texel locked to the crisp NearestFilter pixel grid
 * so real-time 3D torchlights and spell flashes sculpt stone, cloth, and sprites.
 */
function finalizeNormalTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function heightFieldToNormalTexture(
  height: Float32Array,
  width: number,
  heightPx: number,
  strength: number,
  wrap: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(width, heightPx);
  const img = ctx.createImageData(width, heightPx);
  const data = img.data;

  const sample = (x: number, y: number): number => {
    const sx = wrap
      ? ((x % width) + width) % width
      : Math.max(0, Math.min(width - 1, x));
    const sy = wrap
      ? ((y % heightPx) + heightPx) % heightPx
      : Math.max(0, Math.min(heightPx - 1, y));
    return height[sy * width + sx];
  };

  for (let y = 0; y < heightPx; y++) {
    for (let x = 0; x < width; x++) {
      const dhdx = (sample(x + 1, y) - sample(x - 1, y)) * 0.5;
      const dhdy = (sample(x, y + 1) - sample(x, y - 1)) * 0.5;
      // Canvas Y grows downward while OpenGL UV V grows upward, so +dhdy faces +Y.
      const nx = -dhdx * strength;
      const ny = dhdy * strength;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * width + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeNormalTexture(canvas, repeatX, repeatY);
}

export function createStoneFloorNormalTexture(): THREE.CanvasTexture {
  const W = 32;
  const H = 32;
  const height = new Float32Array(W * H);
  // Grout recessed at 0.0
  const tiles = [
    { x: 1, y: 1, w: 14, h: 14 },
    { x: 17, y: 1, w: 14, h: 14 },
    { x: 1, y: 17, w: 14, h: 14 },
    { x: 17, y: 17, w: 14, h: 14 },
  ];

  for (const t of tiles) {
    for (let dy = 0; dy < t.h; dy++) {
      for (let dx = 0; dx < t.w; dx++) {
        const isBevel = dx === 0 || dy === 0 || dx === t.w - 1 || dy === t.h - 1;
        let h = isBevel ? 0.62 : 1.0;
        if ((dx === 3 && dy === 4) || (dx === 4 && dy === 4) || (dx === 9 && dy === 10)) {
          h = 1.08;
        } else if (
          (dx >= 6 && dx <= 8 && dy === 7) ||
          (dx === 11 && (dy === 3 || dy === 4))
        ) {
          h = 0.82;
        }
        height[(t.y + dy) * W + (t.x + dx)] = h;
      }
    }
  }

  return heightFieldToNormalTexture(height, W, H, 2.2, true, 6, 9);
}

export function createStoneWallNormalTexture(
  repeatX = 2,
  repeatY = 2,
): THREE.CanvasTexture {
  const W = 32;
  const H = 32;
  const height = new Float32Array(W * H);

  const rows = [
    { y: 1, h: 7, offsets: [1, 17] },
    { y: 9, h: 7, offsets: [9, 25, -7] },
    { y: 17, h: 7, offsets: [1, 17] },
    { y: 25, h: 6, offsets: [9, 25, -7] },
  ];

  for (const row of rows) {
    for (const ox of row.offsets) {
      for (let dy = 0; dy < row.h; dy++) {
        for (let dx = 0; dx < 15; dx++) {
          const px = ox + dx;
          if (px < 0 || px >= W) continue;
          const isBevel = dx === 0 || dy === 0 || dx === 14 || dy === row.h - 1;
          let h = isBevel ? 0.65 : 1.0;
          if (dy === 3 && (dx === 5 || dx === 6)) {
            h = 0.82;
          }
          height[(row.y + dy) * W + px] = h;
        }
      }
    }
  }

  return heightFieldToNormalTexture(height, W, H, 2.4, true, repeatX, repeatY);
}

export function createBannerNormalTexture(): THREE.CanvasTexture {
  const W = 16;
  const H = 32;
  const height = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y < 2 && x >= 1 && x <= 14) {
        height[y * W + x] = 1.15;
      } else if (x >= 2 && x <= 13 && y >= 2) {
        // Three vertical draped cloth folds across the banner
        const fold = 0.65 + Math.sin(((x - 2) / 11) * Math.PI * 5) * 0.25;
        height[y * W + x] = fold;
      }
    }
  }

  return heightFieldToNormalTexture(height, W, H, 1.8, false);
}

/**
 * Generates a rounded pixel-art tangent-space normal map from any sprite's albedo canvas
 * using silhouette distance (formRound) + subtle luminance relief.
 */
export function createSpriteNormalFromAlbedo(
  albedoTex: THREE.CanvasTexture,
  strength = 1.65,
): THREE.CanvasTexture {
  const srcCanvas = albedoTex.image as HTMLCanvasElement;
  const W = srcCanvas.width;
  const H = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    return heightFieldToNormalTexture(new Float32Array(W * H), W, H, strength, false);
  }
  const srcData = srcCtx.getImageData(0, 0, W, H).data;

  // 2-pass Chamfer distance-to-transparent-edge inside the sprite silhouette
  const INF = 999;
  const dist = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    dist[i] = srcData[i * 4 + 3] >= 128 ? INF : 0;
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[idx - 1] + 1);
      if (y > 0) d = Math.min(d, dist[idx - W] + 1);
      if (x > 0 && y > 0) d = Math.min(d, dist[idx - W - 1] + 1.414);
      if (x < W - 1 && y > 0) d = Math.min(d, dist[idx - W + 1] + 1.414);
      dist[idx] = d;
    }
  }
  for (let y = H - 1; y >= 0; y--) {
    for (let x = W - 1; x >= 0; x--) {
      const idx = y * W + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x < W - 1) d = Math.min(d, dist[idx + 1] + 1);
      if (y < H - 1) d = Math.min(d, dist[idx + W] + 1);
      if (x < W - 1 && y < H - 1) d = Math.min(d, dist[idx + W + 1] + 1.414);
      if (x > 0 && y < H - 1) d = Math.min(d, dist[idx + W - 1] + 1.414);
      dist[idx] = d;
    }
  }

  const height = new Float32Array(W * H);
  const maxBevel = 4.5;
  for (let i = 0; i < W * H; i++) {
    const a = srcData[i * 4 + 3];
    if (a < 128) {
      height[i] = 0;
      continue;
    }
    const r = srcData[i * 4] / 255;
    const g = srcData[i * 4 + 1] / 255;
    const b = srcData[i * 4 + 2] / 255;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const bevel = Math.min(1, dist[i] / maxBevel);
    // Smooth rounded dome profile + subtle detail relief from pixel luminance
    const dome = Math.sqrt(Math.max(0, 1 - (1 - bevel) * (1 - bevel)));
    height[i] = dome * 0.78 + luma * 0.28;
  }

  return heightFieldToNormalTexture(height, W, H, strength, false);
}

/**
 * Generates a stone-relief normal map from an opaque architectural pixel canvas (e.g. Title Portal Arch).
 */
export function createSurfaceNormalFromAlbedo(
  albedoTex: THREE.CanvasTexture,
  strength = 1.9,
): THREE.CanvasTexture {
  const srcCanvas = albedoTex.image as HTMLCanvasElement;
  const W = srcCanvas.width;
  const H = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d');
  const height = new Float32Array(W * H);
  if (srcCtx) {
    const srcData = srcCtx.getImageData(0, 0, W, H).data;
    for (let i = 0; i < W * H; i++) {
      const r = srcData[i * 4] / 255;
      const g = srcData[i * 4 + 1] / 255;
      const b = srcData[i * 4 + 2] / 255;
      height[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
  }
  return heightFieldToNormalTexture(height, W, H, strength, false);
}

/**
 * Extracts crisp self-luminous pixel accents (glowing eyes, runes, arcane orbs, magma cracks,
 * bomb fuses) from an albedo canvas while excluding neutral bone, steel, skin, and dark cloth.
 */
export function createEmissiveFromAlbedo(
  albedoTex: THREE.CanvasTexture,
): THREE.CanvasTexture {
  const srcCanvas = albedoTex.image as HTMLCanvasElement;
  const W = srcCanvas.width;
  const H = srcCanvas.height;
  const { canvas, ctx } = createPixelCanvas(W, H);
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    return finalizePixelTexture(canvas);
  }

  const srcData = srcCtx.getImageData(0, 0, W, H).data;
  const outImg = ctx.createImageData(W, H);
  const out = outImg.data;

  for (let i = 0; i < W * H; i++) {
    const idx = i * 4;
    const a = srcData[idx + 3];
    if (a < 128) continue;

    const r = srcData[idx];
    const g = srcData[idx + 1];
    const b = srcData[idx + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max > 0 ? (max - min) / max : 0;

    // Bright saturated accents (amber/gold eyes, magma, fuses, cyan/violet/emerald runes & orbs)
    // plus bright cyan/emerald hot cores, excluding pale bone/steel (low sat) and goblin skin (max < 210).
    const isSaturatedGlow = max >= 210 && sat >= 0.4;
    const isCoolHotCore = max >= 235 && sat >= 0.22 && (b - r >= 20 || g - r >= 20);
    if (isSaturatedGlow || isCoolHotCore) {
      out[idx] = r;
      out[idx + 1] = g;
      out[idx + 2] = b;
      out[idx + 3] = 255;
    }
  }

  ctx.putImageData(outImg, 0, 0);
  return finalizePixelTexture(canvas);
}

/**
 * Crisp 32x40 pixel-art Crimson Charger Knight (horned plate armor + glowing lance).
 */
export function createChargerSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 40);
  ctx.clearRect(0, 0, 32, 40);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Crimson helmet plume & curved dark horns
  px(13, 1, 6, 4, '#ef4444');
  px(14, 0, 4, 2, '#f97316');
  px(6, 4, 3, 4, '#cbd5e1');
  px(23, 4, 3, 4, '#cbd5e1');
  px(8, 6, 2, 3, '#94a3b8');
  px(22, 6, 2, 3, '#94a3b8');

  // Heavy horned helm & blazing crimson visor
  px(9, 6, 14, 10, '#090b12');
  px(10, 7, 12, 8, '#334155');
  px(11, 8, 10, 6, '#475569');
  px(11, 10, 10, 2, '#090b12');
  px(12, 10, 3, 2, '#ef4444');
  px(17, 10, 3, 2, '#ef4444');
  px(13, 10, 1, 1, '#fef08a');
  px(18, 10, 1, 1, '#fef08a');

  // Broad dark-steel pauldrons & crimson tabard
  px(5, 16, 22, 14, '#090b12');
  px(6, 17, 6, 7, '#475569');
  px(20, 17, 6, 7, '#475569');
  px(7, 18, 4, 2, '#94a3b8');
  px(21, 18, 4, 2, '#94a3b8');
  px(11, 17, 10, 12, '#7f1d1d');
  px(13, 18, 6, 10, '#b91c1c');
  px(15, 19, 2, 8, '#fbbf24'); // gold tabard stripe

  // Greaves
  px(9, 30, 5, 8, '#1e293b');
  px(18, 30, 5, 8, '#1e293b');
  px(10, 31, 3, 6, '#475569');
  px(19, 31, 3, 6, '#475569');
  px(8, 37, 6, 2, '#0f172a');
  px(18, 37, 6, 2, '#0f172a');

  // Couched jousting lance on right side
  px(26, 3, 3, 24, '#cbd5e1');
  px(27, 1, 1, 4, '#f8fafc');
  px(25, 12, 5, 3, '#ef4444');
  px(26, 25, 3, 5, '#78350f');

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 32x40 pixel-art Phantom Wraith Assassin (cyan-violet hood + spectral blades).
 */
export function createWraithSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 40);
  ctx.clearRect(0, 0, 32, 40);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Pointed spectral hood
  px(12, 3, 8, 3, '#312e81');
  px(9, 6, 14, 10, '#1e1b4b');
  px(11, 8, 10, 7, '#090b12');
  px(12, 10, 3, 2, '#38bdf8');
  px(17, 10, 3, 2, '#38bdf8');
  px(13, 10, 1, 1, '#e0f2fe');
  px(18, 10, 1, 1, '#e0f2fe');

  // Floating tattered spectral cloak (no solid feet — hovers!)
  px(7, 16, 18, 14, '#312e81');
  px(9, 17, 14, 12, '#4338ca');
  px(12, 18, 8, 9, '#6366f1');
  px(8, 30, 4, 5, '#312e81');
  px(14, 30, 4, 7, '#4338ca');
  px(20, 30, 4, 5, '#312e81');
  px(15, 35, 2, 3, '#38bdf8');

  // Twin glowing cyan spectral scythes/blades
  px(2, 14, 4, 12, '#38bdf8');
  px(3, 12, 2, 10, '#e0f2fe');
  px(26, 14, 4, 12, '#38bdf8');
  px(27, 12, 2, 10, '#e0f2fe');

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 32x40 pixel-art Abyssal Necromancer (bone crown + emerald-violet skull staff).
 */
export function createNecromancerSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(32, 40);
  ctx.clearRect(0, 0, 32, 40);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Bone crown horns
  px(9, 2, 2, 5, '#e2e8f0');
  px(21, 2, 2, 5, '#e2e8f0');
  px(14, 3, 4, 3, '#4ade80');

  // Hood & glowing green eyes
  px(10, 6, 12, 10, '#090b12');
  px(11, 7, 10, 8, '#3b0764');
  px(12, 10, 2, 2, '#4ade80');
  px(18, 10, 2, 2, '#4ade80');

  // Dark cultist robes with bone rib markings
  px(8, 16, 16, 21, '#1e1b4b');
  px(10, 17, 12, 19, '#4c1d95');
  px(12, 19, 8, 2, '#cbd5e1');
  px(13, 22, 6, 2, '#cbd5e1');
  px(14, 25, 4, 2, '#cbd5e1');
  px(10, 35, 12, 3, '#0f172a');

  // Skull summoning staff on right
  px(25, 10, 2, 28, '#78350f');
  px(23, 5, 6, 6, '#e2e8f0');
  px(24, 7, 1, 2, '#22c55e');
  px(27, 7, 1, 2, '#22c55e');
  px(25, 3, 2, 2, '#4ade80');

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 40x48 pixel-art Frost Queen Boss (glacial crown, crystalline robes, ice aura).
 */
export function createFrostQueenBossSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(40, 48);
  ctx.clearRect(0, 0, 40, 48);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Tall glacial spire crown
  px(18, 1, 4, 7, '#e0f2fe');
  px(13, 3, 3, 5, '#7dd3fc');
  px(24, 3, 3, 5, '#7dd3fc');
  px(12, 7, 16, 3, '#38bdf8');

  // Pale regal face & icy blazing eyes
  px(14, 10, 12, 10, '#0f172a');
  px(15, 11, 10, 8, '#dbeafe');
  px(16, 14, 3, 2, '#38bdf8');
  px(21, 14, 3, 2, '#38bdf8');
  px(17, 14, 1, 1, '#ffffff');
  px(22, 14, 1, 1, '#ffffff');

  // Flowing sapphire & frost mantle
  px(9, 20, 22, 24, '#0c4a6e');
  px(11, 21, 18, 22, '#0284c7');
  px(14, 22, 12, 20, '#38bdf8');
  px(17, 23, 6, 18, '#e0f2fe');
  px(10, 42, 20, 4, '#7dd3fc');

  // Floating ice crystal shards flanking left & right
  px(2, 14, 5, 10, '#38bdf8');
  px(3, 12, 3, 8, '#e0f2fe');
  px(33, 14, 5, 10, '#38bdf8');
  px(34, 12, 3, 8, '#e0f2fe');

  return finalizePixelTexture(canvas);
}

/**
 * Crisp 44x52 pixel-art Final Boss: Abyssal Demon Lord (giant horns, crimson armor, molten greatsword).
 */
export function createDemonLordBossSpriteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(44, 52);
  ctx.clearRect(0, 0, 44, 52);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };

  // Massive curved obsidian-crimson demon horns
  px(5, 2, 4, 8, '#ef4444');
  px(8, 6, 5, 5, '#7f1d1d');
  px(35, 2, 4, 8, '#ef4444');
  px(31, 6, 5, 5, '#7f1d1d');

  // Demon crown & blazing eyes
  px(14, 7, 16, 13, '#090b12');
  px(15, 8, 14, 11, '#27121b');
  px(17, 12, 4, 3, '#f59e0b');
  px(23, 12, 4, 3, '#f59e0b');
  px(18, 13, 2, 1, '#fef08a');
  px(24, 13, 2, 1, '#fef08a');

  // Towering obsidian plate torso + molten heart core
  px(8, 20, 28, 20, '#090b12');
  px(10, 21, 24, 18, '#3f1522');
  px(13, 22, 18, 16, '#7f1d1d');
  px(18, 25, 8, 8, '#f97316');
  px(20, 27, 4, 4, '#fef08a');

  // Demon wings/cloak spikes
  px(2, 18, 6, 16, '#450a0a');
  px(36, 18, 6, 16, '#450a0a');

  // Armored legs
  px(12, 40, 7, 10, '#1e1b24');
  px(25, 40, 7, 10, '#1e1b24');
  px(11, 48, 8, 3, '#450a0a');
  px(25, 48, 8, 3, '#450a0a');

  // Blazing Demon Greatsword on right
  px(38, 4, 4, 30, '#ef4444');
  px(39, 2, 2, 28, '#fef08a');
  px(35, 32, 10, 3, '#fbbf24');
  px(39, 35, 2, 7, '#78350f');

  return finalizePixelTexture(canvas);
}





