// Run from the repository root with Node and Playwright. See README.md.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function playtest(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, deviceScaleFactor: 1,
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Serve only the local build. Keep storage, assets and analytics isolated.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = url.pathname === '/' ? '/index.html' : url.pathname;
    if (url.origin !== 'http://localhost' ||
        !(file === '/index.html' || file.startsWith('/assets/'))) return route.abort();
    return route.fulfill({ path: path.join(__dirname, '..', file) });
  });
  const cd = await page.context().newCDPSession(page);
  const send = (type, x, y) => cd.send('Input.dispatchTouchEvent', {
    type, touchPoints: x == null ? [] : [{ x, y }],
  });
  const frame = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  async function drag(x, y, dx, dy) {
    await send('touchStart', x, y);
    await send('touchMove', x + dx / 2, y + dy / 2);
    await send('touchMove', x + dx, y + dy);
    await send('touchEnd');
  }
  async function center(action) {
    return page.evaluate(action => {
      const a = ui.hitAreas.find(item => item.action === action);
      if (!a) throw new Error(`Missing action ${action} on ${game.screen}`);
      const rect = canvas.getBoundingClientRect();
      return [
        rect.left + viewport.offsetX + (a.x + a.w / 2) * viewport.worldScale,
        rect.top + viewport.offsetY + (a.y + a.h / 2) * viewport.worldScale,
      ];
    }, action);
  }
  async function tap(action) {
    await page.touchscreen.tap(...await center(action));
    await frame();
  }
  const ready = () => page.waitForFunction(() =>
    !document.getElementById('bouncer-boot-splash') && canvas.dataset.stageImageAssets === '33/33');
  await page.goto('http://localhost/');
  await ready();
  assert.deepEqual(await page.evaluate(() => Object.keys(BOUNCE_SELF_TESTS)
    .filter(key => !BOUNCE_SELF_TESTS[key])), []);

  // Actually miss the angle requirement, recover, then score on the first live line.
  for (const tilt of [0, 0, -30, 0]) {
    await page.waitForFunction(() => tutorial.active && !tutorial.repositionAt && !game.activeLine);
    await drag(135, 520 - tilt / 2, 120, tilt);
    await page.waitForFunction(() => tutorial.repositionAt || !tutorial.active);
    assert.equal(await page.evaluate(() => effects.texts.some(t => t.text.includes('PERFECT'))), false);
  }
  assert.deepEqual(await page.evaluate(() => [game.firstLiveLine, game.score, effects.banner?.text]),
    [true, 0, 'SCORE STARTS NOW']);
  await page.waitForFunction(() => ball.vy >= 0);
  await drag(135, 550, 120, 0);
  await page.waitForFunction(() => game.score > 0);
  assert.equal(await page.evaluate(() => game.firstLiveLine), false);
  await page.waitForFunction(() => game.screen === 'infiniteResult');
  const retry = await center('retry');
  await tap('home');

  await page.evaluate(() => { progress.shards = 30; saveProgress(); });
  await tap('shop');
  const [x, y] = await center('shopItem:ball:basketball');
  for (let i = 0; i < 20; i++) {
    await drag(x, y - 70, 0, -160);
    await drag(x, y, 0, -70);
  }
  await page.touchscreen.tap(x, y - 70);
  await send('touchStart', x, y);
  await send('touchCancel');
  await send('touchStart', x, y);
  assert.equal(await page.evaluate(() => progress.shards), 30);
  await send('touchEnd');
  await frame();
  await page.reload();
  await ready();
  assert.deepEqual(await page.evaluate(() => [progress.shards, appearance.ball]), [20, 'basketball']);
  await tap('skin');
  await tap('skinTab:lines');
  await tap('skinItem:line:tokyoNight');
  assert.deepEqual(await page.evaluate(() => [game.screen, game.catalogPage, game.focusItem]),
    ['shop', 1, 'tokyoNight']);
  await drag(60, 320, 230, 0);
  await frame();
  assert.equal(await page.evaluate(() => game.catalogPage), 0);
  await drag(315, 320, -230, 0);
  await frame();
  assert.equal(await page.evaluate(() => game.catalogPage), 1);
  await tap('shopBack');
  await tap('skinBack');
  await tap('achievements');
  await drag(310, 300, -210, 0);
  await frame();
  assert.equal(await page.evaluate(() => game.achievementPage), 1);
  await tap('achievementsBack');

  await page.evaluate(() => {
    for (const id of WORLD_STAGE_IDS) progress.stars[id] = 3;
    for (const id of CITY_ORDER) progress.unlocked[id] = STAGES[id].length;
  });
  assert.deepEqual(await page.evaluate(() => [earnedWorldStars(), WORLD_STAR_LIMIT]), [99, 99]);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.waitForFunction(() => viewport.cssWidth === 375);
  await frame();
  await tap('skin');
  await tap('skinTab:maps');
  await drag(180, 580, 0, -265);
  await frame();
  assert.equal(await page.evaluate(() => menuScroll > 0 && menuScroll === menuScrollLimit()), true);
  await tap('map:tokyo');
  assert.equal(await page.evaluate(() => selectedInfiniteMap()), 'tokyo');
  await tap('skinBack');
  await tap('worldTour');
  await drag(180, 580, 0, -115);
  await frame();
  await tap('city:singapore');
  await tap('stage:singapore:0');
  assert.equal(await page.evaluate(() => game.currentStage.id), 'SINGAPORE_01');
  assert.equal(await page.evaluate(() => viewport.offsetY + viewport.playableHeight <= viewport.cssHeight + .01), true);
  await page.waitForFunction(() => game.screen === 'stageFailed');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => viewport.cssWidth === 390);
  await frame();
  assert.deepEqual(await center('retry'), retry);
  await tap('retry');
  assert.equal(await page.evaluate(() => game.phase), 'playing');

  // Deterministic rendering and collision checks, without modifying saved stage data.
  const counts = await page.evaluate(() => {
    let frames = 0, portals = 0;
    for (const city of CITY_ORDER) {
      STAGES[city].forEach((stage, index) => {
        startStage(city, index);
        const cityArt = stageBackgroundImages.get(stage.background);
        for (const t of [0, .3, .5, .6, .7, .8, .95, 1]) {
          camera.y = -Math.max(0, CAMERA_RULES.deadZoneTop - stage.finishY) * t;
          game.bestRise = (stage.height - 12) * t;
          const drawImage = ctx.drawImage;
          let opacity = 0;
          ctx.drawImage = function (image, ...args) {
            if (image === cityArt.image) opacity = this.globalAlpha;
            return drawImage.call(this, image, ...args);
          };
          try { render(); } finally { ctx.drawImage = drawImage; }
          const d = canvas.dataset;
          const visible = Math.min(viewport.cssHeight, +d.stageBackgroundY + +d.stageBackgroundHeight)
            - Math.max(0, +d.stageBackgroundY);
          if (d.stageBackgroundState !== 'ready' || d.stageBackground !== stage.background)
            throw new Error(`Missing art on ${stage.id} at ${t}`);
          if (t <= .6 && (opacity !== 1 || !(visible > viewport.cssHeight * .3)))
            throw new Error(`City disappeared early on ${stage.id} at ${t}`);
          if (t === .7 && Math.abs(opacity - .5) > .01)
            throw new Error(`Sky transition missing on ${stage.id}`);
          if (t >= .8 && (opacity !== 0 || d.stageBackgroundMode !== 'sky'))
            throw new Error(`City at finish on ${stage.id} at ${t}`);
          frames++;
        }
        for (const id of [...worldState.wormholePairs.keys()]) {
          for (const side of [-1, 1]) {
            startStage(city, index);
            const { entry } = wormholePairEnds(id);
            camera.y = entry.y - 312;
            ball.previousX = entry.x + side * 65;
            ball.previousY = ball.y = entry.y;
            ball.x = entry.x;
            if (!checkWormholeCollisions() || ball.y - camera.y !== CAMERA_RULES.deadZoneTop)
              throw new Error(`Lost portal exit on ${stage.id}`);
            portals++;
          }
        }
      });
    }
    startInfinite();
    const bounce = () => scoreBounce(true, 195, 520);
    for (let i = 0; i < 5; i++) bounce();
    const score = game.score, shards = progress.shards;
    for (let i = 0; i < 20; i++) bounce();
    if (game.score !== score || progress.shards !== shards) throw new Error('Stationary rewards');
    camera.y = -50;
    bounce();
    if (game.score <= score) throw new Error('Rewards did not resume');
    return { frames, portals, errors: runtimeErrorCount };
  });
  assert.equal(counts.frames, 264);
  assert.ok(counts.portals >= 20);
  assert.equal(counts.errors, 0);
  assert.deepEqual(errors, []);
  console.log('BOUNCER playtest passed', counts);
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true });
  try { await playtest(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
