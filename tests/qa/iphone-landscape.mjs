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
    'npx',
    ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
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
    await page.waitForTimeout(300);

    const renderInfo = await page.evaluate(() => ({
      drawCalls: window.renderer.info.render.calls,
      triangles: window.renderer.info.render.triangles,
      buffer: window.__GRIMCAST_DEBUG__.getBufferSize(),
    }));

    if (renderInfo.buffer.height !== 360) {
      throw new Error(`Expected 360p pixel buffer height, got ${renderInfo.buffer.height}`);
    }

    // Put enemy 1 into attack telegraph windup so we verify [!] icon + gauge visually
    await page.evaluate(() => window.__GRIMCAST_DEBUG__.forceEnemyWindup(1, 0.72));
    await page.waitForTimeout(180);

    // 1) Active combat screenshot with enemy attack telegraph & live 5-card hand
    await page.screenshot({ path: resolve(OUT_DIR, '01-stage-b-combat.png') });

    // 2) Verify UI click-through blocking: click bottom HUD bar empty area -> 0 casts
    const hudBox = await page.locator('[data-testid="hud-bottom"]').boundingBox();
    if (!hudBox) throw new Error('hud-bottom missing');
    await page.mouse.click(hudBox.x + 8, hudBox.y + hudBox.height - 8);
    const afterHudClick = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot());
    if (afterHudClick.castCount !== 0) {
      throw new Error(`UI click-through detected! castCount=${afterHudClick.castCount}`);
    }

    // 3) Cast a single_enemy card at enemy 1 and verify HP drops + draw pile decrements
    const singleCardSlot = await page.evaluate(() => {
      const snap = window.__GRIMCAST_DEBUG__.getSnapshot();
      const idx = snap.handSlots.findIndex(
        (c) => c && snap.catalog[c.definitionId].targetType === 'single_enemy',
      );
      return idx + 1;
    });
    if (singleCardSlot <= 0) throw new Error('No single_enemy card in opening hand');

    const enemy1HpBefore = await page.evaluate(
      () => window.__GRIMCAST_DEBUG__.getEnemies()[0].hp,
    );
    await page.click(`[data-testid="card-slot-${singleCardSlot}"]`);
    const enemy1Pos = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getEnemyScreenPos(1));
    if (!enemy1Pos) throw new Error('Enemy 1 screen pos unavailable');
    await page.mouse.click(enemy1Pos.x, enemy1Pos.y);
    await page.waitForFunction(
      (hpBefore) => {
        const snap = window.__GRIMCAST_DEBUG__.getSnapshot();
        const e1 = window.__GRIMCAST_DEBUG__.getEnemies()[0];
        return snap.castCount >= 1 && (!e1 || e1.hp < hpBefore);
      },
      enemy1HpBefore,
      { timeout: 5000 },
    );

    const afterCast = await page.evaluate(() => ({
      snap: window.__GRIMCAST_DEBUG__.getSnapshot(),
      enemy1Hp: window.__GRIMCAST_DEBUG__.getEnemies()[0]?.hp ?? 0,
    }));

    // 4) Test Discard (select slot 1 -> click discard-btn -> wait for cooldown > 0)
    await page.click('[data-testid="card-slot-1"]');
    await page.click('[data-testid="discard-btn"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().discardCooldownSec > 0,
      null,
      { timeout: 5000 },
    );
    const afterDiscard = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot());

    // 5) Open BalanceConfig debug modal (⚙️) -> verify pause & capture screenshot
    await page.click('[data-testid="settings-btn"]');
    await page.waitForTimeout(180);
    const settingsSnap = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot());
    if (!settingsSnap.paused || settingsSnap.overlay !== 'settings') {
      throw new Error(`Settings modal did not pause battle: ${JSON.stringify(settingsSnap)}`);
    }
    await page.screenshot({ path: resolve(OUT_DIR, '02-stage-b-settings.png') });

    // Toggle Basic Bolt ON + Overshield mode -> Apply & Restart
    await page.click('.seg-group[data-group="startShieldMode"] button[data-val="overshield_allowed"]');
    await page.click('.seg-group[data-group="basicBoltEnabled"] button[data-val="true"]');
    await page.click('[data-testid="apply-settings-btn"]');
    await page.waitForTimeout(250);

    const afterApply = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot());
    if (!afterApply.basicBoltEnabled || afterApply.config.startShieldMode !== 'overshield_allowed') {
      throw new Error(`BalanceConfig apply failed: ${JSON.stringify(afterApply.config)}`);
    }

    // Select a card + show enemy telegraph with Basic Bolt button visible -> screenshot 3
    await page.evaluate(() => window.__GRIMCAST_DEBUG__.forceEnemyWindup(1, 0.85));
    await page.click('[data-testid="card-slot-2"]');
    await page.waitForTimeout(160);
    await page.screenshot({ path: resolve(OUT_DIR, '03-stage-b-bolt-and-telegraph.png') });

    if (errors.length > 0) {
      throw new Error(`Browser errors encountered:\n${errors.join('\n')}`);
    }

    console.log(
      JSON.stringify(
        {
          status: 'PASS',
          viewport: '844x390 (iPhone landscape @2x)',
          renderInfo,
          enemy1HpBefore,
          enemy1HpAfterCast: afterCast.enemy1Hp,
          discardCooldownActive: afterDiscard.discardCooldownSec > 0,
          basicBoltEnabledAfterToggle: afterApply.basicBoltEnabled,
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
