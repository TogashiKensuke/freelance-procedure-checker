// 状態の復元・検証（js/state.js）と、index.html の入力欄との整合のテスト。実行: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const fs = require('node:fs');
const path = require('node:path');

const SavedState = require('../js/state.js');

const INDEX_HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('index.html: 期限の起点ごとに入力欄とラベルがあり、受け付ける年の範囲が state.js と一致する', () => {
  for (const basis of Object.keys(SavedState.DATE_KEYS)) {
    const id = `${basis}-date`;
    assert.match(INDEX_HTML, new RegExp(`<label for="${id}">[^<]+</label>`), `${id} のラベルがない`);
    const input = INDEX_HTML.match(new RegExp(`<input [^>]*id="${id}"[^>]*>`));
    assert.ok(input, `${id} の入力欄がない`);
    assert.match(input[0], new RegExp(`min="${SavedState.MIN_YEAR}-01-01"`));
    assert.match(input[0], new RegExp(`max="${SavedState.MAX_YEAR}-12-31"`));
  }
});

// テスト用の固定値（js/procedures.js の実データとは独立させる）
const TEST_KNOWN_IDS = ['opening-notice', 'blue-return', 'national-health-insurance', 'voluntary-continuation'];
const TEST_ELIGIBLE_IDS = ['national-health-insurance', 'voluntary-continuation'];
const EMPTY = { retirementDate: '', openingDate: '', done: {}, notApplicable: {} };

function parse(json) {
  return SavedState.parseState(json, TEST_KNOWN_IDS, TEST_ELIGIBLE_IDS);
}

/** app.js と同じ流れ（JSON.stringify で保存 → parseState で復元）で往復させる。 */
function roundTrip(state) {
  return parse(JSON.stringify(state));
}

test('emptyState: DATE_KEYS のキーがすべて空文字で、済・対象外はなし（リセットで使う状態）', () => {
  assert.deepEqual(SavedState.emptyState(), EMPTY);
});

test('emptyState: 呼ぶたびに新しいオブジェクトを返す（画面で書き換えた対象外がリセット後に残らない）', () => {
  const before = SavedState.emptyState();
  before.notApplicable['voluntary-continuation'] = true;
  before.done['opening-notice'] = true;
  assert.deepEqual(SavedState.emptyState(), EMPTY);
});

test('emptyState: 保存して読み直すと、日付・済・対象外がすべて解除された状態になる（リセット）', () => {
  assert.deepEqual(roundTrip(SavedState.emptyState()), EMPTY);
});

test('parseState: 正しい保存データはそのまま復元する', () => {
  const saved = {
    retirementDate: '2026-11-30',
    openingDate: '2026-12-01',
    done: { 'opening-notice': true },
    notApplicable: { 'voluntary-continuation': true }
  };
  assert.deepEqual(roundTrip(saved), saved);
});

test('parseState: 未保存・壊れた JSON・オブジェクト以外は空の状態', () => {
  for (const json of [null, '', 'null', '[]', '"text"', '42', '{broken']) {
    assert.deepEqual(parse(json), EMPTY, `入力: ${json}`);
  }
});

test('parseState: 不正な日付・範囲外の年は空文字にする', () => {
  const invalid = [['2026-01-01'], '2026-02-30', '0202-04-01', '9999-01-10'];
  for (const value of invalid) {
    const json = JSON.stringify({ retirementDate: value, openingDate: value, done: {} });
    assert.deepEqual(parse(json), EMPTY, `入力: ${JSON.stringify(value)}`);
  }
});

test('parseState: done は既知の id で値が true のものだけを残す', () => {
  const json = JSON.stringify({
    done: { 'opening-notice': true, 'blue-return': 'false', 'removed-procedure': true }
  });
  assert.deepEqual(parse(json).done, { 'opening-notice': true });
});

test('parseState: done が配列なら空にする（配列に名前付きの値を足すと保存時に消えるため）', () => {
  const json = JSON.stringify({ done: ['opening-notice'] });
  assert.deepEqual(parse(json).done, {});
});

