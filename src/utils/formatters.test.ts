import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAvailableSeats,
  calculateFillPercentage,
  formatFee,
  isSafeImageUrl,
} from './formatters';

test('seat calculations clamp cleanly at zero and 100%', () => {
  assert.equal(calculateAvailableSeats(100, 35), 65);
  assert.equal(calculateAvailableSeats(50, 55), 0);
  assert.equal(calculateFillPercentage(200, 50), 25);
  assert.equal(calculateFillPercentage(0, 10), 0);
});

test('fee formatter formats free and paid tickets', () => {
  assert.equal(formatFee(0), 'Free');
  assert.equal(formatFee(15), '$15');
  assert.equal(formatFee(12.5), '$12.50');
});

test('isSafeImageUrl blocks javascript: and data: URIs', () => {
  assert.equal(isSafeImageUrl('/api/uploads/banner.jpg'), true);
  assert.equal(isSafeImageUrl('https://example.edu/banner.png'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html,<script>alert(1)</script>'), false);
});
