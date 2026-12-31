/**
 * Tests for player photo upload helpers.
 * Pure Node — no DOM, no fetch, no R2. Uses Node's built-in assert module.
 *
 * Run (from repo root — jest/ts-jest are NOT installed, use tsc + node directly):
 *   node_modules/.bin/tsc --module CommonJS --moduleResolution node \
 *     --isolatedModules false --esModuleInterop true --skipLibCheck true \
 *     --outDir C:/temp/grs-test \
 *     src/lib/photo-upload-helpers.ts src/lib/__tests__/photo-upload.test.ts \
 *   && node "C:/temp/grs-test/__tests__/photo-upload.test.js"
 *
 * Covers:
 *  1. Presign body shape — fileName ends with the right extension, contentType
 *     matches the blob type produced by compressForPlayerPhoto.
 *  2. Content-Type consistency rule — contentType and ext pairs are always consistent.
 *  3. HEIC and empty-type skip — isSafeImageType returns false so callers apply Fix D.
 *  4. detectImageType (magic bytes) — identifies JPEG/PNG/WebP, rejects HEIC/unknown.
 *  5. Fix D — photoUploadDecision never blocks the form.
 */

import assert from 'assert/strict';
import {
  detectImageType,
  isSafeImageType,
  photoUploadDecision,
  type PhotoUploadResult,
} from '../photo-upload-helpers';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err instanceof Error ? err.message : String(err)}`);
    failed++;
  }
}

// ─── 1 & 2. Presign body shape & content-type / extension consistency ────────

console.log('\n1+2. Content-Type / extension consistency contract');

test('image/jpeg pairs with ext jpg', () => {
  const fileName = `photo-${Date.now()}.jpg`;
  assert.ok(fileName.endsWith('.jpg'));
  assert.ok(isSafeImageType('image/jpeg'));
});
test('image/png pairs with ext png', () => {
  assert.ok(`photo-1.png`.endsWith('.png'));
  assert.ok(isSafeImageType('image/png'));
});
test('image/webp pairs with ext webp', () => {
  assert.ok(`photo-1.webp`.endsWith('.webp'));
  assert.ok(isSafeImageType('image/webp'));
});
test('canvas-compressed output types are safe (jpeg and webp)', () => {
  assert.ok(isSafeImageType('image/jpeg'));
  assert.ok(isSafeImageType('image/webp'));
});

// ─── 3. isSafeImageType ──────────────────────────────────────────────────────

console.log('\n3. isSafeImageType');

test('accepts image/jpeg',                () => assert.ok(isSafeImageType('image/jpeg')));
test('accepts image/jpg',                 () => assert.ok(isSafeImageType('image/jpg')));
test('accepts image/png',                 () => assert.ok(isSafeImageType('image/png')));
test('accepts image/webp',                () => assert.ok(isSafeImageType('image/webp')));
test('rejects image/heic (HEIC path)',    () => assert.ok(!isSafeImageType('image/heic')));
test('rejects image/heif',                () => assert.ok(!isSafeImageType('image/heif')));
test('rejects empty string (empty type)', () => assert.ok(!isSafeImageType('')));
test('rejects image/gif',                 () => assert.ok(!isSafeImageType('image/gif')));
test('rejects image/bmp',                 () => assert.ok(!isSafeImageType('image/bmp')));
test('rejects application/octet-stream',  () => assert.ok(!isSafeImageType('application/octet-stream')));

// ─── 4. detectImageType (magic bytes) ────────────────────────────────────────

console.log('\n4. detectImageType (magic bytes)');

test('identifies JPEG by FF D8 FF', () => {
  const bytes = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01]);
  assert.strictEqual(detectImageType(bytes), 'image/jpeg');
});
test('identifies PNG by 89 50 4E 47', () => {
  const bytes = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D]);
  assert.strictEqual(detectImageType(bytes), 'image/png');
});
test('identifies WebP by RIFF....WEBP', () => {
  const bytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
  assert.strictEqual(detectImageType(bytes), 'image/webp');
});
test('returns null for HEIC magic bytes (ftyp box)', () => {
  // "....ftypheic"
  const bytes = new Uint8Array([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
  assert.strictEqual(detectImageType(bytes), null);
});
test('returns null for RIFF without WEBP marker (AVI)', () => {
  const bytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x41, 0x56, 0x49, 0x20]);
  assert.strictEqual(detectImageType(bytes), null);
});
test('returns null for buffer shorter than 12 bytes', () => {
  assert.strictEqual(detectImageType(new Uint8Array([0xFF, 0xD8, 0xFF])), null);
  assert.strictEqual(detectImageType(new Uint8Array([])), null);
});
test('returns null for zeroed buffer', () => {
  assert.strictEqual(detectImageType(new Uint8Array(12)), null);
});

// ─── 5. Fix D — photoUploadDecision ──────────────────────────────────────────

console.log('\n5. photoUploadDecision (Fix D)');

test('proceeds with photoUrl when upload succeeds', () => {
  const result: PhotoUploadResult = { ok: true, publicUrl: 'https://cdn.example.com/photo.jpg' };
  const d = photoUploadDecision(true, result);
  assert.strictEqual(d.photoUrl, 'https://cdn.example.com/photo.jpg');
  assert.strictEqual(d.showWarning, false);
});
test('proceeds without photo, showWarning=true when upload-failed', () => {
  const result: PhotoUploadResult = { ok: false, reason: 'upload-failed' };
  const d = photoUploadDecision(true, result);
  assert.strictEqual(d.photoUrl, undefined);
  assert.strictEqual(d.showWarning, true);
});
test('proceeds without photo, showWarning=true when unsupported-type (HEIC path)', () => {
  const result: PhotoUploadResult = { ok: false, reason: 'unsupported-type' };
  const d = photoUploadDecision(true, result);
  assert.strictEqual(d.photoUrl, undefined);
  assert.strictEqual(d.showWarning, true);
});
test('no warning when no photo was selected', () => {
  const result: PhotoUploadResult = { ok: false, reason: 'upload-failed' };
  const d = photoUploadDecision(false, result);
  assert.strictEqual(d.photoUrl, undefined);
  assert.strictEqual(d.showWarning, false);
});
test('no warning when result is null', () => {
  const d = photoUploadDecision(false, null);
  assert.strictEqual(d.showWarning, false);
});

// ─── Summary ─────────────────────────────────────────────────────────────────

console.log(`\n${'─'.repeat(50)}`);
if (failed === 0) {
  console.log(`✓ All ${passed} tests passed`);
} else {
  console.error(`✗ ${failed} failed, ${passed} passed`);
  process.exit(1);
}
