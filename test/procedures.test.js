// 手続きデータ（js/procedures.js）と、仕様 で必須の掲載文言のテスト。実行: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Dates = require('../js/dates.js');
const SavedState = require('../js/state.js');
const {
  OFFICIAL_SITES,
  CATEGORIES,
  PROCEDURES,
  NOT_APPLICABLE_ELIGIBLE_IDS,
  HEALTH_INSURANCE_CHOICE,
  categoryWarning,
  linksBySite
} = require('../js/procedures.js');

function procedureById(id) {
  return PROCEDURES.find((procedure) => procedure.id === id);
}

const INDEX_HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

const PROCEDURE_COUNT = 12; // 仕様「手続きデータ」の 1〜12
const OFFICIAL_DOMAIN = /^https:\/\/([a-z0-9-]+\.)*(nta\.go\.jp|nenkin\.go\.jp|mhlw\.go\.jp|soumu\.go\.jp|kyoukaikenpo\.or\.jp)\//;

test('手続きデータ: 仕様 の 12 手続きが、一意な id と既知の区分で揃っている', () => {
  const categoryIds = new Set(CATEGORIES.map((category) => category.id));
  const ids = PROCEDURES.map((procedure) => procedure.id);
  assert.equal(PROCEDURES.length, PROCEDURE_COUNT);
  assert.equal(new Set(ids).size, ids.length, 'id が重複している');
  for (const procedure of PROCEDURES) {
    assert.ok(categoryIds.has(procedure.category), `未知の区分: ${procedure.category}`);
    assert.ok(procedure.name && procedure.checks.length > 0, `${procedure.id} に名称か確認事項がない`);
  }
});

test('手続きデータ: 各手続きが 仕様 どおりの期限計算に結び付いている', () => {
  const expected = {
    'opening-notice': ['opening', Dates.openingNoticeDeadline],
    'blue-return': ['opening', Dates.blueReturnDeadline],
    'first-tax-return': ['opening', Dates.firstTaxReturnDeadline],
    'national-pension': ['retirement', Dates.socialInsuranceSwitchDeadline],
    'national-health-insurance': ['retirement', Dates.socialInsuranceSwitchDeadline],
    'voluntary-continuation': ['retirement', Dates.voluntaryContinuationDeadline]
  };
  for (const procedure of PROCEDURES) {
    const deadline = procedure.deadline || {};
    if (expected[procedure.id]) {
      const [basis, calculate] = expected[procedure.id];
      assert.equal(deadline.basis, basis, `${procedure.id} の起点`);
      assert.equal(deadline.calculate, calculate, `${procedure.id} の計算関数`);
      assert.ok(SavedState.DATE_KEYS[deadline.basis], `${procedure.id} の起点が DATE_KEYS にない`);
    } else {
      assert.equal(deadline.calculate, undefined, `${procedure.id} は期限の計算対象外のはず`);
    }
  }
});

test('公式リンク: すべて公式ドメインの https で、存在するサイトを参照している', () => {
  for (const site of Object.values(OFFICIAL_SITES)) {
    assert.match(site.url, OFFICIAL_DOMAIN, site.url);
  }
  for (const procedure of PROCEDURES) {
    for (const link of procedure.links || []) {
      const site = OFFICIAL_SITES[link.siteKey];
      assert.ok(site, `${procedure.id} のリンク先が未定義: ${link.siteKey}`);
      if (link.url) {
        assert.match(link.url, OFFICIAL_DOMAIN, link.url);
        assert.ok(link.url.startsWith(site.url), `${procedure.id} の URL が ${site.name} のものでない: ${link.url}`);
      }
    }
  }
});

test('公式リンク: 同じサイトの同じ手続き名は同じ URL を持つ（リンク集は手続き名でまとめるため）', () => {
  const urlByTopic = new Map();
  for (const procedure of PROCEDURES) {
    for (const link of procedure.links || []) {
      const key = `${link.siteKey}:${link.topic}`;
      if (urlByTopic.has(key)) assert.equal(link.url, urlByTopic.get(key), `${key} の URL が食い違う`);
      else urlByTopic.set(key, link.url);
    }
  }
});

