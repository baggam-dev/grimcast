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
    await page.waitForTimeout(250);

    const renderInfo = await page.evaluate(() => ({
      drawCalls: window.renderer.info.render.calls,
      triangles: window.renderer.info.render.triangles,
      buffer: window.__GRIMCAST_DEBUG__.getBufferSize(),
    }));
    if (renderInfo.buffer.height !== 360) {
      throw new Error(`Expected 360p pixel buffer height, got ${renderInfo.buffer.height}`);
    }

    // 1) Non-adjacent Fusion (slot 1 + slot 5) + 3D Oil Zone + Mage [◎] telegraph
    await page.evaluate(() => window.__GRIMCAST_DEBUG__.setupFusionDemo());
    await page.waitForTimeout(200);
    await page.click('[data-testid="card-slot-1"]');
    await page.click('[data-testid="card-slot-5"]');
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

    // 3) Enter Shop -> buy card & leave -> jump to Boss Room
    await page.click('[data-testid="route-shop_2b"]');
    await page.waitForFunction(
      () => window.__GRIMCAST_DEBUG__.getSnapshot().overlay === 'shop',
      null,
      { timeout: 5000 },
    );
    await page.click('[data-testid="leave-shop-btn"]');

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
