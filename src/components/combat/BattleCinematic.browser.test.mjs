import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';

test('Burst and paired cut-ins fit every hero, load their art and honor reduced motion', async t => {
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    logLevel: 'error',
  });
  t.after(() => server.close());
  await server.listen();
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/cinematic-check';
  const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(url, async route => route.fulfill({
    contentType: 'text/html',
    body: await server.transformIndexHtml('/cinematic-check', `<!doctype html><html><head></head>
      <body><main id="stage" style="position:relative;width:100%;height:100dvh"></main>
      <script type="module">
        import React from 'react';
        import { createRoot } from 'react-dom/client';
        import { flushSync } from 'react-dom';
        import { PLAYABLE_CHARACTERS } from '/src/data/characters.ts';
        import { SPECIAL_ULTIMATE_COMBOS } from '/src/utils/specialUltimates.ts';
        import { BurstCutIn, ResonanceCutIn } from '/src/components/combat/BattleCinematic.tsx';
        import '/src/index.css';
        import '/src/components/combat/BattleCinematic.css';
        const root = createRoot(document.querySelector('#stage'));
        const entries = [
          ...PLAYABLE_CHARACTERS.map(hero => [hero.skills.ultimate.name, BurstCutIn, {hero}]),
          ...SPECIAL_ULTIMATE_COMBOS.flatMap(combo => [
            ...combo.dialogue.map(({ line }, i) => [line, 'dialogue', i]),
            [combo.name, 'name', 1], [combo.impactText, 'impact', 1],
          ].map(([text, phase, dialogueIndex]) => [text, ResonanceCutIn, {scene:{combo, phase, dialogueIndex}}])),
        ];
        window.checkCinematics = async () => {
          const failures = [];
          for (const [text, component, props] of entries) {
            flushSync(() => root.render(React.createElement(component, { moving: true, ...props })));
            const screen = document.querySelector('.cut-in');
            if (!screen || !screen.textContent.includes(text)) { failures.push([text, 'missing']); continue; }
            await Promise.all([...screen.querySelectorAll('img')].map(image => image.decode()));
            await document.fonts.ready;
            if (screen.getAnimations({ subtree: true }).length) failures.push([text, 'motion']);
            for (const el of screen.querySelectorAll('h1,blockquote,p,.cut-in__label')) {
              const r = el.getBoundingClientRect();
              if (r.left < 0 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 ||
                  !r.width || el.scrollWidth > el.clientWidth + 2) failures.push([text, el.tagName, r.toJSON()]);
            }
          }
          return { count: entries.length, failures };
        };
      </script></body></html>`),
  }));
  await page.goto(url);
  await page.waitForFunction(() => typeof window.checkCinematics === 'function');
  // The field excludes header and action rails, even on a short landscape display.
  for (const [width, height] of [[480, 214], [568, 266], [844, 336], [1024, 430], [1366, 576], [1920, 836]]) {
    await page.setViewportSize({ width, height });
    const { count, failures } = await page.evaluate(() => window.checkCinematics());
    assert.ok(count >= 40);
    assert.deepEqual(failures, [], 'Cut-in at ' + width + ': ' + JSON.stringify(failures));
  }
  assert.deepEqual(errors, []);
});
