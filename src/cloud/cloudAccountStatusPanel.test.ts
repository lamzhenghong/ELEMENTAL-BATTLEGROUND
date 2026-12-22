import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CloudSyncPanel } from '../components/CloudAccountModal';
import type { CloudSyncStatus } from './useCloudAccount';

function render(syncStatus: CloudSyncStatus, blocked = false) {
  return renderToStaticMarkup(createElement(CloudSyncPanel, {
    syncStatus, blocked,
    lastSyncedAt: '2026-12-01T00:00:00.000Z',
    onManualSync: async () => {}
  }));
}

test('a failed cloud save announces failure and permits retry, not a pending check', () => {
  const markup = render('error');
  assert.match(markup, /role="alert"[^>]*>Cloud sync failed/);
  assert.match(markup, /SYNCHRONIZE NOW/);
  assert.doesNotMatch(markup, /Checking cloud save|Saving progress|Cloud save synchronized|disabled=|lucide-loader/);
});

test('a device pause cannot be mistaken for a retryable network error or stale success', () => {
  for (const status of ['error', 'saving', 'synced', 'offline'] as const) {
    const markup = render(status, true);
    assert.match(markup, /role="alert"[^>]*>Not saving/);
    assert.match(markup, /disabled=/);
    assert.doesNotMatch(markup, /Checking cloud save|Saving progress|Cloud save synchronized|lucide-loader/);
  }
});

test('cloud panel distinguishes checking, saving, conflict, offline and recovery', () => {
  for (const [status, label, disabled] of [
    ['checking', 'Checking cloud save', true],
    ['saving', 'Saving progress', true],
    ['conflict', 'Save choice required', true],
    ['offline', 'Offline - local save protected', false],
    ['synced', 'Cloud save synchronized', false]
  ] as const) {
    const markup = render(status);
    assert.ok(markup.includes(label), status);
    assert.equal(markup.includes('disabled='), disabled, status);
    if (status === 'checking' || status === 'saving') {
      assert.match(markup, /aria-busy="true"/);
      assert.match(markup, /SYNCHRONIZING/);
    }
    assert.doesNotMatch(markup, /role="alert"|Cloud sync failed/);
  }
});
