import assert from 'node:assert/strict';
import { emptyRecord, noteClear, rankClears } from '../src/game/kintsugiData';

import { magnitudeMilestones, magnitudeOf } from '../src/game/constellations';

const thresholds = [15, 20, 30, 50, 80, 120, 200];
assert.deepEqual(magnitudeMilestones(10), thresholds);
for (const [i, grade] of ['六等星', '五等星', '四等星', '三等星', '二等星', '一等星', '超新星'].entries()) {
  assert.notEqual(magnitudeOf(thresholds[i] - 1, 10).jp, grade);
  assert.equal(magnitudeOf(thresholds[i], 10).jp, grade);
}

const record = emptyRecord();
const legacy = { stage: 1, title: '門', latin: '', chain: 42, pearls: 6, isBoss: false, at: 1 };
record.ledger.push(legacy);

function clear(stage: number, peakChain: number, peakPearls: number, maxCombo: number) {
  return noteClear(record, {
    stage, peakChain, peakPearls, maxCombo, longestChain: maxCombo, title: '図',
    season: 'winter', latin: '', isBoss: false, pearlDamage: 1n, nextPearlDamage: 2n,
  });
}

const first = clear(1, 18, 6, 24);
assert.equal(first.entry.grade.jp, '四等星');
assert.equal(first.entry.maxCombo, 24);
assert.equal(first.rank, 1);
const tied = clear(1, 36, 12, 40);
assert.equal(tied.rank, 1);
assert.equal(tied.previousBest, 24);
assert.equal(clear(1, 17, 6, 46).rank, 3);
assert.equal(clear(2, 1, 6, 1).rank, 1);

for (let i = 0; i < 25; i++) clear(1, 1, 6, 1);
const ranked = rankClears(record.clearsByStage[1]);
assert.equal(ranked.length, 28);
assert.deepEqual(ranked.slice(0, 4).map(row => row.rank), [1, 1, 3, 4]);
assert.equal(ranked.at(-1)?.rank, 4);
assert.deepEqual(record.ledger, [legacy]);
console.log('Round ranking checks passed.');
