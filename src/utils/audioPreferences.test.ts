import assert from 'node:assert/strict';
import test from 'node:test';
import { AetheriaAudioEngine as engine } from './audio';
import { AetheriaBgmPlayer as music } from './bgm';
import { AetheriaSpecialUltimateBgmPlayer as paired } from './specialUltimateBgm';

test('loading a music preference does not request audio before a user gesture', t => {
  const start = t.mock.method(music, 'start', () => {});
  const resume = t.mock.method(engine, 'resume', () => {});
  engine.restoreMusicPreference(true);
  assert.equal(engine.getMusicState(), true);
  assert.equal(start.mock.callCount(), 0);
  assert.equal(resume.mock.callCount(), 0);
  engine.restoreMusicPreference(false);
  assert.equal(engine.getMusicState(), false);
});

test('main menu, battle, and paired themes share a music preference independent of effects', t => {
  t.mock.method(engine, 'resume', () => {});
  const start = t.mock.method(music, 'start', () => {});
  t.mock.method(music, 'stop', () => {});
  const muteMusic = t.mock.method(music, 'setMuted', () => {});
  t.mock.method(music, 'duck', () => {});
  const play = t.mock.method(paired, 'play', () => {});
  t.mock.method(paired, 'stop', () => {});
  engine.startMusic();
  engine.setMute(true);
  assert.equal(muteMusic.mock.callCount(), 0, 'SFX mute must not mute music');
  engine.playSpecialUltimateTheme();
  assert.equal(play.mock.callCount(), 1);
  engine.toggleMusic();
  engine.setMute(false);
  engine.playSpecialUltimateTheme();
  assert.equal(play.mock.callCount(), 1, 'paired theme obeys BGM off even with SFX on');
  assert.equal(start.mock.callCount(), 1);
});
