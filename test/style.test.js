// 状態の表示・描画と css/style.css の整合のテスト。実行: node --test
// 簡易な解析のため、@media などの入れ子のブロックは外側を読み飛ばし、中のルールをトップレベルと同じに扱う。
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Format = require('../js/format.js');

const CSS = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
// js/app.js は DOM が要るため読み込めない。描画するクラス名と CSS の対応だけを文字列で確かめる
const APP_JS = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');

/** 入れ子を持たないルールを { selectors: [セレクタ, ...], body: 宣言部分（波括弧の中身） } の配列で返す。 */
function flatRules() {
  const rules = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = pattern.exec(CSS))) {
    if (match[1].includes('@')) continue;
    rules.push({ selectors: match[1].split(',').map((s) => s.trim()), body: match[2] });
  }
  return rules;
}

function withoutNot(selector) {
  return selector.replace(/:not\([^)]*\)/g, '');
}

/** className を（:not(...) の中ではなく）対象として持つセレクタを含むルール。 */
function rulesTargeting(className) {
  return flatRules().filter((rule) => rule.selectors.some((selector) => withoutNot(selector).includes(className)));
}

test('style.css: すべての状態（凡例に出るもの）にバッジの色がある', () => {
  for (const kind of Object.keys(Format.STATUS_LABELS)) {
    assert.ok(rulesTargeting(`.badge--${kind}`).length > 0, `.badge--${kind} がない`);
  }
});

test('style.css: 対象外のカードには状態の色（余裕あり・期限間近・期限超過）を使わない', () => {
  const rules = rulesTargeting('.card--not-applicable');
  assert.ok(rules.length > 0, '.card--not-applicable のスタイルがない');
  for (const { body } of rules) {
    assert.doesNotMatch(body, /--(ok|near|overdue)-/, `対象外のカードに状態色が使われている: ${body}`);
  }
});

// 注意文の出し消し・置き場所・読み上げの結び付けは README の手動確認で見る（js/app.js は DOM が要るため）
test('style.css: 区分の注意文のスタイルがあり、js/app.js が同じクラス名で描画している', () => {
  assert.ok(rulesTargeting('.category__warning').length > 0, '.category__warning のスタイルがない');
  assert.match(APP_JS, /'category__warning'/, 'js/app.js が .category__warning を描画していない');
});

test('style.css: 済のカードの淡色化は、対象外を兼ねるカードには付けない（解除ボタンを薄くしない）', () => {
  const doneFading = rulesTargeting('.card--done').filter((rule) => /opacity/.test(rule.body));
  assert.ok(doneFading.length > 0, '済のカードの淡色化がない');
  for (const rule of doneFading) {
    for (const selector of rule.selectors.filter((s) => withoutNot(s).includes('.card--done'))) {
      assert.match(selector, /:not\(\.card--not-applicable\)/, `対象外を除いていない: ${selector}`);
    }
  }
});