test('parseState: notApplicable の無い以前の保存データは、日付と済をそのまま残し対象外なしで読み込む', () => {
  const legacy = { retirementDate: '2026-11-30', openingDate: '2026-12-01', done: { 'blue-return': true } };
  assert.deepEqual(parse(JSON.stringify(legacy)), { ...legacy, notApplicable: {} });
});

test('parseState: notApplicable は対象外にできる手続きの id で値が true のものだけを残す', () => {
  const json = JSON.stringify({
    notApplicable: {
      'national-health-insurance': true,
      'voluntary-continuation': 'true',
      'opening-notice': true, // 既知の手続きだが対象外にはできない
      'removed-procedure': true
    }
  });
  assert.deepEqual(parse(json).notApplicable, { 'national-health-insurance': true });
});

test('parseState: notApplicable が配列・null・文字列なら対象外なし', () => {
  for (const value of [['national-health-insurance'], null, 'national-health-insurance']) {
    assert.deepEqual(parse(JSON.stringify({ notApplicable: value })).notApplicable, {}, `入力: ${JSON.stringify(value)}`);
  }
});

test('parseState: 対象外にできる id を渡し忘れても、日付と済は失わない（対象外だけ空）', () => {
  const saved = {
    retirementDate: '2026-11-30',
    openingDate: '',
    done: { 'blue-return': true },
    notApplicable: { 'voluntary-continuation': true }
  };
  const restored = SavedState.parseState(JSON.stringify(saved), TEST_KNOWN_IDS);
  assert.deepEqual(restored, { ...saved, notApplicable: {} });
});

test('状態の保存形式: 済と対象外は別々に往復し、同じ手続きに両方付いても互いに影響しない', () => {
  const base = { ...EMPTY, retirementDate: '2026-11-30' };

  const onlyNotApplicable = roundTrip({ ...base, notApplicable: { 'voluntary-continuation': true } });
  assert.deepEqual(onlyNotApplicable.done, {});
  assert.deepEqual(onlyNotApplicable.notApplicable, { 'voluntary-continuation': true });

  const onlyDone = roundTrip({ ...base, done: { 'voluntary-continuation': true } });
  assert.deepEqual(onlyDone.done, { 'voluntary-continuation': true });
  assert.deepEqual(onlyDone.notApplicable, {});

  const sameProcedure = roundTrip({
    ...base,
    done: { 'national-health-insurance': true },
    notApplicable: { 'national-health-insurance': true }
  });
  assert.deepEqual(sameProcedure.done, { 'national-health-insurance': true });
  assert.deepEqual(sameProcedure.notApplicable, { 'national-health-insurance': true });
});

// 仕様 は2件を二者択一とするが、両方を対象外にすることを禁じてはいない。状態の層では排他にしない。
test('状態の保存形式: 国保と任意継続の両方を対象外にしても、そのまま往復する', () => {
  const both = { 'national-health-insurance': true, 'voluntary-continuation': true };
  assert.deepEqual(roundTrip({ ...EMPTY, notApplicable: both }).notApplicable, both);
});

test('validIsoDateOrEmpty: 年は MIN_YEAR〜MAX_YEAR だけを受け付ける', () => {
  assert.equal(SavedState.validIsoDateOrEmpty('2026-12-02'), '2026-12-02');
  assert.equal(SavedState.validIsoDateOrEmpty(`${SavedState.MIN_YEAR}-01-01`), `${SavedState.MIN_YEAR}-01-01`);
  assert.equal(SavedState.validIsoDateOrEmpty(`${SavedState.MAX_YEAR}-12-31`), `${SavedState.MAX_YEAR}-12-31`);
  assert.equal(SavedState.validIsoDateOrEmpty(`${SavedState.MIN_YEAR - 1}-12-31`), '');
  assert.equal(SavedState.validIsoDateOrEmpty(`${SavedState.MAX_YEAR + 1}-01-01`), '');
  assert.equal(SavedState.validIsoDateOrEmpty('0202-04-01'), ''); // 年を打ち込む途中の値
  assert.equal(SavedState.validIsoDateOrEmpty(''), '');
  assert.equal(SavedState.validIsoDateOrEmpty('2026-02-30'), '');
});
