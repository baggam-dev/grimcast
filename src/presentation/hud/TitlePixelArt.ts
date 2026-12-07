/**
 * Crisp pixel-art SVG generators for the GRIMCAST Main Title Screen (Concept B).
 * Uses strict integer pixel grids with shape-rendering="crispEdges" so icons and
 * logo stay razor-sharp on both 1x and Retina displays.
 */

const GLYPHS: Record<string, string[]> = {
  G: [
    '.11111.',
    '11...11',
    '11.....',
    '11..111',
    '11...11',
    '11...11',
    '.11111.',
  ],
  R: [
    '111111.',
    '11...11',
    '11...11',
    '111111.',
    '11..11.',
    '11...11',
    '11...11',
  ],
  I: [
    '11111',
    '..11.',
    '..11.',
    '..11.',
    '..11.',
    '..11.',
    '11111',
  ],
  M: [
    '11...11',
    '111.111',
    '1111111',
    '11.1.11',
    '11...11',
    '11...11',
    '11...11',
  ],
  C: [
    '.11111.',
    '11...11',
    '11.....',
    '11.....',
    '11.....',
    '11...11',
    '.11111.',
  ],
  A: [
    '..111..',
    '.11.11.',
    '11...11',
    '1111111',
    '11...11',
    '11...11',
    '11...11',
  ],
  S: [
    '.11111.',
    '11...11',
    '11.....',
    '.11111.',
    '.....11',
    '11...11',
    '.11111.',
  ],
  T: [
    '1111111',
    '..111..',
    '..111..',
    '..111..',
    '..111..',
    '..111..',
    '..111..',
  ],
};

function drawFlameSprite(
  ox: number,
  oy: number,
  outer: string,
  mid: string,
  core: string,
): string {
  const pixels: Array<[number, number, string]> = [
    [2, 0, outer],
    [1, 1, outer],
    [2, 1, mid],
    [3, 1, outer],
    [0, 2, outer],
    [1, 2, mid],
    [2, 2, core],
    [3, 2, mid],
    [4, 2, outer],
    [0, 3, outer],
    [1, 3, mid],
    [2, 3, core],
    [3, 3, mid],
    [4, 3, outer],
    [1, 4, mid],
    [2, 4, core],
    [3, 4, mid],
  ];
  return pixels
    .map(([x, y, c]) => `<rect x="${ox + x}" y="${oy + y}" width="1" height="1" fill="${c}"/>`)
    .join('');
}

/**
 * Renders the gothic silver-gold pixel-art GRIMCAST logo with wizard hat sigil,
 * orange fire crest on the left, and cyan frost flame on the right.
 */
export function renderTitleLogoSvg(): string {
  const letters = ['G', 'R', 'I', 'M', 'C', 'A', 'S', 'T'];
  const startY = 8;
  let cursorX = 3;

  const outlineRects: string[] = [];
  const fillRects: string[] = [];

  // Metallic silver-gold beveled row colors
  const rowColors = ['#fff7d6', '#f3e2b3', '#e2c98a', '#c9a966', '#9a7b45', '#7c6238', '#5c4627'];

  for (const ch of letters) {
    const grid = GLYPHS[ch];
    const w = grid[0].length;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < w; c++) {
        if (grid[r][c] !== '1') continue;
        const x = cursorX + c;
        const y = startY + r;
        // 1px dark outline + drop shadow
        outlineRects.push(
          `<rect x="${x - 1}" y="${y - 1}" width="3" height="3" fill="#090c17"/>`,
          `<rect x="${x}" y="${y + 2}" width="1" height="1" fill="#05070e"/>`,
        );
        fillRects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${rowColors[r]}"/>`);
      }
    }
    cursorX += w + 1;
  }

  const totalW = cursorX + 2;
  const totalH = 18;
  const hatX = Math.floor(totalW / 2) - 4;

  // Pixel wizard hat sigil above center
  const wizardHat = [
    `<rect x="${hatX + 3}" y="1" width="2" height="1" fill="#334155"/>`,
    `<rect x="${hatX + 2}" y="2" width="4" height="1" fill="#475569"/>`,
    `<rect x="${hatX + 2}" y="3" width="4" height="1" fill="#334155"/>`,
    `<rect x="${hatX + 1}" y="4" width="6" height="1" fill="#f59e0b"/>`,
    `<rect x="${hatX + 3}" y="4" width="2" height="1" fill="#fef08a"/>`,
    `<rect x="${hatX}" y="5" width="8" height="1" fill="#1e293b"/>`,
    `<rect x="${hatX + 1}" y="5" width="6" height="1" fill="#475569"/>`,
  ].join('');

  // Left fire flame (above G) + small ember (above I) + right frost flame (above T)
  const fireLeft = drawFlameSprite(3, 3, '#ea580c', '#f59e0b', '#fef08a');
  const emberMid = drawFlameSprite(18, 4, '#ea580c', '#fb923c', '#fef08a');
  const frostRight = drawFlameSprite(totalW - 9, 3, '#0284c7', '#38bdf8', '#e0f2fe');

  return `<svg class="title-logo-svg" viewBox="0 0 ${totalW} ${totalH}" shape-rendering="crispEdges" role="img" aria-label="GRIMCAST">
    ${outlineRects.join('')}
    ${fillRects.join('')}
    ${wizardHat}
    ${fireLeft}
    ${emberMid}
    ${frostRight}
  </svg>`;
}