test('公式リンク: 仕様 決定事項（2026-12-02・修正第2ラウンド）4 の手続きページへリンクする（それ以外はトップページ）', () => {
  const expected = {
    'opening-notice': ['nta', 'https://www.nta.go.jp/taxes/tetsuzuki/shinsei/annai/shinkoku/annai/04.htm'],
    'blue-return': ['nta', 'https://www.nta.go.jp/taxes/tetsuzuki/shinsei/annai/shinkoku/annai/09.htm'],
    'national-pension': ['nenkin', 'https://www.nenkin.go.jp/service/kokunen/kanyu/20140710-03.html']
  };
  const deepLinks = PROCEDURES.flatMap((procedure) =>
    (procedure.links || []).filter((link) => link.url).map((link) => [procedure.id, [link.siteKey, link.url]])
  );
  assert.deepEqual(Object.fromEntries(deepLinks), expected);
  assert.equal(deepLinks.length, Object.keys(expected).length, '同じ手続きに深いリンクが複数ある');
});

test('linksBySite: サイトごとに初出順でまとめ、手続き名の重複を除き、手続きページの URL を持ち越す', () => {
  const groups = linksBySite();
  const siteKeys = groups.map((group) => group.siteKey);
  assert.equal(new Set(siteKeys).size, siteKeys.length, 'サイトが重複している');
  assert.equal(siteKeys[0], 'nta');

  const nta = groups.find((group) => group.siteKey === 'nta');
  assert.deepEqual(
    nta.links.map((link) => link.topic),
    ['個人事業の開業届出・廃業届出等手続', '所得税の青色申告承認申請手続', '所得税の確定申告']
  );
  // カードとリンク集は同じリンク（同じ URL）を参照する
  assert.equal(nta.links[0], procedureById('opening-notice').links[0]);
  assert.equal(nta.links[1], procedureById('blue-return').links[0]);
  assert.equal(nta.links[2].url, undefined);

  const nenkin = groups.find((group) => group.siteKey === 'nenkin');
  assert.equal(nenkin.links[0], procedureById('national-pension').links[0]);
});

test('対象外: 設定できるのは国民健康保険への加入と健康保険の任意継続の2件だけで、どちらも期限を計算する', () => {
  assert.deepEqual(NOT_APPLICABLE_ELIGIBLE_IDS, ['national-health-insurance', 'voluntary-continuation']);
  for (const id of NOT_APPLICABLE_ELIGIBLE_IDS) {
    assert.equal(typeof procedureById(id).deadline.calculate, 'function', `${id} に期限計算がない`);
  }
});

test('仕様 決定事項（2026-12-02・修正第2ラウンド）1: 確定申告のポイントは年末調整を受けていない場合の条件付き文言', () => {
  assert.deepEqual(procedureById('first-tax-return').points, [
    '年末調整を受けていない場合は、給与分も含めて自分で申告する。'
  ]);
});

test('仕様 決定事項（2026-12-02・修正第3ラウンド）5: 開業届の期限ルールは新旧両方の開業を説明し、青色申告と一緒に出すよう勧める', () => {
  const procedure = procedureById('opening-notice');
  assert.equal(
    procedure.deadline.rule,
    '2026年1月以後の開業は、開業した年分の確定申告期限（翌年 3月15日）まで。' +
      '2025年以前の開業は開業日から 1か月以内（いずれも土日は翌月曜に繰り下げ）'
  );
  assert.equal(procedure.deadline.calculate, Dates.openingNoticeDeadline);
  // 説明文の境目の年は、計算に使う境界日（js/dates.js）とそろえる
  assert.equal(Dates.OPENING_NOTICE_TAX_RETURN_RULE_START.slice(5), '01-01', '説明文は年の境目（1月1日）を前提にしている');
  const ruleStartYear = Number(Dates.OPENING_NOTICE_TAX_RETURN_RULE_START.slice(0, 4));
  assert.ok(procedure.deadline.rule.startsWith(`${ruleStartYear}年1月以後の開業は`), '説明文と境界日が食い違う');
  assert.ok(procedure.deadline.rule.includes(`${ruleStartYear - 1}年以前の開業は`), '説明文と境界日が食い違う');

  const blueReturnPoints = procedure.points.filter((point) => point.includes('青色申告'));
  assert.equal(blueReturnPoints.length, 1, '青色申告に触れるポイントは1つに統合する');
  assert.match(blueReturnPoints[0], /開業から 2か月以内）は、開業届の期限の改正後も変わっていない/);
  assert.match(blueReturnPoints[0], /一緒に出すのが実務的/);
});

