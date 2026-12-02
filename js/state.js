/*
 * 画面状態の形と、保存済み JSON 文字列からの復元・検証（DOM・localStorage 非依存）。
 * localStorage への読み書きそのものは js/app.js が行う。
 * 公開方式は js/dates.js と同じ（ブラウザ: グローバル `SavedState` / Node: module.exports）。
 *
 * 状態の形:
 *   {
 *     retirementDate: 'YYYY-MM-DD' | '',
 *     openingDate: 'YYYY-MM-DD' | '',
 *     done: { [手続きid]: true },          … 「済」にチェックした手続き
 *     notApplicable: { [手続きid]: true }  … 「対象外」に設定した手続き（done とは独立に保存する）
 *   }
 * notApplicable を持たない古い保存データは、対象外なしとして読み込む（保存キーは据え置き）。
 * 既知の制約: 更新前の版を開いたままのタブが保存すると、notApplicable は消える（古い版は知らないキーを捨てるため）。
 * 消えても対象外が解除されて期限の色分けが戻るだけで、期限を見落とす方向には壊れないため許容している。
 */
(function (root) {
  'use strict';

  var inNode = typeof module !== 'undefined' && module.exports;
  var Dates = inNode ? require('./dates.js') : root.DeadlineDates;

  /**
   * 期限計算の起点（js/procedures.js の deadline.basis）→ 状態のキー。
   * 起点を増やすときはここに足し、index.html に id="<起点>-date" の入力欄を置く。
   */
  var DATE_KEYS = {
    retirement: 'retirementDate',
    opening: 'openingDate'
  };

  /**
   * 受け付ける年の範囲。期限は入力日から最長で翌年 3月 までなので、計算結果も 4桁の年に収まる。
   * index.html の入力欄の min / max もこの範囲にそろえる。
   */
  var MIN_YEAR = 1900;
  var MAX_YEAR = 9998;

  function emptyState() {
    var state = { done: {}, notApplicable: {} };
    Object.keys(DATE_KEYS).forEach(function (basis) {
      state[DATE_KEYS[basis]] = '';
    });
    return state;
  }

  /** 受け付ける範囲の正しい "YYYY-MM-DD" ならそのまま、それ以外は空文字。 */
  function validIsoDateOrEmpty(value) {
    var date = Dates.parseIsoDate(value);
    if (!date) return '';
    var year = date.getUTCFullYear();
    return year >= MIN_YEAR && year <= MAX_YEAR ? value : '';
  }

  /**
   * { [手続きid]: true } の形の保存値から、allowedIds に含まれ値が true のものだけを残す
   * （古い id や壊れた値を持ち越さない）。allowedIds が配列でなければ何も残さない
   * （例外にすると、呼び出し側が復元失敗として空の状態を保存し、日付や済まで消えるため）。
   */
  function normalizeIdFlags(flags, allowedIds) {
    var result = {};
    if (!Array.isArray(allowedIds)) return result;
    if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return result;
    allowedIds.forEach(function (id) {
      if (flags[id] === true) result[id] = true;
    });
    return result;
  }

  /**
   * 保存された JSON 文字列から状態を復元する。壊れていれば空の状態。
   * knownIds … 全手続きの id / notApplicableEligibleIds … 「対象外」に設定できる手続きの id
   * （どちらも js/procedures.js から作る）
   */
  function parseState(json, knownIds, notApplicableEligibleIds) {
    var saved;
    try {
      saved = JSON.parse(json);
    } catch (e) {
      return emptyState();
    }
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return emptyState();

    var state = emptyState();
    Object.keys(DATE_KEYS).forEach(function (basis) {
      var key = DATE_KEYS[basis];
      state[key] = validIsoDateOrEmpty(saved[key]);
    });
    state.done = normalizeIdFlags(saved.done, knownIds);
    state.notApplicable = normalizeIdFlags(saved.notApplicable, notApplicableEligibleIds);
    return state;
  }

  var api = {
    DATE_KEYS: DATE_KEYS,
    MIN_YEAR: MIN_YEAR,
    MAX_YEAR: MAX_YEAR,
    emptyState: emptyState,
    validIsoDateOrEmpty: validIsoDateOrEmpty,
    parseState: parseState
  };

  if (inNode) {
    module.exports = api;
  } else {
    root.SavedState = api;
  }
})(this);
