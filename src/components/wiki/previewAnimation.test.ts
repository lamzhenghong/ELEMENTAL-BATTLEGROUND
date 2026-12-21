import assert from 'node:assert/strict';
import test from 'node:test';
import { canAnimatePreview, previewFrameInterval } from './previewAnimation';

test('archive previews animate only on screen and in a visible document', () => {
  assert.equal(canAnimatePreview(true, true, false), true);
  assert.equal(canAnimatePreview(false, true, false), false);
  assert.equal(canAnimatePreview(true, false, false), false);
  assert.equal(canAnimatePreview(true, true, true), false);
  assert.ok(previewFrameInterval(200) > previewFrameInterval(400));
});
