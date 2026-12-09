import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const OUT_DIR = resolve(process.argv[2] ?? 'tests/qa/output');
mkdirSync(OUT_DIR, { recursive: true });

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

async function main() {
  const port = 4179;
  const url = `http://127.0.0.1:${port}/`;

  const server = spawn(
    process.execPath,
    ['./node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: 'pipe' },
  );

  let browser;
  try {
    await waitForServer(url);

    browser = await chromium.launch({
      headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
    });

    const context = await browser.newContext({
      viewport: { width: 844, height: 390 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });
    const page = await context.newPage();

    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.renderer && window.renderer.info.render.calls > 0, null, {
      timeout: 15000,
    });
    await page.waitForTimeout(250);

    const renderInfo = await page.evaluate(() => ({
      drawCalls: window.renderer.info.render.calls,
      triangles: window.renderer.info.render.triangles,
      buffer: window.__GRIMCAST_DEBUG__.getBufferSize(),
    }));
    if (renderInfo.buffer.height !== 360) {
      throw new Error(`Expected 360p pixel buffer height, got ${renderInfo.buffer.height}`);
    }

    // 0) Stage E-M1: Main Title Screen -> Guide -> Settings -> Enter Dungeon (New Run)
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'title',
      null,
      { timeout: 5000 },
    );
    await page.screenshot({ path: resolve(OUT_DIR, '00-stage-e1-title.png') });

    await page.click('[data-testid="title-guide-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'guide',
      null,
      { timeout: 5000 },
    );
    await page.click('[data-testid="close-guide-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'title',
      null,
      { timeout: 5000 },
    );

    await page.click('[data-testid="title-start-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'prologue',
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(450);
    await page.screenshot({ path: resolve(OUT_DIR, '00a-prologue-cutscene.png') });
    await page.click('[data-testid="prologue-next-btn"]');
    await page.waitForTimeout(100);
    await page.click('[data-testid="prologue-skip-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'guild_hub',
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(250);
    await page.screenshot({ path: resolve(OUT_DIR, '00b-guild-home-hub.png') });

    // Dedicated Quest Board screen
    await page.click('[data-testid="guild-quest-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'quest_board',
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(OUT_DIR, '00c-quest-board.png') });
    await page.click('[data-testid="quest-board-back-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'guild_hub',
      null,
      { timeout: 5000 },
    );

    // Dedicated Guild Equipment screen with starter trade-off reserve gear
    await page.click('[data-testid="guild-equip-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'equipment',
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(OUT_DIR, '00e-guild-equipment.png') });
    await page.click('[data-testid="close-equip-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'guild_hub',
      null,
      { timeout: 5000 },
    );

    // Dedicated Starter Deck Prep screen
    await page.click('[data-testid="guild-deck-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'draft',
      null,
      { timeout: 5000 },
    );
    await page.click('[data-testid="draft-reroll-btn"]');
    await page.click('[data-testid="draft-slot-0"]');
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(OUT_DIR, '00d-starter-draft.png') });
    await page.click('[data-testid="draft-choice-0"]');
    await page.click('[data-testid="draft-confirm-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'none',
      null,
      { timeout: 5000 },
    );

    // 1) Non-adjacent Fusion via Number Keys (1 + 5) + 3D Oil Zone + Mage [◎] telegraph
    await page.evaluate(() => window.__GRIMCAST_DEBUG__.setupFusionDemo());
    await page.waitForTimeout(200);
    await page.keyboard.press('1');
    await page.keyboard.press('5');
    await page.waitForFunction(
      () => {
        const s = window.__GRIMCAST_DEBUG__.getSnapshot().selection;
        return s.kind === 'selected' && s.isFusion;
      },
      null,
      { timeout: 5000 },
    );

    // Move aim over the oil zone so 3D Inferno AoE ring previews over Oil
    const oilPos = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getGroundScreenPos(0.0, 0.52));
    await page.mouse.move(oilPos.x, oilPos.y);
    await page.waitForTimeout(180);
    await page.screenshot({ path: resolve(OUT_DIR, '01-stage-c-fusion-and-oil.png') });

    // Cast fused Inferno onto oil -> triggers BOTH fusion AND oil_ignition!
    await page.mouse.click(oilPos.x, oilPos.y);
    await page.waitForFunction(
      () => {
        const combos = window.__GRIMCAST_DEBUG__.getSnapshot().discoveredCombos;
        return combos.includes('fireball_fusion') && combos.includes('oil_ignition');
      },
      null,
      { timeout: 5000 },
    );

    // 1b) C.5 Drag-and-drop Shield card onto Front Barrier Zone (d = 0.18)
    await page.evaluate(() => {
      const snap = window.__GRIMCAST_DEBUG__.getSnapshot();
      // Ensure slot 2 has reflect_barrier and plenty of mana
      window.__GRIMCAST_DEBUG__.setupFusionDemo();
      const shieldSlotIdx = snap.handSlots.findIndex(
        (c) => c && (c.definitionId === 'reflect_barrier' || c.definitionId === 'shield_charge'),
      );
      if (shieldSlotIdx === -1) {
        // Fallback: no-op, next step selects slot 2
      }
    });
    const shieldSlotSelector = await page.evaluate(() => {
      const snap = window.__GRIMCAST_DEBUG__.getSnapshot();
      const idx = snap.handSlots.findIndex(
        (c) => c && (c.definitionId === 'reflect_barrier' || c.definitionId === 'shield_charge'),
      );
      return idx >= 0 ? `[data-testid="card-slot-${idx + 1}"]` : null;
    });
    if (shieldSlotSelector) {
      const cardBox = await page.locator(shieldSlotSelector).boundingBox();
      const frontZonePos = await page.evaluate(() =>
        window.__GRIMCAST_DEBUG__.getGroundScreenPos(0.0, 0.32),
      );
      if (cardBox) {
        const castsBefore = await page.evaluate(
          () => window.__GRIMCAST_DEBUG__.getSnapshot().castCount,
        );
        await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
        await page.mouse.down();
        await page.mouse.move(frontZonePos.x, frontZonePos.y, { steps: 10 });
        await page.waitForTimeout(180);
        await page.screenshot({ path: resolve(OUT_DIR, '01b-stage-c5-shield-front-zone.png') });
        await page.mouse.up();
        await page.waitForFunction(
          (prev) => window.__GRIMCAST_DEBUG__.getSnapshot().castCount > prev,
          castsBefore,
          { timeout: 5000 },
        );
      }
    }

    // 1c) C.5 Drag-and-drop non-target Fireball skillshot onto ground (x = 0.15, d = 0.50)
    const fireSlotBox = await page.locator('[data-testid="card-slot-1"]').boundingBox();
    const skillshotPos = await page.evaluate(() =>
      window.__GRIMCAST_DEBUG__.getGroundScreenPos(0.15, 0.5),
    );
    if (fireSlotBox) {
      const castsBefore = await page.evaluate(
        () => window.__GRIMCAST_DEBUG__.getSnapshot().castCount,
      );
      await page.mouse.move(
        fireSlotBox.x + fireSlotBox.width / 2,
        fireSlotBox.y + fireSlotBox.height / 2,
      );
      await page.mouse.down();
      await page.mouse.move(skillshotPos.x, skillshotPos.y, { steps: 10 });
      await page.waitForTimeout(120);
      await page.mouse.up();
      await page.waitForFunction(
        (prev) => window.__GRIMCAST_DEBUG__.getSnapshot().castCount > prev,
        castsBefore,
        { timeout: 5000 },
      );
    }

    // 2) Clear Room 1 -> Reward Modal (with Duplicate Owned option)
    await page.evaluate(() => window.__GRIMCAST_DEBUG__.forceClearCurrentRoom());
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'reward',
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(OUT_DIR, '02-stage-c-reward.png') });

    // Pick duplicate owned reward -> Branching Route Select screen
    await page.click('[data-testid="reward-rew-3"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'route',
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(OUT_DIR, '03-stage-c-route.png') });

    // 3) Enter Shop -> inspect D-M2 Cursed Gear & Artifact shelf -> buy equipment -> open Equipment Modal
    await page.click('[data-testid="route-shop_2b"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'shop',
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(OUT_DIR, '03a-stage-d2-shop.png') });
    await page.click('[data-testid="shop-buy-shop-eq-2"]');
    await page.waitForTimeout(120);
    await page.click('[data-testid="shop-equip-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'equipment',
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(OUT_DIR, '03b-stage-d1-equipment.png') });
    await page.click('[data-testid="close-equip-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'shop',
      null,
      { timeout: 5000 },
    );
    await page.click('[data-testid="leave-shop-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'route',
      null,
      { timeout: 5000 },
    );

    // 3a) Stage E-M1 / D-M4 Reload -> Title Screen shows Continue Saved Run!
    const preReloadGold = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot().gold);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(
      () => {
        const s = window.__GRIMCAST_DEBUG__.getSnapshot();
        return s.overlay === 'title' && s.savedRunPreview !== null;
      },
      null,
      { timeout: 10000 },
    );
    await page.waitForTimeout(180);
    await page.screenshot({ path: resolve(OUT_DIR, '03d-stage-e1-title-continue.png') });
    await page.click('[data-testid="title-continue-btn"]');
    await page.waitForFunction(
      (expectedGold) => {
        const s = window.__GRIMCAST_DEBUG__.getSnapshot();
        return s.overlay === 'route' && s.gold === expectedGold;
      },
      preReloadGold,
      { timeout: 5000 },
    );

    // 3b) Enter Elite Room (elite_3a) -> verify Shieldbearer renders in 3D dungeon
    await page.click('[data-testid="route-elite_3a"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().isEliteRoom === true,
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(250);
    await page.screenshot({ path: resolve(OUT_DIR, '03c-stage-d3-elite-shieldbearer.png') });

    await page.evaluate(() => window.__GRIMCAST_DEBUG__.jumpToBoss());
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().isBossRoom === true,
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(250);
    await page.screenshot({ path: resolve(OUT_DIR, '04-stage-c-boss.png') });

    if (errors.length > 0) {
      throw new Error(`Browser errors encountered:\n${errors.join('\n')}`);
    }

    const finalSnap = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot());
    console.log(
      JSON.stringify(
        {
          status: 'PASS',
          viewport: '844x390 (iPhone landscape @2x)',
          renderInfo,
          discoveredCombos: finalSnap.discoveredCombos,
          deckSizeAfterReward: finalSnap.deckDefinitionIds.length,
          bossRoomActive: finalSnap.isBossRoom,
          screenshotsDir: OUT_DIR,
          errors,
        },
        null,
        2,
      ),
    );
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
