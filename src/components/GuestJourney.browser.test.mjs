import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createInitialSaveState } from '../save/gameSave.ts';
import { LOCAL_GAME_SAVE_KEY } from '../cloud/cloudLocalStorage.ts';

// Measure the computed colors, including Tailwind's OKLCH palette. A misspelled
// color utility otherwise silently inherits pale text on a bright selected tab.
async function checkSelectedTab(tab) {
  const ratio = await tab.evaluate(el => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const luminance = color => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      if (a !== 255) throw new Error('Selected tab should have a solid fill: ' + el.textContent);
      const linear = channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      return 0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
    };
    const style = getComputedStyle(el);
    const fg = luminance(style.color);
    const bg = luminance(style.backgroundColor);
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
  });
  assert.ok(ratio >= 4.5, 'Selected tab contrast: ' + ratio.toFixed(2));
}

// A pointer-events:none backdrop can obscure an entire screen without failing any click test.
async function checkCyanAction(page, button) {
  const png = await button.screenshot({ animations: 'disabled' });
  const ratio = await page.evaluate(async base64 => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let bright = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 1] > 160 && data[i + 2] > 160 && data[i] < 150) bright++;
    }
    return bright / (image.width * image.height);
  }, png.toString('base64'));
  assert.ok(ratio > 0.45, 'The Ruins action must be painted above the menu backdrop, got ' + ratio);
}

