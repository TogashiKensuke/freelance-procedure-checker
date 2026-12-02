// 日付計算（js/dates.js）のテスト。実行: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Dates = require('../js/dates.js');

// 曜日の参考: 2025-03-15 土、2026-03-15 日、2027-03-15 月、2028-03-15 水、2026-04-11 土、2026-04-12 日

test('parseIsoDate: 正しい日付の文字列だけを受け付ける', () => {
  assert.ok(Dates.parseIsoDate('2026-02-28'));
  assert.ok(Dates.parseIsoDate('2024-02-29'));
  assert.equal(Dates.parseIsoDate('2026-02-29'), null);
  assert.equal(Dates.parseIsoDate('2026-13-01'), null);
  assert.equal(Dates.parseIsoDate(''), null);
  assert.equal(Dates.parseIsoDate(undefined), null);
  assert.equal(Dates.parseIsoDate('2026/04/01'), null);
  assert.equal(Dates.parseIsoDate(['2026-01-01']), null);
  assert.equal(Dates.parseIsoDate(20260101), null);
});

test('addMonths: 同日応答日、無い月は末日', () => {
  assert.equal(Dates.addMonths('2026-04-15', 1), '2026-05-15');
  assert.equal(Dates.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(Dates.addMonths('2024-01-31', 1), '2024-02-29'); // うるう年
  assert.equal(Dates.addMonths('2026-03-31', 1), '2026-04-30');
  assert.equal(Dates.addMonths('2026-12-31', 2), '2027-02-28'); // 年をまたぐ
  assert.equal(Dates.addMonths('2026-11-30', 2), '2027-01-30');
  assert.equal(Dates.addMonths('2026-12-15', 1), '2027-01-15');
});

test('addDays / daysBetween: 月末・年末をまたぐ', () => {
  assert.equal(Dates.addDays('2026-12-25', 14), '2027-01-08');
  assert.equal(Dates.addDays('2024-02-20', 10), '2024-03-01');
  assert.equal(Dates.daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(Dates.daysBetween('2027-01-01', '2026-12-31'), -1);
  assert.equal(Dates.daysBetween('2026-03-01', '2026-03-31'), 30);
});

test('shiftWeekendToMonday: 土日だけ翌月曜へ', () => {
  assert.equal(Dates.shiftWeekendToMonday('2026-03-14'), '2026-03-16'); // 土
  assert.equal(Dates.shiftWeekendToMonday('2026-03-15'), '2026-03-16'); // 日
  assert.equal(Dates.shiftWeekendToMonday('2026-03-16'), '2026-03-16'); // 月
  assert.equal(Dates.shiftWeekendToMonday('2026-03-13'), '2026-03-13'); // 金
});

test('開業届: 2025年以前の開業は開業日から 1か月（土日繰り下げ）', () => {
  assert.equal(Dates.openingNoticeDeadline('2025-04-01'), '2025-05-01'); // 木
  assert.equal(Dates.openingNoticeDeadline('2025-01-31'), '2025-02-28'); // 応答日なし → 月末（金）
  assert.equal(Dates.openingNoticeDeadline('2025-02-15'), '2025-03-17'); // 3/15 土 → 3/17 月
  assert.equal(Dates.openingNoticeDeadline('2025-06-01'), '2025-07-01'); // 新ルールなら翌年 3/15 になる時期
  // 境界: 旧ルールの最終日。+1か月の 2026-01-31 は土 → 2/2 月
  assert.equal(Dates.openingNoticeDeadline('2025-12-31'), '2026-02-02');
});

test('開業届: 2026年以後の開業は開業年の翌年 3/15（確定申告期限と同日、土日繰り下げ）', () => {
  assert.equal(Dates.openingNoticeDeadline('2026-01-01'), '2027-03-15'); // 境界: 新ルールの初日
  assert.equal(Dates.openingNoticeDeadline('2026-12-31'), '2027-03-15');
  assert.equal(Dates.openingNoticeDeadline('2027-04-01'), '2028-03-15');
  assert.equal(Dates.openingNoticeDeadline('2030-06-01'), '2031-03-17'); // 3/15 土 → 3/17 月
  // 法律どおり、開業した年の確定申告と同じ期限になる（バグではない）
  for (const opening of ['2026-01-01', '2026-07-15', '2030-06-01']) {
    assert.equal(Dates.openingNoticeDeadline(opening), Dates.firstTaxReturnDeadline(opening), opening);
  }
});

test('青色申告承認申請書: 1/1〜1/15 開業は同年 3/15、それ以外は 2か月（土日繰り下げ）', () => {
  assert.equal(Dates.blueReturnDeadline('2027-01-01'), '2027-03-15');
  assert.equal(Dates.blueReturnDeadline('2027-01-15'), '2027-03-15'); // 特例の最終日
  assert.equal(Dates.blueReturnDeadline('2027-01-16'), '2027-03-16'); // 特例外 → 2か月
  assert.equal(Dates.blueReturnDeadline('2028-01-15'), '2028-03-15'); // うるう年の特例
  assert.equal(Dates.blueReturnDeadline('2026-01-10'), '2026-03-16'); // 3/15 日 → 3/16 月
  assert.equal(Dates.blueReturnDeadline('2025-01-05'), '2025-03-17'); // 3/15 土 → 3/17 月
  assert.equal(Dates.blueReturnDeadline('2025-01-16'), '2025-03-17'); // 特例外 3/16 日 → 3/17 月
  assert.equal(Dates.blueReturnDeadline('2026-04-01'), '2026-06-01');
  assert.equal(Dates.blueReturnDeadline('2026-12-31'), '2027-03-01'); // 2027-02-28 日 → 3/1 月
});

test('確定申告: 開業年の翌年 3/15（土日繰り下げ）', () => {
  assert.equal(Dates.firstTaxReturnDeadline('2026-04-01'), '2027-03-15');
  assert.equal(Dates.firstTaxReturnDeadline('2024-06-01'), '2025-03-17');
  assert.equal(Dates.firstTaxReturnDeadline('2025-12-31'), '2026-03-16');
});

test('社会保険: 国保・年金は退職日 +14日、任意継続は退職日 +20日', () => {
  assert.equal(Dates.socialInsuranceSwitchDeadline('2026-03-31'), '2026-04-14');
  assert.equal(Dates.voluntaryContinuationDeadline('2026-03-31'), '2026-04-20');
  assert.equal(Dates.socialInsuranceSwitchDeadline('2026-12-25'), '2027-01-08');
  assert.equal(Dates.voluntaryContinuationDeadline('2026-12-25'), '2027-01-14');
});

test('社会保険: 期限が土日でも繰り下げない', () => {
  assert.equal(Dates.socialInsuranceSwitchDeadline('2026-03-28'), '2026-04-11'); // 土のまま
  assert.equal(Dates.socialInsuranceSwitchDeadline('2026-03-29'), '2026-04-12'); // 日のまま
  assert.equal(Dates.voluntaryContinuationDeadline('2026-03-22'), '2026-04-11'); // 土のまま
  assert.equal(Dates.voluntaryContinuationDeadline('2026-03-23'), '2026-04-12'); // 日のまま
});

test('deadlineStatus: 余裕あり／期限間近（今日を含む）／超過', () => {
  const today = '2026-12-02';
  assert.deepEqual(Dates.deadlineStatus('2026-12-02', today), { kind: 'near', remaining: 0 });
  assert.deepEqual(Dates.deadlineStatus('2026-12-03', today), { kind: 'near', remaining: 1 });
  assert.equal(Dates.deadlineStatus(Dates.addDays(today, Dates.NEAR_DEADLINE_DAYS), today).kind, 'near');
  assert.equal(Dates.deadlineStatus(Dates.addDays(today, Dates.NEAR_DEADLINE_DAYS + 1), today).kind, 'ok');
  assert.deepEqual(Dates.deadlineStatus('2026-12-01', today), { kind: 'overdue', remaining: -1 });
  assert.equal(Dates.deadlineStatus('2027-01-01', today).remaining, 30);
});

test('仕様 決定事項（2026-12-02・修正第2ラウンド）3: 期限間近は残り7日以内（7日前は間近、8日前は余裕あり）で確定', () => {
  const today = '2026-12-02';
  assert.equal(Dates.NEAR_DEADLINE_DAYS, 7);
  assert.deepEqual(Dates.deadlineStatus('2026-12-09', today), { kind: 'near', remaining: 7 });
  assert.deepEqual(Dates.deadlineStatus('2026-12-10', today), { kind: 'ok', remaining: 8 });
});

test('todayIsoDate: ローカル日付を YYYY-MM-DD で返す', () => {
  assert.equal(Dates.todayIsoDate(new Date(2026, 11, 2, 23, 59)), '2026-12-02');
  assert.equal(Dates.todayIsoDate(new Date(2027, 0, 1, 0, 0)), '2027-01-01');
});

test('受け付ける年の範囲の端でも、期限の計算結果が正しい日付になる', () => {
  // js/state.js の MIN_YEAR / MAX_YEAR の端。翌年への繰り越しで 5桁の年にならないこと
  assert.equal(Dates.firstTaxReturnDeadline('9998-12-31'), '9999-03-15'); // 月
  assert.equal(Dates.blueReturnDeadline('9998-12-31'), '9999-03-01'); // 2/28 日 → 3/1 月
  assert.equal(Dates.openingNoticeDeadline('1900-01-01'), '1900-02-01');
  assert.equal(Dates.openingNoticeDeadline('9998-12-31'), '9999-03-15');
});
