// 日付・状態の表示（js/format.js）のテスト。実行: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Dates = require('../js/dates.js');
const Format = require('../js/format.js');

test('remainingDaysLabel: 「あと◯日」「今日が期限」「◯日超過」', () => {
  assert.equal(Format.remainingDaysLabel(30), 'あと30日');
  assert.equal(Format.remainingDaysLabel(1), 'あと1日');
  assert.equal(Format.remainingDaysLabel(0), '今日が期限');
  assert.equal(Format.remainingDaysLabel(-1), '1日超過');
  assert.equal(Format.remainingDaysLabel(-15), '15日超過');
});

test('formatJapaneseDate: 年月日と曜日', () => {
  assert.equal(Format.formatJapaneseDate('2026-12-02'), '2026年12月2日（水）');
  assert.equal(Format.formatJapaneseDate('2027-03-15'), '2027年3月15日（月）');
});

test('deadlineDisplay: 起点の日付から期限日と状態を出し、済なら「済」を優先する', () => {
  const procedure = {
    id: 'voluntary-continuation',
    deadline: { basis: 'retirement', calculate: Dates.voluntaryContinuationDeadline }
  };
  const today = '2026-12-02';
  const state = { retirementDate: '2026-11-01', openingDate: '', done: {}, notApplicable: {} };

  assert.deepEqual(Format.deadlineDisplay(procedure, state, today), {
    date: '2026-11-21',
    kind: 'overdue',
    label: '11日超過'
  });

  const doneState = { ...state, done: { 'voluntary-continuation': true } };
  assert.deepEqual(Format.deadlineDisplay(procedure, doneState, today), {
    date: '2026-11-21',
    kind: 'done',
    label: Format.STATUS_LABELS.done
  });
});

test('deadlineDisplay: 対象外は期限の状態・済より優先し、状態色の代わりに「対象外」を返す（期限日は分かれば残す）', () => {
  const procedure = {
    id: 'voluntary-continuation',
    deadline: { basis: 'retirement', calculate: Dates.voluntaryContinuationDeadline }
  };
  const today = '2026-12-02';
  const notApplicable = (date) => ({ date, kind: 'not-applicable', label: '対象外' });
  const base = { openingDate: '', done: {}, notApplicable: { 'voluntary-continuation': true } };

  const cases = [
    ['期限超過の日付でも overdue（赤）にしない', { ...base, retirementDate: '2026-11-01' }, '2026-11-21'],
    ['期限間近の日付でも near（黄）にしない', { ...base, retirementDate: '2026-11-15' }, '2026-12-05'],
    [
      '済にもチェックされていても対象外の表示',
      { ...base, retirementDate: '2026-11-01', done: { 'voluntary-continuation': true } },
      '2026-11-21'
    ],
    ['退職予定日が未入力でも対象外の表示（期限日なし）', { ...base, retirementDate: '' }, null]
  ];
  for (const [name, state, date] of cases) {
    assert.deepEqual(Format.deadlineDisplay(procedure, state, today), notApplicable(date), name);
  }
});

test('deadlineDisplay: 対象外を解除すると済・期限の状態に戻る（対象外と済は独立）', () => {
  const procedure = {
    id: 'national-health-insurance',
    deadline: { basis: 'retirement', calculate: Dates.socialInsuranceSwitchDeadline }
  };
  const today = '2026-12-02';
  const state = {
    retirementDate: '2026-11-01',
    openingDate: '',
    done: { 'national-health-insurance': true },
    notApplicable: {}
  };
  assert.equal(Format.deadlineDisplay(procedure, state, today).kind, 'done');
  const notDone = { ...state, done: {} };
  assert.equal(Format.deadlineDisplay(procedure, notDone, today).kind, 'overdue');
  // 別の手続きの対象外は影響しない
  const otherNotApplicable = { ...notDone, notApplicable: { 'voluntary-continuation': true } };
  assert.equal(Format.deadlineDisplay(procedure, otherNotApplicable, today).kind, 'overdue');
});

test('deadlineDisplay: 起点が未入力・期限の計算対象外なら null', () => {
  const state = { retirementDate: '', openingDate: '2026-12-01', done: {}, notApplicable: {} };
  const retirementBased = { id: 'x', deadline: { basis: 'retirement', calculate: Dates.socialInsuranceSwitchDeadline } };
  assert.equal(Format.deadlineDisplay(retirementBased, state, '2026-12-02'), null);
  assert.equal(Format.deadlineDisplay({ id: 'y', deadline: { rule: '計算対象外' } }, state, '2026-12-02'), null);
  assert.equal(Format.deadlineDisplay({ id: 'z' }, state, '2026-12-02'), null);
});

test('STATUS_LABELS: 仕様 の色分け 3 状態と「済」「対象外」', () => {
  assert.deepEqual(Object.keys(Format.STATUS_LABELS), ['ok', 'near', 'overdue', 'done', 'not-applicable']);
  assert.equal(Format.STATUS_LABELS.near, '期限間近');
  assert.equal(Format.STATUS_LABELS['not-applicable'], '対象外');
});
