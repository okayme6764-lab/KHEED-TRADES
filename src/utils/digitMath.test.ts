import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractLastDigit,
  computeDigitStats,
  clampConfidence,
  evaluateMatchesDiffers,
  evaluateEvenOdd,
  evaluateOverUnder,
} from './digitMath.ts';

test('extractLastDigit accurately extracts final decimal digit', () => {
  assert.equal(extractLastDigit(724.44), 4);
  assert.equal(extractLastDigit(724.47), 7);
  assert.equal(extractLastDigit(104233.50), 0);
  assert.equal(extractLastDigit(9284.15), 5);
  assert.equal(extractLastDigit(14248.797, 3), 7);
  assert.equal(extractLastDigit(7115.950, 3), 0);
  assert.equal(extractLastDigit(1025.0019, 4), 9);
  assert.equal(extractLastDigit(910.3420, 4), 0);
});

test('computeDigitStats calculates frequency counts and percentages', () => {
  // 10 digits: four 7s, three 2s, three 0s
  const digits = [7, 7, 7, 7, 2, 2, 2, 0, 0, 0];
  const summary = computeDigitStats(digits);

  assert.equal(summary.stats[7].count, 4);
  assert.equal(summary.stats[7].percent, 40);
  assert.equal(summary.stats[2].count, 3);
  assert.equal(summary.stats[2].percent, 30);
  assert.equal(summary.stats[0].count, 3);
  assert.equal(summary.stats[0].percent, 30);
  assert.equal(summary.stats[1].count, 0);
  assert.equal(summary.stats[1].percent, 0);

  assert.equal(summary.highest, 7);
  assert.equal(summary.lowest, 1); // 1 has 0 count
  // 6 even digits (2,2,2, 0,0,0) out of 10 = 60%
  assert.equal(summary.evenPercent, 60);
  assert.ok(summary.deviation > 0);
});

test('clampConfidence restricts values between 50 and 96', () => {
  assert.equal(clampConfidence(40), 50);
  assert.equal(clampConfidence(75.4), 75);
  assert.equal(clampConfidence(120), 96);
});

test('evaluateMatchesDiffers handles differ and match modes correctly', () => {
  const digits = [4, 4, 4, 4, 1, 1, 9];
  const differVerdict = evaluateMatchesDiffers(digits, 'differ', false, false);
  assert.match(differVerdict.headline, /^Differ/);
  assert.ok(differVerdict.winRate > 50);
  assert.ok(differVerdict.confidence >= 50);

  const matchVerdict = evaluateMatchesDiffers(digits, 'match', true, true);
  assert.equal(matchVerdict.headline, 'Match 4');
  assert.ok(matchVerdict.confidence >= differVerdict.confidence);
});

test('evaluateEvenOdd calculates winRate based on even distribution', () => {
  const digits = [2, 4, 6, 8, 0, 1]; // 5 evens out of 6 => ~83.33%
  const verdict = evaluateEvenOdd(digits, 'even', false, false);
  assert.equal(verdict.headline, 'Even');
  assert.ok(verdict.winRate > 80);
});

test('evaluateOverUnder checks barrier thresholds accurately', () => {
  const digits = [1, 2, 3, 7, 8, 9];
  const barrier = 5;
  const verdict = evaluateOverUnder(digits, barrier, 'over', false, false);
  assert.equal(verdict.headline, 'Over 5');
  assert.equal(verdict.tone, 'bull');
  assert.equal(verdict.winRate, 50);
});