test('仕様 決定事項（2026-12-02・修正第3ラウンド）6: 国保と任意継続の組は、対象外にできる社会保険の2件で、注意文は両方対象外であることと被扶養者の例外に触れる', () => {
  const { categoryId, procedureIds, warning } = HEALTH_INSURANCE_CHOICE;
  assert.deepEqual(procedureIds, ['national-health-insurance', 'voluntary-continuation']);
  assert.equal(categoryId, 'social');
  for (const id of procedureIds) {
    assert.equal(procedureById(id).category, categoryId, `${id} が注意文の区分にない`);
    assert.ok(NOT_APPLICABLE_ELIGIBLE_IDS.includes(id), `${id} は対象外に設定できない`);
  }
  assert.match(warning, /両方が対象外になっています/);
  assert.match(warning, /被扶養者になる場合などを除き、通常はどちらか一方への加入が必要です/);
});

test('仕様 決定事項（2026-12-02・修正第3ラウンド）6: 注意文は両方が対象外のときだけ社会保険の区分に出す', () => {
  const { procedureIds, warning } = HEALTH_INSURANCE_CHOICE;
  const [healthInsurance, voluntaryContinuation] = procedureIds;
  const both = { [healthInsurance]: true, [voluntaryContinuation]: true };
  assert.equal(categoryWarning('social', both), warning, '両方対象外なら表示');
  assert.equal(categoryWarning('social', { [healthInsurance]: true }), null, '国保だけ対象外なら非表示');
  assert.equal(categoryWarning('social', { [voluntaryContinuation]: true }), null, '任意継続だけ対象外なら非表示');
  assert.equal(categoryWarning('social', {}), null, 'どちらも対象外でなければ非表示');
  for (const invalid of [undefined, null, 'x', []]) {
    assert.equal(categoryWarning('social', invalid), null, `想定外の値（${JSON.stringify(invalid)}）でも例外にしない`);
  }
  for (const category of CATEGORIES.filter((c) => c.id !== 'social')) {
    assert.equal(categoryWarning(category.id, both), null, `${category.id} の区分には出さない`);
  }

  // 両方対象外から片方を解除（画面と同じく state.notApplicable からキーを消す）したら非表示
  const state = SavedState.emptyState();
  Object.assign(state.notApplicable, both);
  assert.equal(categoryWarning('social', state.notApplicable), warning);
  delete state.notApplicable[voluntaryContinuation];
  assert.equal(categoryWarning('social', state.notApplicable), null);
});

test('仕様 必須文言: 免責（上部・フッター）と祝日の注記', () => {
  const html = INDEX_HTML;
  const disclaimers = html.match(/<(aside|section)[^>]*class="disclaimer[^"]*"[\s\S]*?<\/\1>/g) || [];
  assert.equal(disclaimers.length, 2, '免責は上部とフッターの2か所');
  for (const block of disclaimers) {
    assert.match(block, /運営者は責任を負いません/);
  }

  const taxNote = CATEGORIES.find((category) => category.id === 'tax').note;
  assert.match(taxNote, /期限が祝日の場合も翌平日に繰り下がります/);
});