test('guest journey: Rogue route, cancelled exit, summon results, focus and persistence', async t => {
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    logLevel: 'error',
  });
  t.after(() => server.close());
  await server.listen();
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL });
  t.after(() => browser.close());
  await t.test('shared interface feedback covers dialogs, toggles and disclosures without duplicating combat actions', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      const counts = await page.evaluate(async () => {
        const { installInterfaceFeedback } = await import('/src/utils/interfaceFeedback.ts');
        const doc = document.implementation.createHTMLDocument('Feedback test');
        doc.body.innerHTML = '<button data-feedback-cue="confirm"><span>Confirm</span></button><button disabled>Disabled</button><div inert><button>Hidden</button></div><button aria-disabled="true">Locked</button><div class="battle-actions"><button>Strike</button></div><details><summary>Details</summary></details><input type="checkbox"><button data-feedback-cue="cancel">Cancel</button><select><option>One</option></select>';
        let count = 0;
        const cues = [];
        const dispose = installInterfaceFeedback(doc, cue => { count++; cues.push(cue); });
        const results = [];
        for (const target of doc.querySelectorAll('button, summary, input')) {
          (target.querySelector('span') || target).dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));
          results.push(count);
        }
        doc.querySelector('select').dispatchEvent(new Event('change', { bubbles: true }));
        results.push(count);
        dispose();
        doc.querySelector('button').click();
        results.push(count);
        return { results, cues };
      });
      assert.deepEqual(counts, { results: [1, 1, 1, 1, 1, 2, 3, 4, 5, 5], cues: ['confirm', 'click', 'click', 'cancel', 'click'] });
    } finally {
      await page.close();
    }
  });
  await t.test('title confirmation keeps focus on safe actions and restores the menu', async () => {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
    try {
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      const exit = page.getByRole('button', { name: 'Exit', exact: true });
      await exit.click({ timeout: 25000 });
      assert.equal(await page.locator('.aether-main-menu video').count(), 0);
      await page.waitForFunction(() => document.querySelector('img.aether-main-menu__video')?.naturalWidth > 0);
      const dialog = page.getByRole('dialog', { name: 'LEAVE GAME?' });
      await dialog.waitFor();
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'CANCEL');
      for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Tab');
        assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true);
      }
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(await exit.evaluate(el => el === document.activeElement), true);
      await page.getByRole('button', { name: 'Credits', exact: true }).click();
      const credits = page.getByRole('dialog', { name: 'ELEMENTAL BATTLEGROUND' });
      await credits.locator('[data-game-build]').waitFor();
      await page.keyboard.press('Escape');
      await credits.waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      const settings = page.getByRole('dialog', { name: 'Settings' });
      await settings.waitFor();
      assert.equal(await settings.getByRole('button', { name: 'Preview motion' }).isDisabled(), true);
      const intensity = settings.getByRole('slider', { name: 'Motion Intensity', exact: true });
      await intensity.press('Home');
      await intensity.press('ArrowRight');
      assert.equal(await intensity.getAttribute('aria-valuetext'), '5%');
      assert.equal(await intensity.evaluate(el => el.style.getPropertyValue('--level')), '5%');
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Tab');
        assert.ok(await settings.evaluate(el => el.contains(document.activeElement)));
      }
      await page.keyboard.press('Escape');
      await settings.waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Account', exact: true }).click();
      const account = page.getByRole('dialog', { name: 'SIGN IN' });
      await account.waitFor();
      await page.keyboard.press('Shift+Tab');
      assert.ok(await account.evaluate(el => el.contains(document.activeElement)));
      await page.keyboard.press('Escape');
      await account.waitFor({ state: 'hidden' });
    } finally {
      await page.close();
    }
  });
  await t.test('embedded browser with missing dialog and microtask APIs keeps the original save accessible', async () => {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
    try {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(key => {
        localStorage.setItem(key, '{');
        delete window.queueMicrotask;
        delete HTMLDialogElement.prototype.showModal;
      }, LOCAL_GAME_SAVE_KEY);
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      const warning = page.getByRole('dialog', { name: /could not read your save/i });
      await warning.waitFor({ timeout: 25_000 });
      await warning.getByRole('button', { name: 'Continue unsaved' }).click();
      const title = page.getByRole('button', { name: /start game/i });
      await title.click();
      await page.getByRole('region', { name: 'Game home' }).waitFor();
      const login = page.getByRole('dialog', { name: '7-Day Login' });
      if (await login.isVisible()) await login.getByRole('button', { name: 'Exit Login Rewards' }).click();
      await page.getByRole('button', { name: /reopen save warning/i }).click();
      await warning.waitFor();
      assert.equal(await page.evaluate(key => localStorage.getItem(key), LOCAL_GAME_SAVE_KEY), '{');
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });
  await t.test('holding the joystick does not swallow a second finger on a hero or Pause', async () => {
    const viewport = { width: 568, height: 320 };
    const partyIds = ['marina', 'ignis'];
    const save = { ...createInitialSaveState(), partyIds, unlockedCharacterIds: partyIds,
      lastLoginDateStr: new Date().toDateString(), nextRewardUnlockTime: Date.now() + 86400000 };
    const context = await browser.newContext({
      viewport, screen: viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
      userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
      storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: LOCAL_GAME_SAVE_KEY, value: JSON.stringify(save) }] }] },
    });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      const button = name => page.getByRole('button', { name });
      await button(/play in full screen/i).tap();
      await button(/start game/i).tap();
      await page.getByRole('region', { name: 'Game home' }).getByRole('button', { name: 'Combat Arena', exact: true }).tap();
      await button(/start battle/i).tap();
      const joystick = page.getByRole('group', { name: 'Movement joystick' });
      const second = page.getByTestId('touch-party-strip').getByRole('button').nth(1);
      await second.waitFor();
      const input = await context.newCDPSession(page);
      const touch = (type, touchPoints) => input.send('Input.dispatchTouchEvent', { type, touchPoints });
      const point = async (locator, id) => {
        const box = await locator.boundingBox();
        return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const stick = await point(joystick, 1);
      const moving = { ...stick, x: stick.x + 25 };
      const chord = async target => {
        await touch('touchStart', [stick]);
        await touch('touchMove', [moving]);
        await touch('touchStart', [moving, await point(target, 2)]);
        await touch('touchEnd', []);
      };
      await chord(second);
      await second.and(page.locator('[aria-pressed="true"]')).waitFor({ timeout: 3000 });
      assert.equal(await joystick.getAttribute('data-active'), 'false');
      await chord(button(/^pause$/i));
      await button(/^resume/i).waitFor({ timeout: 3000 });
      assert.equal(await joystick.count(), 0);
      assert.match(await page.locator('.battle-paused-weather').innerText(), /Sunny\s+Pyro Damage \+10%/);
    } finally {
      await context.close();
    }
  });
  await t.test('canvas strikes accept left click but not right or middle click', async () => {
    const save = { ...createInitialSaveState(), partyIds: ['marina'], unlockedCharacterIds: ['marina'],
      lastLoginDateStr: new Date().toDateString(), nextRewardUnlockTime: Date.now() + 86400000 };
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce',
      storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: LOCAL_GAME_SAVE_KEY, value: JSON.stringify(save) }] }] },
    });
    try {
      const page = await context.newPage();
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      await page.goto(origin, { waitUntil: 'domcontentloaded' });
      await page.getByText(/CONNECTING MATRIX/).waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: /start game/i }).click();
      await page.locator('#dash_screen_arena').click();
      await page.getByRole('button', { name: /start battle/i }).click();
      const hero = page.getByTestId('desktop-party-strip').getByRole('button').first();
      await hero.waitFor();
      await page.waitForFunction(() => !document.querySelector('.battle-console')?.inert);
      const energy = async () => Number((await hero.getAttribute('aria-label')).match(/Burst (\d+)%/)[1]);
      const canvas = page.locator('#combat-arena-container canvas.cursor-crosshair');
      const at = { x: 200, y: 120 };
      const before = await energy();
      for (const button of ['right', 'middle']) {
        await canvas.click({ button, position: at });
        await page.waitForTimeout(250);
      }
      assert.equal(await energy(), before);
      for (let i = 0; i < 4; i++) {
        await canvas.click({ button: 'left', position: at });
        await page.waitForTimeout(250);
      }
      assert.ok(await energy() > before, 'left click must still grant attack energy');
      await page.keyboard.press('Escape');
      await page.locator('.battle-paused-weather').waitFor();
      assert.match(await page.locator('.battle-paused-weather').innerText(), /Sunny\s+Pyro Damage \+10%/);
    } finally {
      await context.close();
    }
  });
  for (const mobile of [false, true]) {
    await t.test(mobile ? 'landscape touch' : 'desktop', async () => {
      const viewport = mobile ? { width: 667, height: 375 } : { width: 1366, height: 768 };
      const game = { ...createInitialSaveState(), playerLevel: 10, playerExpMax: 1000, lastLoginDateStr: new Date().toDateString(),
        nextRewardUnlockTime: Date.now() + 86400000 };
      game.inventoryArtifacts = [
        { id: 'salvage-fixture', name: 'QA Training Visor', slot: 'helmet', set: 'Vanguard', rarity: 3 },
        { id: 'replacement-fixture', name: 'QA Guardian Crown', slot: 'helmet', set: 'Guardian', rarity: 5 },
      ];
      const context = await browser.newContext({
        viewport, screen: viewport, reducedMotion: 'reduce', isMobile: mobile, hasTouch: mobile,
        storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: LOCAL_GAME_SAVE_KEY, value: JSON.stringify(game) }] }] },
        ...(mobile ? { userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36' } : {}),
      });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(25_000);
        if (mobile) await page.addInitScript(() => {
          const original = window.matchMedia.bind(window);
          window.matchMedia = query => {
            const result = original(query);
            Object.defineProperties(result, {
              addEventListener: { value: undefined, configurable: true },
              removeEventListener: { value: undefined, configurable: true },
            });
            return result;
          };
        });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const hit = locator => mobile ? locator.tap() : locator.click();
        const button = name => page.getByRole('button', { name });
        const save = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), LOCAL_GAME_SAVE_KEY);
        await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
        await page.goto(origin, { waitUntil: 'domcontentloaded' });
        if (mobile) await hit(button(/play in full screen/i));
        await button(/start game/i).waitFor();
        await page.getByText(/CONNECTING MATRIX/).waitFor({ state: 'hidden' });
        await hit(button(/start game/i));
        await page.getByRole('region', { name: 'Game home' }).waitFor();
        await page.getByRole('region', { name: 'Game home' }).getByRole('button', { name: 'Combat Arena', exact: true }).waitFor();
        const settingsButton = button('Settings Panel');
        await hit(settingsButton);
        const settings = page.getByRole('dialog', { name: 'Settings' });
        await settings.waitFor();
        const volume = settings.getByRole('slider', { name: 'SFX Volume', exact: true });
        await hit(volume);
        assert.ok((await volume.boundingBox()).height >= 44);
        assert.ok(Math.abs(Number(await volume.inputValue()) - 50) <= 2);
        await volume.press('End');
        assert.equal(await volume.getAttribute('aria-valuetext'), '100%');
        const speeds = settings.getByRole('group', { name: 'Combat speed' });
        const fast = speeds.getByRole('button', { name: /2x/i });
        await hit(fast);
        assert.equal(await fast.getAttribute('aria-pressed'), 'true');
        const normal = speeds.getByRole('button', { name: /Normal/i });
        await normal.press('Space');
        assert.equal(await normal.getAttribute('aria-pressed'), 'true');
        assert.equal(await fast.getAttribute('aria-pressed'), 'false');
        const recordsButton = settings.getByRole('button', { name: 'PLAYER STAT' });
        await hit(recordsButton);
        const records = page.getByRole('dialog', { name: 'Player records' });
        await records.waitFor();
        for (let i = 0; i < 4; i++) {
          await page.keyboard.press('Tab');
          assert.ok(await records.evaluate(el => el.contains(document.activeElement)));
        }
        await page.keyboard.press('Escape');
        await records.waitFor({ state: 'hidden' });
        await page.waitForFunction(() => document.querySelector('[aria-label="Settings"]')?.contains(document.activeElement));
        if (mobile) {
          await hit(settings.getByRole('button', { name: /customize mobile controls/i }));
          const editor = page.getByRole('dialog', { name: 'Mobile control layout' });
          await editor.waitFor();
          await page.keyboard.press('Escape');
          await editor.waitFor({ state: 'hidden' });
        }
        await page.keyboard.press('Escape');
        await settings.waitFor({ state: 'hidden' });
        assert.equal(await page.locator('[data-menu-feedback]').evaluate(el => el.inert), false);
        await hit(settingsButton);
        await hit(settings.getByRole('button', { name: /login reward/i }));
        const login = page.getByRole('dialog', { name: '7-Day Login' });
        await login.waitFor();
        await page.keyboard.press('Tab');
        assert.ok(await login.evaluate(el => el.contains(document.activeElement)));
        const claim = login.getByRole('button', { name: /claim now/i });
        await hit(claim);
        await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).loginRewardClaimedDays.includes(1), LOCAL_GAME_SAVE_KEY);
        assert.equal(await login.locator('[data-login-state="claimed"]').count(), 1);
        await page.keyboard.press('Escape');
        await login.waitFor({ state: 'hidden' });
        await hit(page.locator('#dash_screen_party'));
        const buildsTrigger = button(/saved builds/i);
        await hit(buildsTrigger);
        const builds = page.getByRole('dialog', { name: 'Team Loadouts' });
        await builds.waitFor();
        await builds.getByRole('textbox', { name: /new loadout/i }).fill('QA Formation');
        await hit(builds.getByRole('button', { name: 'Save Party' }));
        await hit(builds.getByRole('button', { name: 'Delete preset' }));
        await page.keyboard.press('Escape');
        assert.ok(await builds.isVisible(), 'Escape cancels deletion before closing the loadout');
        assert.equal(await builds.getByRole('button', { name: 'Delete preset' }).count(), 1);
        assert.equal((await save()).savedTeamBuilds.length, 1);
        await page.keyboard.press('Escape');
        await builds.waitFor({ state: 'hidden' });
        assert.ok(await buildsTrigger.evaluate(el => el === document.activeElement));
        await hit(page.locator('#dash_screen_inventory'));
        await checkSelectedTab(page.locator('#inv_main_frame .menu-tab-rail button[aria-pressed="true"]').first());
        const headSlot = page.locator('[data-roster-artifact-slot="helmet"]');
        await hit(headSlot.getByRole('button', { name: 'Equip helmet artifact' }));
        await hit(headSlot.getByRole('button', { name: /QA Training Visor/ }));
        assert.equal((await save()).characterEquippedArtifacts.marina.helmet, 'salvage-fixture');
        await hit(headSlot.getByRole('button', { name: 'Replace helmet artifact' }));
        await hit(headSlot.getByRole('button', { name: 'Cancel', exact: true }));
        assert.equal((await save()).characterEquippedArtifacts.marina.helmet, 'salvage-fixture');
        await hit(headSlot.getByRole('button', { name: 'Replace helmet artifact' }));
        await headSlot.getByRole('textbox', { name: 'Search helmet artifacts' }).fill('Guardian');
        await hit(headSlot.getByRole('button', { name: /QA Guardian Crown/ }));
        assert.equal((await save()).characterEquippedArtifacts.marina.helmet, 'replacement-fixture');
        assert.equal((await save()).inventoryArtifacts.find(a => a.id === 'salvage-fixture').equippedTo, undefined);
        await hit(page.locator('#inv_main_frame .menu-tab-rail').getByRole('button', { name: /artifacts/i }));
        await hit(button(/QA Training Visor/i).first());
        await hit(button(/salvage \/ delete/i));
        const salvage = page.getByRole('dialog', { name: 'Salvage Artifact?' });
        await salvage.waitFor();
        assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Cancel');
        await page.keyboard.press('Escape');
        await salvage.waitFor({ state: 'hidden' });
        assert.equal((await save()).inventoryArtifacts.length, 2);
        await hit(button(/salvage \/ delete/i));
        await hit(salvage.getByRole('button', { name: 'Confirm', exact: true }));
        await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).inventoryArtifacts.length === 1, LOCAL_GAME_SAVE_KEY);
        await hit(page.locator('#dash_screen_story'));
        await checkSelectedTab(button(/memory archive/i).locator('..').locator('button[aria-pressed="true"]').first());
        await hit(page.locator('#dash_screen_dungeon'));
        const enter = button(/enter the ruins/i);
        await enter.waitFor();
        await checkCyanAction(page, enter);
        await hit(enter);
        await checkCyanAction(page, button(/enter battle/i));
        assert.equal(await page.getByRole('list', { name: 'Ruins route' }).getByRole('listitem').count(), 10);
        const abandon = button(/abandon run/i);
        await hit(abandon);
        await hit(button(/^cancel$/i));
        assert.equal(await abandon.evaluate(el => el === document.activeElement), true);
        assert.equal((await save()).rogueRun.currentRoomIdx, 0);
        await hit(page.locator('#dash_screen_wish'));
        const rates = button(/summon rates/i);
        await hit(rates);
        const dialog = page.getByRole('dialog');
        assert.match(await dialog.innerText(), /0\.5% base/);
        assert.match(await dialog.innerText(), /5\.1% base/);
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(await rates.evaluate(el => el === document.activeElement), true);
        const before = await save();
        const ten = button(/summon x10/i);
        await hit(ten);
        await button('Confirm acquisitions').waitFor();
        assert.equal(await dialog.locator('.summon-card').count(), 10);
        const receipt = dialog.locator('.summon-receipt');
        assert.match(await receipt.innerText(), /1,440\s+Gems spent/);
        const granted = await save();
        const totals = (await receipt.innerText()).replace(/\s+/g, ' ');
        const receivedMora = granted.mora - before.mora;
        const receivedWit = (granted.inventoryItems.find(item => item.type === 'char_xp')?.count ?? 0)
          - (before.inventoryItems.find(item => item.type === 'char_xp')?.count ?? 0);
        if (receivedMora > 0) assert.ok(totals.includes('+' + receivedMora.toLocaleString() + ' Mora'), totals);
        else assert.ok(!totals.includes(' Mora'), totals);
        if (receivedWit > 0) assert.ok(totals.includes('+' + receivedWit + " Hero's Wit"), totals);
        else assert.ok(!totals.includes("Hero's Wit"), totals);
        assert.equal(await page.locator('[data-menu-feedback]').evaluate(el => el.inert), true);
        await hit(button('Confirm acquisitions'));
        assert.equal(await ten.evaluate(el => el === document.activeElement), true);
        await page.reload();
        const after = await save();
        assert.equal(after.aetherGems, before.aetherGems - 1440);
        assert.equal(after.stats.totalPulls, before.stats.totalPulls + 10);
        assert.equal(after.rogueRun.currentRoomIdx, 0);
        assert.deepEqual(errors, []);
      } finally {
        await context.close();
      }
    });
  }
});
