import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_MOBILE_CONTROL_LAYOUT,
  MOBILE_CONTROL_IDS,
  MOBILE_CONTROL_STORAGE_KEY,
  clampMobileControlLayout,
  getMobileControlLayoutErrors,
  loadMobileControlLayout,
  parseMobileControlLayout,
  persistMobileControlLayout,
  toMobileControlPixelRect,
  resolveMobileControlLayout,
} from './mobileControlLayout';

const metrics = {
  width: 844,
  height: 390,
  safeInsets: { top: 12, right: 16, bottom: 12, left: 16 },
};

for (const [width, height, inset] of [[568, 320, 0], [667, 375, 20], [740, 360, 32], [844, 390, 48], [1024, 768, 0]]) {
  test(`default attack cluster and special do not collide at ${width}x${height}`, () => {
    const viewport = { width, height, safeInsets: { top: 0, bottom: 14, left: inset, right: inset } };
    const layout = resolveMobileControlLayout(DEFAULT_MOBILE_CONTROL_LAYOUT, viewport);
    const rects = MOBILE_CONTROL_IDS.map(id => toMobileControlPixelRect(id, layout[id], viewport));
    for (const [i, rect] of rects.entries()) {
      assert.ok(rect.width >= 44 && rect.height >= 44);
      assert.ok(rect.top >= 48 && rect.bottom <= height - 14 + 0.01);
      assert.ok(rect.left >= inset - 0.01 && rect.right <= width - inset + 0.01);
      for (const other of rects.slice(i+1)) {
        assert.ok(rect.right <= other.left || other.right <= rect.left || rect.bottom <= other.top || other.bottom <= rect.top,
          `overlap on ${MOBILE_CONTROL_IDS[i]}`);
      }
    }
  });
}

test('a remapped action stays at its saved location when the rest of the layout adapts', () => {
  const moved = { ...DEFAULT_MOBILE_CONTROL_LAYOUT, dash: { x: 0.7, y: 0.42 } };
  assert.deepEqual(resolveMobileControlLayout(moved, metrics).dash, moved.dash);
});

test('defines and repairs every mobile combat control placement', () => {
  assert.deepEqual(Object.keys(DEFAULT_MOBILE_CONTROL_LAYOUT).sort(), [...MOBILE_CONTROL_IDS].sort());
  assert.deepEqual(parseMobileControlLayout(null), DEFAULT_MOBILE_CONTROL_LAYOUT);
  assert.deepEqual(parseMobileControlLayout('{bad json'), DEFAULT_MOBILE_CONTROL_LAYOUT);

  const repaired = parseMobileControlLayout(JSON.stringify({
    attack: { x: 2, y: Number.NaN },
    joystick: { x: 0.1, y: 0.75 },
  }));

  assert.deepEqual(repaired.attack, DEFAULT_MOBILE_CONTROL_LAYOUT.attack);
  assert.deepEqual(repaired.joystick, { x: 0.1, y: 0.75 });
  assert.deepEqual(repaired.skill, DEFAULT_MOBILE_CONTROL_LAYOUT.skill);
});

test('clamps controls inside mobile safe areas', () => {
  const clamped = clampMobileControlLayout({
    ...DEFAULT_MOBILE_CONTROL_LAYOUT,
    attack: { x: 1, y: 1 },
    specialUltimate: { x: 0, y: 0 },
  }, metrics);

  assert.deepEqual(getMobileControlLayoutErrors(clamped, metrics), []);

  for (const id of MOBILE_CONTROL_IDS) {
    const rect = toMobileControlPixelRect(id, clamped[id], metrics);
    assert.ok(rect.left >= metrics.safeInsets.left);
    assert.ok(rect.top >= metrics.safeInsets.top);
    assert.ok(rect.right <= metrics.width - metrics.safeInsets.right);
    assert.ok(rect.bottom <= metrics.height - metrics.safeInsets.bottom);
  }
});

test('reports excessive joystick and action overlap', () => {
  const joystickOverlap = {
    ...DEFAULT_MOBILE_CONTROL_LAYOUT,
    joystick: { x: 0.5, y: 0.5 },
    attack: { x: 0.5, y: 0.5 },
  };
  assert.ok(getMobileControlLayoutErrors(joystickOverlap, metrics).includes('joystick-overlap'));

  const actionOverlap = {
    ...DEFAULT_MOBILE_CONTROL_LAYOUT,
    attack: { x: 0.8, y: 0.5 },
    skill: { x: 0.8, y: 0.5 },
  };
  assert.ok(getMobileControlLayoutErrors(actionOverlap, metrics).includes('action-overlap'));
});

test('persists the layout and tolerates unavailable storage', () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  };

  persistMobileControlLayout(storage, DEFAULT_MOBILE_CONTROL_LAYOUT);
  assert.equal(map.has(MOBILE_CONTROL_STORAGE_KEY), true);
  assert.deepEqual(loadMobileControlLayout(storage), DEFAULT_MOBILE_CONTROL_LAYOUT);

  const unavailableStorage = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
  };
  assert.doesNotThrow(() => persistMobileControlLayout(unavailableStorage, DEFAULT_MOBILE_CONTROL_LAYOUT));
  assert.deepEqual(loadMobileControlLayout(unavailableStorage), DEFAULT_MOBILE_CONTROL_LAYOUT);
});