/**
 * Crisp 16x16 pixel-art menu icons matching Concept B.
 */
export const PIXEL_ICONS = {
  // Crossed arcane wand + pixel flame (Enter Dungeon)
  staff: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="12" width="2" height="2" fill="#7c4a24"/>
    <rect x="4" y="10" width="2" height="2" fill="#9a5b2c"/>
    <rect x="6" y="8" width="2" height="2" fill="#b46c35"/>
    <rect x="8" y="6" width="2" height="2" fill="#d97706"/>
    <rect x="10" y="4" width="2" height="2" fill="#f59e0b"/>
    <rect x="11" y="2" width="3" height="3" fill="#fef08a"/>
    <rect x="12" y="3" width="1" height="1" fill="#ffffff"/>
    <rect x="3" y="3" width="1" height="3" fill="#38bdf8"/>
    <rect x="2" y="4" width="3" height="1" fill="#e0f2fe"/>
    <rect x="11" y="10" width="2" height="3" fill="#ea580c"/>
    <rect x="10" y="11" width="4" height="2" fill="#f97316"/>
    <rect x="11" y="11" width="2" height="1" fill="#fef08a"/>
  </svg>`,

  // Glowing cyan-gold hourglass (Continue Run)
  hourglass: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="1" width="10" height="2" fill="#e6bf6a"/>
    <rect x="3" y="13" width="10" height="2" fill="#e6bf6a"/>
    <rect x="4" y="3" width="8" height="3" fill="#1e3a5f"/>
    <rect x="5" y="4" width="6" height="2" fill="#38bdf8"/>
    <rect x="6" y="6" width="4" height="2" fill="#7dd3fc"/>
    <rect x="7" y="7" width="2" height="2" fill="#e0f2fe"/>
    <rect x="6" y="8" width="4" height="2" fill="#1e3a5f"/>
    <rect x="4" y="10" width="8" height="3" fill="#1e3a5f"/>
    <rect x="5" y="11" width="6" height="2" fill="#38bdf8"/>
    <rect x="7" y="10" width="2" height="2" fill="#bae6fd"/>
  </svg>`,

  // Open pixel grimoire spellbook (Controls Guide)
  grimoire: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="1" y="3" width="14" height="11" fill="#5c3317"/>
    <rect x="2" y="4" width="5" height="9" fill="#f5e6c8"/>
    <rect x="9" y="4" width="5" height="9" fill="#ead4ab"/>
    <rect x="7" y="4" width="2" height="9" fill="#8b5a2b"/>
    <rect x="3" y="6" width="3" height="1" fill="#7c5230"/>
    <rect x="3" y="8" width="3" height="1" fill="#7c5230"/>
    <rect x="3" y="10" width="2" height="1" fill="#7c5230"/>
    <rect x="10" y="6" width="3" height="1" fill="#7c5230"/>
    <rect x="10" y="8" width="3" height="1" fill="#38bdf8"/>
    <rect x="10" y="10" width="2" height="1" fill="#7c5230"/>
  </svg>`,

  // Pixel speaker + sound waves + cog (Audio / Settings)
  audio: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="6" width="3" height="4" fill="#cbd5e1"/>
    <rect x="5" y="4" width="2" height="8" fill="#94a3b8"/>
    <rect x="7" y="3" width="1" height="10" fill="#e2e8f0"/>
    <rect x="10" y="5" width="1" height="6" fill="#4ade80"/>
    <rect x="12" y="3" width="1" height="10" fill="#22c55e"/>
    <rect x="10" y="11" width="4" height="4" fill="#64748b"/>
    <rect x="11" y="10" width="2" height="6" fill="#94a3b8"/>
    <rect x="9" y="12" width="6" height="2" fill="#94a3b8"/>
    <rect x="11" y="12" width="2" height="2" fill="#0f172a"/>
  </svg>`,

  // HUD Top Buttons (Equipment Satchel, Pause Bars, Gear, Gold Coin)
  bag: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="5" y="2" width="6" height="2" fill="#d97706"/>
    <rect x="3" y="4" width="10" height="10" fill="#78350f"/>
    <rect x="4" y="5" width="8" height="8" fill="#92400e"/>
    <rect x="3" y="7" width="10" height="2" fill="#5c280a"/>
    <rect x="7" y="6" width="2" height="4" fill="#fbbf24"/>
    <rect x="4" y="4" width="8" height="1" fill="#b45309"/>
  </svg>`,

  pause: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="3" width="4" height="10" fill="#0f172a"/>
    <rect x="4" y="4" width="2" height="8" fill="#e2e8f0"/>
    <rect x="9" y="3" width="4" height="10" fill="#0f172a"/>
    <rect x="10" y="4" width="2" height="8" fill="#e2e8f0"/>
  </svg>`,

  gear: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="7" y="1" width="2" height="14" fill="#94a3b8"/>
    <rect x="1" y="7" width="14" height="2" fill="#94a3b8"/>
    <rect x="3" y="3" width="10" height="10" fill="#64748b"/>
    <rect x="4" y="4" width="8" height="8" fill="#cbd5e1"/>
    <rect x="6" y="6" width="4" height="4" fill="#1e293b"/>
  </svg>`,

  coin: `<svg class="px-icon px-icon-sm" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="2" width="8" height="12" fill="#b45309"/>
    <rect x="2" y="4" width="12" height="8" fill="#b45309"/>
    <rect x="4" y="3" width="8" height="10" fill="#f59e0b"/>
    <rect x="3" y="4" width="10" height="8" fill="#fbbf24"/>
    <rect x="6" y="5" width="4" height="6" fill="#fef08a"/>
    <rect x="7" y="6" width="2" height="4" fill="#d97706"/>
  </svg>`,

  // Spell Card 16x16 Pixel Icons
  fire: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="7" y="1" width="2" height="3" fill="#ea580c"/>
    <rect x="5" y="4" width="6" height="4" fill="#ea580c"/>
    <rect x="3" y="7" width="10" height="6" fill="#dc2626"/>
    <rect x="4" y="6" width="8" height="7" fill="#f97316"/>
    <rect x="5" y="13" width="6" height="2" fill="#ea580c"/>
    <rect x="6" y="8" width="4" height="5" fill="#fbbf24"/>
    <rect x="7" y="10" width="2" height="3" fill="#fef9c3"/>
  </svg>`,

  frost: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="7" y="1" width="2" height="14" fill="#38bdf8"/>
    <rect x="1" y="7" width="14" height="2" fill="#38bdf8"/>
    <rect x="3" y="3" width="2" height="2" fill="#7dd3fc"/>
    <rect x="11" y="3" width="2" height="2" fill="#7dd3fc"/>
    <rect x="3" y="11" width="2" height="2" fill="#7dd3fc"/>
    <rect x="11" y="11" width="2" height="2" fill="#7dd3fc"/>
    <rect x="5" y="5" width="6" height="6" fill="#bae6fd"/>
    <rect x="7" y="7" width="2" height="2" fill="#ffffff"/>
  </svg>`,

  oil: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="6" y="2" width="4" height="2" fill="#d4a24c"/>
    <rect x="7" y="4" width="2" height="2" fill="#92400e"/>
    <rect x="4" y="6" width="8" height="8" fill="#1c1917"/>
    <rect x="5" y="7" width="6" height="6" fill="#292524"/>
    <rect x="4" y="6" width="8" height="1" fill="#d4a24c"/>
    <rect x="4" y="13" width="8" height="1" fill="#d4a24c"/>
    <rect x="5" y="10" width="6" height="3" fill="#b45309"/>
    <rect x="6" y="8" width="2" height="2" fill="#fde047"/>
  </svg>`,

  wind: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="3" width="12" height="2" fill="#5eead4"/>
    <rect x="12" y="2" width="2" height="2" fill="#ccfbf1"/>
    <rect x="4" y="6" width="9" height="2" fill="#2dd4bf"/>
    <rect x="5" y="9" width="7" height="2" fill="#14b8a6"/>
    <rect x="6" y="12" width="4" height="2" fill="#5eead4"/>
    <rect x="7" y="14" width="2" height="1" fill="#ccfbf1"/>
  </svg>`,

  shield: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="2" width="10" height="8" fill="#1d4ed8"/>
    <rect x="4" y="10" width="8" height="3" fill="#1d4ed8"/>
    <rect x="6" y="13" width="4" height="2" fill="#1d4ed8"/>
    <rect x="4" y="3" width="8" height="7" fill="#3b82f6"/>
    <rect x="5" y="10" width="6" height="2" fill="#3b82f6"/>
    <rect x="7" y="4" width="2" height="8" fill="#e0f2fe"/>
    <rect x="5" y="6" width="6" height="2" fill="#e0f2fe"/>
  </svg>`,

  arcane: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="7" y="1" width="2" height="14" fill="#c084fc"/>
    <rect x="1" y="7" width="14" height="2" fill="#c084fc"/>
    <rect x="5" y="5" width="6" height="6" fill="#a855f7"/>
    <rect x="6" y="6" width="4" height="4" fill="#fde047"/>
    <rect x="7" y="7" width="2" height="2" fill="#ffffff"/>
  </svg>`,

  meteor: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="2" width="3" height="2" fill="#fb923c"/>
    <rect x="4" y="4" width="4" height="2" fill="#f97316"/>
    <rect x="6" y="5" width="5" height="3" fill="#ea580c"/>
    <rect x="7" y="7" width="7" height="7" fill="#dc2626"/>
    <rect x="8" y="8" width="5" height="5" fill="#f59e0b"/>
    <rect x="9" y="9" width="3" height="3" fill="#fef08a"/>
    <rect x="10" y="10" width="1" height="1" fill="#ffffff"/>
  </svg>`,

  heal: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="6" y="2" width="4" height="12" fill="#059669"/>
    <rect x="2" y="6" width="12" height="4" fill="#059669"/>
    <rect x="7" y="3" width="2" height="10" fill="#34d399"/>
    <rect x="3" y="7" width="10" height="2" fill="#34d399"/>
    <rect x="7" y="6" width="2" height="4" fill="#fef08a"/>
    <rect x="6" y="7" width="4" height="2" fill="#fef08a"/>
    <rect x="3" y="3" width="1" height="1" fill="#fef08a"/>
    <rect x="12" y="3" width="1" height="1" fill="#a7f3d0"/>
    <rect x="12" y="12" width="1" height="1" fill="#fef08a"/>
  </svg>`,

  lightning: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="8" y="1" width="4" height="2" fill="#38bdf8"/>
    <rect x="6" y="3" width="5" height="2" fill="#38bdf8"/>
    <rect x="4" y="5" width="8" height="3" fill="#fde047"/>
    <rect x="5" y="6" width="6" height="1" fill="#ffffff"/>
    <rect x="7" y="8" width="5" height="2" fill="#facc15"/>
    <rect x="5" y="10" width="5" height="2" fill="#38bdf8"/>
    <rect x="4" y="12" width="4" height="2" fill="#38bdf8"/>
    <rect x="3" y="14" width="3" height="1" fill="#e0f2fe"/>
  </svg>`,

  siphon: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="5" y="2" width="6" height="2" fill="#be123c"/>
    <rect x="3" y="4" width="10" height="6" fill="#9f1239"/>
    <rect x="5" y="10" width="6" height="4" fill="#059669"/>
    <rect x="5" y="5" width="6" height="4" fill="#f43f5e"/>
    <rect x="6" y="6" width="4" height="3" fill="#34d399"/>
    <rect x="7" y="7" width="2" height="1" fill="#fef08a"/>
  </svg>`,

  bash: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="3" y="2" width="10" height="6" fill="#94a3b8"/>
    <rect x="4" y="3" width="8" height="4" fill="#e2e8f0"/>
    <rect x="6" y="8" width="4" height="6" fill="#92400e"/>
    <rect x="7" y="8" width="2" height="6" fill="#d97706"/>
    <rect x="1" y="4" width="2" height="2" fill="#fde047"/>
    <rect x="13" y="4" width="2" height="2" fill="#fde047"/>
    <rect x="7" y="1" width="2" height="1" fill="#fef08a"/>
  </svg>`,

  crescendo: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="6" width="2" height="4" fill="#38bdf8"/>
    <rect x="5" y="4" width="2" height="8" fill="#7dd3fc"/>
    <rect x="8" y="2" width="2" height="12" fill="#fde047"/>
    <rect x="11" y="4" width="2" height="8" fill="#38bdf8"/>
    <rect x="13" y="6" width="2" height="4" fill="#818cf8"/>
    <rect x="8" y="6" width="2" height="4" fill="#ffffff"/>
  </svg>`,

  poison: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="3" width="8" height="7" fill="#166534"/>
    <rect x="2" y="5" width="12" height="6" fill="#22c55e"/>
    <rect x="4" y="6" width="3" height="3" fill="#86efac"/>
    <rect x="9" y="5" width="3" height="3" fill="#4ade80"/>
    <rect x="5" y="11" width="6" height="3" fill="#15803d"/>
    <rect x="6" y="2" width="2" height="2" fill="#a855f7"/>
    <rect x="11" y="2" width="2" height="2" fill="#4ade80"/>
  </svg>`,

  curse: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="2" width="8" height="8" fill="#581c87"/>
    <rect x="3" y="4" width="10" height="5" fill="#7e22ce"/>
    <rect x="5" y="5" width="2" height="2" fill="#4ade80"/>
    <rect x="9" y="5" width="2" height="2" fill="#4ade80"/>
    <rect x="5" y="10" width="6" height="3" fill="#a855f7"/>
    <rect x="6" y="11" width="1" height="2" fill="#0f172a"/>
    <rect x="9" y="11" width="1" height="2" fill="#0f172a"/>
  </svg>`,

  manaSurge: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="7" y="1" width="2" height="14" fill="#38bdf8"/>
    <rect x="5" y="3" width="6" height="10" fill="#0284c7"/>
    <rect x="3" y="6" width="10" height="4" fill="#38bdf8"/>
    <rect x="6" y="4" width="4" height="8" fill="#bae6fd"/>
    <rect x="7" y="6" width="2" height="4" fill="#ffffff"/>
    <rect x="2" y="3" width="2" height="2" fill="#fde047"/>
    <rect x="12" y="11" width="2" height="2" fill="#fde047"/>
  </svg>`,

  cycle: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="4" y="2" width="8" height="2" fill="#2dd4bf"/>
    <rect x="10" y="1" width="3" height="4" fill="#5eead4"/>
    <rect x="2" y="4" width="2" height="6" fill="#0d9488"/>
    <rect x="12" y="6" width="2" height="6" fill="#0d9488"/>
    <rect x="4" y="12" width="8" height="2" fill="#2dd4bf"/>
    <rect x="3" y="11" width="3" height="4" fill="#5eead4"/>
    <rect x="6" y="6" width="4" height="4" fill="#fde047"/>
  </svg>`,

  apocalypse: `<svg class="px-icon px-card-icon" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="6" y="1" width="4" height="14" fill="#f43f5e"/>
    <rect x="7" y="1" width="2" height="14" fill="#fef08a"/>
    <rect x="1" y="6" width="14" height="4" fill="#f59e0b"/>
    <rect x="2" y="7" width="12" height="2" fill="#fde047"/>
    <rect x="4" y="4" width="8" height="8" fill="#fbbf24"/>
    <rect x="6" y="6" width="4" height="4" fill="#ffffff"/>
    <rect x="2" y="2" width="2" height="2" fill="#f43f5e"/>
    <rect x="12" y="2" width="2" height="2" fill="#f43f5e"/>
    <rect x="2" y="12" width="2" height="2" fill="#f43f5e"/>
    <rect x="12" y="12" width="2" height="2" fill="#f43f5e"/>
  </svg>`,

  npcLia: `<svg class="px-icon px-npc-portrait" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="0" y="0" width="16" height="16" fill="#172038"/>
    <rect x="4" y="1" width="8" height="3" fill="#fbbf24"/>
    <rect x="3" y="3" width="10" height="6" fill="#f59e0b"/>
    <rect x="5" y="4" width="6" height="6" fill="#fde68a"/>
    <rect x="6" y="6" width="1" height="2" fill="#1e3a8a"/>
    <rect x="9" y="6" width="1" height="2" fill="#1e3a8a"/>
    <rect x="7" y="8" width="2" height="1" fill="#f43f5e"/>
    <rect x="3" y="10" width="10" height="6" fill="#1d4ed8"/>
    <rect x="5" y="10" width="6" height="6" fill="#2563eb"/>
    <rect x="7" y="11" width="2" height="3" fill="#fbbf24"/>
    <rect x="4" y="2" width="8" height="1" fill="#38bdf8"/>
  </svg>`,

  npcMerchant: `<svg class="px-icon px-npc-portrait" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="0" y="0" width="16" height="16" fill="#1f1712"/>
    <rect x="3" y="1" width="10" height="4" fill="#78350f"/>
    <rect x="2" y="4" width="12" height="2" fill="#92400e"/>
    <rect x="5" y="5" width="6" height="5" fill="#fcd34d"/>
    <rect x="6" y="6" width="1" height="2" fill="#0f172a"/>
    <rect x="9" y="6" width="1" height="2" fill="#0f172a"/>
    <rect x="5" y="9" width="6" height="2" fill="#b45309"/>
    <rect x="3" y="11" width="10" height="5" fill="#065f46"/>
    <rect x="5" y="11" width="6" height="5" fill="#059669"/>
    <rect x="7" y="12" width="2" height="2" fill="#fbbf24"/>
  </svg>`,
  scroll: `<svg class="px-svg" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="3" y="2" width="10" height="2" fill="#92400e"/>
    <rect x="2" y="3" width="12" height="2" fill="#d97706"/>
    <rect x="4" y="4" width="8" height="8" fill="#fef3c7"/>
    <rect x="3" y="4" width="1" height="8" fill="#d97706"/>
    <rect x="12" y="4" width="1" height="8" fill="#b45309"/>
    <rect x="5" y="6" width="6" height="1" fill="#78350f"/>
    <rect x="5" y="8" width="5" height="1" fill="#78350f"/>
    <rect x="5" y="10" width="4" height="1" fill="#b91c1c"/>
    <rect x="2" y="12" width="12" height="2" fill="#d97706"/>
    <rect x="3" y="13" width="10" height="1" fill="#92400e"/>
  </svg>`,
} as const;

/**
 * First-person pixel-art wizard staff held at the bottom-right of the battlefield.
 * The orb element (.fp-staff-orb) dynamically shifts color based on the active card theme.
 */
export function renderFirstPersonStaffSvg(): string {
  return `<svg class="fp-staff-svg" viewBox="0 0 28 40" shape-rendering="crispEdges" aria-hidden="true">
    <!-- Dark outline -->
    <rect x="11" y="2" width="8" height="10" fill="#090c17"/>
    <rect x="9" y="4" width="12" height="6" fill="#090c17"/>
    <!-- Golden prongs clasping the crystal orb -->
    <rect x="9" y="6" width="2" height="6" fill="#d97706"/>
    <rect x="19" y="6" width="2" height="6" fill="#d97706"/>
    <rect x="10" y="11" width="10" height="3" fill="#b45309"/>
    <rect x="11" y="11" width="8" height="2" fill="#fbbf24"/>
    <!-- Elemental crystal orb (tinted via CSS currentColor) -->
    <g class="fp-staff-orb">
      <rect x="12" y="3" width="6" height="8" fill="currentColor"/>
      <rect x="11" y="4" width="8" height="6" fill="currentColor"/>
      <rect x="13" y="4" width="3" height="3" fill="#ffffff" fill-opacity="0.72"/>
    </g>
    <!-- Wooden staff shaft angled slightly toward bottom-right -->
    <rect x="13" y="14" width="5" height="26" fill="#090c17"/>
    <rect x="14" y="14" width="3" height="26" fill="#78350f"/>
    <rect x="15" y="14" width="1" height="26" fill="#a16207"/>
    <!-- Arcane grip wrap -->
    <rect x="14" y="20" width="3" height="2" fill="#c89b44"/>
    <rect x="14" y="26" width="3" height="2" fill="#4c1d95"/>
    <rect x="14" y="30" width="3" height="2" fill="#4c1d95"/>
  </svg>`;
}

/**
 * Pixel-art Crimson Blood Moon & Demon Lord Castle silhouette backdrop
 * rendered behind the Title Screen logo (blended over the live 3D dungeon portal).
 */
export function renderTitleBackdropSvg(): string {
  return `<svg class="title-backdrop-svg" viewBox="0 0 160 90" shape-rendering="crispEdges" aria-hidden="true">
    <!-- Subtle twilight horizon glow -->
    <rect x="26" y="4" width="108" height="58" fill="#1e0b1e" fill-opacity="0.34"/>
    <!-- Crimson Blood Moon -->
    <rect x="69" y="8" width="22" height="22" fill="#7f1d1d" fill-opacity="0.72"/>
    <rect x="71" y="6" width="18" height="26" fill="#991b1b" fill-opacity="0.78"/>
    <rect x="72" y="9" width="16" height="20" fill="#dc2626" fill-opacity="0.82"/>
    <rect x="74" y="11" width="12" height="14" fill="#ef4444" fill-opacity="0.86"/>
    <rect x="76" y="13" width="6" height="6" fill="#fca5a5" fill-opacity="0.55"/>
    <!-- Distant twinkling pixel stars -->
    <rect x="38" y="12" width="1" height="1" fill="#fde68a"/>
    <rect x="52" y="18" width="1" height="1" fill="#bae6fd"/>
    <rect x="108" y="14" width="1" height="1" fill="#fde68a"/>
    <rect x="122" y="20" width="1" height="1" fill="#fca5a5"/>
    <rect x="44" y="26" width="1" height="1" fill="#e2e8f0"/>
    <rect x="116" y="10" width="1" height="1" fill="#e2e8f0"/>
    <!-- Jagged Demon Castle silhouette & spires -->
    <rect x="78" y="22" width="4" height="36" fill="#0b0816"/>
    <rect x="79" y="18" width="2" height="6" fill="#0b0816"/>
    <rect x="68" y="29" width="6" height="29" fill="#0b0816"/>
    <rect x="70" y="25" width="2" height="5" fill="#0b0816"/>
    <rect x="86" y="29" width="6" height="29" fill="#0b0816"/>
    <rect x="88" y="25" width="2" height="5" fill="#0b0816"/>
    <rect x="58" y="38" width="8" height="20" fill="#0d0a1a"/>
    <rect x="94" y="38" width="8" height="20" fill="#0d0a1a"/>
    <rect x="50" y="45" width="60" height="15" fill="#090714"/>
    <!-- Castle glowing crimson windows -->
    <rect x="79" y="31" width="2" height="3" fill="#f59e0b"/>
    <rect x="70" y="36" width="2" height="3" fill="#ef4444"/>
    <rect x="88" y="36" width="2" height="3" fill="#ef4444"/>
    <rect x="78" y="44" width="4" height="6" fill="#f97316"/>
    <rect x="79" y="45" width="2" height="4" fill="#fef08a"/>
    <!-- Mountain ridge flanking castle -->
    <rect x="34" y="54" width="92" height="8" fill="#090714" fill-opacity="0.88"/>
    <rect x="42" y="50" width="16" height="6" fill="#0b0816" fill-opacity="0.85"/>
    <rect x="102" y="50" width="16" height="6" fill="#0b0816" fill-opacity="0.85"/>
  </svg>`;
}

