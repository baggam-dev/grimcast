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

  const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    stdio: 'pipe',
  });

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
    await page.waitForTimeout(350);

    const renderInfo = await page.evaluate(() => ({
      drawCalls: window.renderer.info.render.calls,
      triangles: window.renderer.info.render.triangles,
      buffer: window.__GRIMCAST_DEBUG__.getBufferSize(),
    }));

    if (renderInfo.buffer.height !== 360) {
      throw new Error(`Expected 360p pixel buffer height, got ${renderInfo.buffer.height}`);
    }

    // 1) Default iPhone landscape screenshot
    await page.screenshot({ path: resolve(OUT_DIR, '01-stage-a-default.png') });

    // 2) Verify UI click-through blocking: click card, click cancel, click HUD bottom bar -> 0 casts
    await page.click('[data-testid="card-slot-1"]');
    await page.click('[data-testid="cancel-btn"]');
    const hudBox = await page.locator('[data-testid="hud-bottom"]').boundingBox();
    if (!hudBox) throw new Error('hud-bottom missing');
    await page.mouse.click(hudBox.x + 12, hudBox.y + hudBox.height - 12);

    const afterUiClicks = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot());
    if (afterUiClicks.castCount !== 0) {
      throw new Error(`UI click-through detected! castCount=${afterUiClicks.castCount}`);
    }

    // 3) Select ground_area card (기름) and preview 3D floor circle -> screenshot
    await page.click('[data-testid="card-slot-3"]');
    const groundPos = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getGroundScreenPos(0.0, 0.48));
    await page.mouse.move(groundPos.x, groundPos.y);
    await page.waitForTimeout(180);
    await page.screenshot({ path: resolve(OUT_DIR, '02-stage-a-ground-aoe.png') });

    // Confirm ground cast
    await page.mouse.click(groundPos.x, groundPos.y);
    await page.waitForTimeout(120);
    const afterGroundCast = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot());
    if (afterGroundCast.castCount !== 1 || afterGroundCast.selection.kind !== 'idle') {
      throw new Error(`Ground cast failed: ${JSON.stringify(afterGroundCast)}`);
    }

    // 4) Select single_enemy card (화염구) and tap near enemy 1
    await page.click('[data-testid="card-slot-1"]');
    const enemy1Pos = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getEnemyScreenPos(1));
    if (!enemy1Pos) throw new Error('Enemy 1 screen pos unavailable');
    await page.mouse.click(enemy1Pos.x, enemy1Pos.y);
    await page.waitForTimeout(120);
    const afterEnemyCast = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot());
    if (afterEnemyCast.castCount !== 2 || afterEnemyCast.selection.kind !== 'idle') {
      throw new Error(`Enemy cast failed: ${JSON.stringify(afterEnemyCast)}`);
    }

    // 5) Select self-cast card (실드 충전) -> screenshot self-cast confirm zone, then confirm
    await page.click('[data-testid="card-slot-5"]');
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(OUT_DIR, '03-stage-a-self-cast.png') });

    await page.click('[data-testid="self-cast-zone"]');
    await page.waitForTimeout(120);
    const afterSelfCast = await page.evaluate(() => window.__GRIMCAST_DEBUG__.getSnapshot());
    if (afterSelfCast.castCount !== 3 || afterSelfCast.selection.kind !== 'idle') {
      throw new Error(`Self cast failed: ${JSON.stringify(afterSelfCast)}`);
    }

    if (errors.length > 0) {
      throw new Error(`Browser errors encountered:\n${errors.join('\n')}`);
    }

    console.log(
      JSON.stringify(
        {
          status: 'PASS',
          viewport: '844x390 (iPhone landscape @2x)',
          renderInfo,
          finalCastCount: afterSelfCast.castCount,
          finalShield: afterSelfCast.shield,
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
