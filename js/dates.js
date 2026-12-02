/*
 * 日付計算ロジック（UI 非依存。表示用の文字列は js/format.js が組み立てる）。
 *
 * 日付はすべて "YYYY-MM-DD" 文字列でやり取りする。内部では UTC の Date を使い、
 * 実行環境のタイムゾーンや夏時間で日付がずれないようにしている。
 *
 * ブラウザではクラシックスクリプトとして読み込み（file:// でも動くよう ES Modules は使わない）、
 * グローバルの `DeadlineDates` に公開する。Node では module.exports で公開する。
 */
(function (root) {
  'use strict';

  var MS_PER_DAY = 24 * 60 * 60 * 1000;
  var SATURDAY = 6;
  var SUNDAY = 0;

  /**
   * 残り日数がこの日数以下（0 以上。今日が期限を含む）なら「期限間近」とみなす。
   * 仕様 決定事項（2026-12-02・修正第2ラウンド）3 で定めた値。凡例の日数表示もこの値から作る（js/app.js）。
   */
  var NEAR_DEADLINE_DAYS = 7;

  /** 所得税の確定申告期限・1月前半開業時の青色申告期限の月日（3月15日）。 */
  var TAX_FILING_DUE_MONTH = 3;
  var TAX_FILING_DUE_DAY = 15;
  /** 青色申告の特例が適用される 1月の最終日（1月1日〜この日に開業）。 */
  var EARLY_JANUARY_LAST_DAY = 15;
  /**
   * 開業届の期限が「開業した年分の確定申告期限」になる最初の開業日（この日以後の開業が対象）。
   * それより前の開業は開業日から 1か月以内。所得税法第229条の改正（令和8年1月1日施行）による。
   */
  var OPENING_NOTICE_TAX_RETURN_RULE_START = '2026-01-01';

  var SOCIAL_INSURANCE_SWITCH_DAYS = 14;
  var VOLUNTARY_CONTINUATION_DAYS = 20;

  var ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

  /** "YYYY-MM-DD" を UTC の Date に変換する。文字列以外や不正な日付（2月30日など）は null。 */
  function parseIsoDate(text) {
    if (typeof text !== 'string') return null;
    var match = ISO_DATE.exec(text);
    if (!match) return null;
    var year = Number(match[1]);
    var monthIndex = Number(match[2]) - 1;
    var day = Number(match[3]);
    var date = new Date(Date.UTC(year, monthIndex, day));
    var roundTrips =
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === monthIndex &&
      date.getUTCDate() === day;
    return roundTrips ? date : null;
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  /** month は 1〜12。 */
  function formatYmd(year, month, day) {
    return year + '-' + pad2(month) + '-' + pad2(day);
  }

  function formatUtcDate(date) {
    return formatYmd(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }

  function requireDate(text) {
    var date = parseIsoDate(text);
    if (!date) throw new Error('日付の形式が不正です: ' + text);
    return date;
  }

  function daysInMonth(year, monthIndex) {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  }

  function addDays(isoDate, days) {
    var date = requireDate(isoDate);
    return formatUtcDate(new Date(date.getTime() + days * MS_PER_DAY));
  }

  /** 同日応答日で月を加算する。応答日が無い月（1/31 の 1か月後など）はその月の末日。 */
  function addMonths(isoDate, months) {
    var date = requireDate(isoDate);
    var totalMonths = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
    var year = Math.floor(totalMonths / 12);
    var monthIndex = totalMonths - year * 12;
    var day = Math.min(date.getUTCDate(), daysInMonth(year, monthIndex));
    return formatUtcDate(new Date(Date.UTC(year, monthIndex, day)));
  }

  /** 土日なら翌月曜に繰り下げる。祝日は判定しない（仕様 のスコープ外）。 */
  function shiftWeekendToMonday(isoDate) {
    var dayOfWeek = requireDate(isoDate).getUTCDay();
    if (dayOfWeek === SATURDAY) return addDays(isoDate, 2);
    if (dayOfWeek === SUNDAY) return addDays(isoDate, 1);
    return isoDate;
  }

  /** 暦日での差（to − from）。 */
  function daysBetween(fromIsoDate, toIsoDate) {
    return Math.round((requireDate(toIsoDate) - requireDate(fromIsoDate)) / MS_PER_DAY);
  }

  /** 実行環境のローカル日付で「今日」を返す。 */
  function todayIsoDate(now) {
    var date = now || new Date();
    return formatYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  /**
   * 期限日と今日から状態を求める。
   * kind: 'ok'（余裕あり）| 'near'（期限間近。今日が期限も含む）| 'overdue'（期限超過）
   * remaining: 残り日数（期限日 − 今日。超過なら負）
   */
  function deadlineStatus(deadlineIsoDate, todayIso) {
    var remaining = daysBetween(todayIso, deadlineIsoDate);
    var kind = remaining < 0 ? 'overdue' : remaining <= NEAR_DEADLINE_DAYS ? 'near' : 'ok';
    return { kind: kind, remaining: remaining };
  }

  // 手続きごとの期限。画面に出す説明文は js/procedures.js の deadline.rule / solutions にあるため、
  // ここの日数・月日を変えるときはそちらの文言も合わせて直す。
  // 青色申告の期限は、開業届の points（「青色申告と一緒に出す」理由）にも書いてある。

  /**
   * 改正後（OPENING_NOTICE_TAX_RETURN_RULE_START 以後の開業）の期限は確定申告の期限と同日になる。
   * 法律が確定申告期限を参照しているためで、バグではない。
   */
  function openingNoticeDeadline(openingDate) {
    var openedOnOrAfterRevision = daysBetween(OPENING_NOTICE_TAX_RETURN_RULE_START, openingDate) >= 0;
    if (openedOnOrAfterRevision) return firstTaxReturnDeadline(openingDate);
    return shiftWeekendToMonday(addMonths(openingDate, 1));
  }

  function blueReturnDeadline(openingDate) {
    var date = requireDate(openingDate);
    var openedInEarlyJanuary = date.getUTCMonth() === 0 && date.getUTCDate() <= EARLY_JANUARY_LAST_DAY;
    var deadline = openedInEarlyJanuary
      ? formatYmd(date.getUTCFullYear(), TAX_FILING_DUE_MONTH, TAX_FILING_DUE_DAY)
      : addMonths(openingDate, 2);
    return shiftWeekendToMonday(deadline);
  }

  /** 開業した年分の確定申告期限。2026年以後の開業届の期限としても使う（openingNoticeDeadline）。 */
  function firstTaxReturnDeadline(openingDate) {
    var nextYear = requireDate(openingDate).getUTCFullYear() + 1;
    return shiftWeekendToMonday(formatYmd(nextYear, TAX_FILING_DUE_MONTH, TAX_FILING_DUE_DAY));
  }

  // 社会保険の「◯日以内」は退職日の翌日（資格喪失日）を1日目として数えるため、退職日 + N日 になる。

  function socialInsuranceSwitchDeadline(retirementDate) {
    return addDays(retirementDate, SOCIAL_INSURANCE_SWITCH_DAYS);
  }

  function voluntaryContinuationDeadline(retirementDate) {
    return addDays(retirementDate, VOLUNTARY_CONTINUATION_DAYS);
  }

  var api = {
    NEAR_DEADLINE_DAYS: NEAR_DEADLINE_DAYS,
    OPENING_NOTICE_TAX_RETURN_RULE_START: OPENING_NOTICE_TAX_RETURN_RULE_START,
    parseIsoDate: parseIsoDate,
    addDays: addDays,
    addMonths: addMonths,
    shiftWeekendToMonday: shiftWeekendToMonday,
    daysBetween: daysBetween,
    todayIsoDate: todayIsoDate,
    deadlineStatus: deadlineStatus,
    openingNoticeDeadline: openingNoticeDeadline,
    blueReturnDeadline: blueReturnDeadline,
    firstTaxReturnDeadline: firstTaxReturnDeadline,
    socialInsuranceSwitchDeadline: socialInsuranceSwitchDeadline,
    voluntaryContinuationDeadline: voluntaryContinuationDeadline
  };

  var inNode = typeof module !== 'undefined' && module.exports;
  if (inNode) {
    module.exports = api;
  } else {
    root.DeadlineDates = api;
  }
})(this);
