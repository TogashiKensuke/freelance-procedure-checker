/*
 * 画面に出す日付・状態を組み立てる（DOM 非依存）。
 * 公開方式は js/dates.js と同じ（ブラウザ: グローバル `DeadlineFormat` / Node: module.exports）。
 */
(function (root) {
  'use strict';

  var inNode = typeof module !== 'undefined' && module.exports;
  var Dates = inNode ? require('./dates.js') : root.DeadlineDates;
  var SavedState = inNode ? require('./state.js') : root.SavedState;

  var WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

  /**
   * 状態（js/dates.js の deadlineStatus の kind と、済んだ手続きの 'done'、
   * 対象外に設定した手続きの 'not-applicable'）の表示名。凡例にも使う。
   */
  var STATUS_LABELS = {
    ok: '余裕あり',
    near: '期限間近',
    overdue: '期限超過',
    done: '済',
    'not-applicable': '対象外'
  };

  /** "2026-12-02" → "2026年12月2日（水）" */
  function formatJapaneseDate(isoDate) {
    var date = Dates.parseIsoDate(isoDate);
    return (
      date.getUTCFullYear() + '年' + (date.getUTCMonth() + 1) + '月' + date.getUTCDate() + '日' +
      '（' + WEEKDAYS[date.getUTCDay()] + '）'
    );
  }

  /** 残り日数を 仕様 の表記（「あと◯日」「今日が期限」「◯日超過」）にする。 */
  function remainingDaysLabel(remaining) {
    if (remaining < 0) return -remaining + '日超過';
    if (remaining === 0) return '今日が期限';
    return 'あと' + remaining + '日';
  }

  /** 手続きの期限日。期限を計算しない手続きや、起点の日付が未入力なら null。 */
  function deadlineDate(procedure, state) {
    var deadline = procedure.deadline;
    if (!deadline || !deadline.calculate) return null;
    var baseDate = state[SavedState.DATE_KEYS[deadline.basis]];
    return baseDate ? deadline.calculate(baseDate) : null;
  }

  /**
   * 手続きカード上部に出す期限日と状態。
   * 優先順: 対象外 → 済 → 期限の状態。
   * 対象外は状態色を付けず「対象外」のラベルにする。期限日は分かれば出す（対象外を解除して選び直す場合に、
   * 期限を見失わないため）。起点の日付が未入力でも対象外のラベルは返す（そのときの date は null）。
   * 対象外でなく、期限を計算しない手続きか起点の日付が未入力なら null。
   * state は js/state.js の emptyState / parseState が作った形（done・notApplicable を必ず持つ）。
   * 戻り値: { date: 'YYYY-MM-DD' | null, kind: STATUS_LABELS のキー, label: 表示文字列 }
   */
  function deadlineDisplay(procedure, state, today) {
    var date = deadlineDate(procedure, state);
    if (state.notApplicable[procedure.id]) {
      return { date: date, kind: 'not-applicable', label: STATUS_LABELS['not-applicable'] };
    }
    if (!date) return null;
    if (state.done[procedure.id]) return { date: date, kind: 'done', label: STATUS_LABELS.done };
    var status = Dates.deadlineStatus(date, today);
    return { date: date, kind: status.kind, label: remainingDaysLabel(status.remaining) };
  }

  var api = {
    STATUS_LABELS: STATUS_LABELS,
    formatJapaneseDate: formatJapaneseDate,
    remainingDaysLabel: remainingDaysLabel,
    deadlineDisplay: deadlineDisplay
  };

  if (inNode) {
    module.exports = api;
  } else {
    root.DeadlineFormat = api;
  }
})(this);
