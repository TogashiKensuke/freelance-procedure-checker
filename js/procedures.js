/*
 * 手続きデータ（各手続きの文言・期限ルール・公式リンク・区分ごとの注記）。画面共通の見出しなどは js/app.js と index.html。
 * 公開方式は js/dates.js と同じ（ブラウザ: グローバル `ProcedureData` / Node: module.exports）。
 *
 * 各手続きの deadline:
 *   rule      … 画面に出す期限ルールの説明（期限ルールの説明文の正本）
 *   basis     … 計算の起点となる入力（'retirement' = 退職予定日 / 'opening' = 開業予定日。js/state.js の DATE_KEYS）
 *   calculate … 起点の日付から期限日を返す関数（js/dates.js）
 * 期限を計算しない手続きは rule だけを持つ。SES 特有の確認項目は deadline 自体を持たない。
 *
 * canMarkNotApplicable: true … 利用者が「対象外」に設定できる手続き。どちらか一方を選ぶ手続きで、
 *   選ばなかった方を外せるようにするためのもの（仕様 決定事項（2026-12-02・修正第2ラウンド）2「対象外」状態の新設）。
 *   二者択一の組と、両方を対象外にしたときの注意文は末尾の HEALTH_INSURANCE_CHOICE / categoryWarning にある。
 *
 * 公式リンク: 仕様 に従い、実在を確認できた深い URL だけを officialLink の url に書く。
 * url の無いリンクは各公式サイトのトップページ＋手続き名の表記に留める。
 * カードとページ下部の公式リンク集は、どちらもここの links から作る（URL の正本はここだけ）。
 */
(function (root) {
  'use strict';

  var inNode = typeof module !== 'undefined' && module.exports;
  var Dates = inNode ? require('./dates.js') : root.DeadlineDates;

  var OFFICIAL_SITES = {
    nta: { name: '国税庁', url: 'https://www.nta.go.jp/' },
    etax: { name: 'e-Tax（国税電子申告・納税システム）', url: 'https://www.e-tax.nta.go.jp/' },
    nenkin: { name: '日本年金機構', url: 'https://www.nenkin.go.jp/' },
    mhlw: { name: '厚生労働省', url: 'https://www.mhlw.go.jp/' },
    kyoukaikenpo: { name: '全国健康保険協会（協会けんぽ）', url: 'https://www.kyoukaikenpo.or.jp/' },
    soumu: { name: '総務省', url: 'https://www.soumu.go.jp/' },
    hellowork: { name: 'ハローワーク インターネットサービス', url: 'https://www.hellowork.mhlw.go.jp/' }
  };

  /**
   * 公式サイトへのリンク。topic はそのサイトで探す手続き名・ページ名。
   * url は実在を確認できた手続きのページ（省略時はサイトのトップページへリンクする）。
   */
  function officialLink(siteKey, topic, url) {
    var link = { siteKey: siteKey, topic: topic };
    if (url) link.url = url;
    return link;
  }

  var CATEGORIES = [
    {
      id: 'tax',
      name: '税務署への手続き',
      note:
        '期限日が土日の場合は翌平日（月曜）に繰り下げて表示しています。期限が祝日の場合も翌平日に繰り下がります' +
        '（本ツールは祝日を判定していないため、祝日に当たる場合はご自身で読み替えてください）。'
    },
    { id: 'social', name: '社会保険の手続き' },
    { id: 'other', name: 'その他の確認' },
    { id: 'ses', name: 'SES・常駐エンジニア特有の確認', note: '期限の計算対象外のチェック項目です。' }
  ];

  var TAX_OFFICE = '納税地を所轄する税務署（e-Tax でも提出可）';

  /** 国民年金・国民健康保険で共通の期限。 */
  var SOCIAL_INSURANCE_SWITCH_DEADLINE = {
    rule: '退職日から 14日以内（退職日の翌日を1日目として14日目まで）',
    basis: 'retirement',
    calculate: Dates.socialInsuranceSwitchDeadline
  };

  var PROCEDURES = [
    {
      id: 'opening-notice',
      category: 'tax',
      name: '個人事業の開業届',
      formalName: '個人事業の開業・廃業等届出書',
      deadline: {
        rule:
          '2026年1月以後の開業は、開業した年分の確定申告期限（翌年 3月15日）まで。' +
          '2025年以前の開業は開業日から 1か月以内（いずれも土日は翌月曜に繰り下げ）',
        basis: 'opening',
        calculate: Dates.openingNoticeDeadline
      },
      office: TAX_OFFICE,
      checks: ['開業日', '屋号', '事業の内容', '事業所の所在地'],
      points: [
        '青色申告承認申請書の期限（原則、開業から 2か月以内）は、開業届の期限の改正後も変わっていない。' +
          '開業届も青色申告承認申請書と一緒に出すのが実務的（手間も一度で済む）。',
        '控えに収受印をもらうか、e-Tax の受信通知を保存しておくと、銀行口座の開設や契約の場面で開業の証明に使える。'
      ],
      solutions: ['期限を過ぎても届出自体は受理される。気づいた時点で速やかに提出する。'],
      links: [
        officialLink(
          'nta',
          '個人事業の開業届出・廃業届出等手続',
          'https://www.nta.go.jp/taxes/tetsuzuki/shinsei/annai/shinkoku/annai/04.htm'
        ),
        officialLink('etax', 'e-Tax での提出')
      ]
    },
    {
      id: 'blue-return',
      category: 'tax',
      name: '青色申告承認申請書',
      formalName: '所得税の青色申告承認申請書',
      deadline: {
        rule: '開業日から 2か月以内。1月1日〜1月15日 開業の場合は同年 3月15日（いずれも土日は翌月曜に繰り下げ）',
        basis: 'opening',
        calculate: Dates.blueReturnDeadline
      },
      office: TAX_OFFICE,
      checks: ['65 万円控除には複式簿記と e-Tax 申告（または電子帳簿保存）が要ること'],
      points: [
        '期限を過ぎるとその年は白色申告になる。',
        '開業届とセットで出すのが確実。'
      ],
      solutions: ['過ぎた場合は翌年分から適用されるよう、翌年 3月15日 までに改めて提出する。'],
      links: [
        officialLink(
          'nta',
          '所得税の青色申告承認申請手続',
          'https://www.nta.go.jp/taxes/tetsuzuki/shinsei/annai/shinkoku/annai/09.htm'
        )
      ]
    },
    {
      id: 'first-tax-return',
      category: 'tax',
      name: '開業した年の確定申告',
      deadline: {
        rule: '開業した年の翌年 3月15日（土日は翌月曜に繰り下げ）',
        basis: 'opening',
        calculate: Dates.firstTaxReturnDeadline
      },
      office: TAX_OFFICE,
      checks: [
        'その年の給与所得と事業所得を合算して申告すること',
        '退職した会社の源泉徴収票を保管しているか'
      ],
      points: ['年末調整を受けていない場合は、給与分も含めて自分で申告する。'],
      solutions: ['申告漏れに気づいたら期限後申告をする。延滞税・無申告加算税は早いほど軽くなる。'],
      links: [
        officialLink('nta', '所得税の確定申告'),
        officialLink('etax', 'e-Tax による確定申告')
      ]
    },
    {
      id: 'national-pension',
      category: 'social',
      name: '国民年金への切り替え',
      formalName: '国民年金 第1号被保険者への種別変更',
      deadline: SOCIAL_INSURANCE_SWITCH_DEADLINE,
      office: '住所地の市区町村（年金窓口）',
      checks: [
        '基礎年金番号（年金手帳または基礎年金番号通知書）',
        '退職日を証明する書類（資格喪失証明書・離職票など）'
      ],
      points: [
        '配偶者が第3号被保険者だった場合は、配偶者も同時に手続きが要る。',
        '保険料の免除・納付猶予の制度もある。'
      ],
      solutions: [
        '証明書類の発行が遅れている場合は、書類なしで相談できるか窓口に先に確認する。',
        '遅れても遡って加入できるが、未納期間を作らないよう早めに動く。'
      ],
      links: [
        officialLink(
          'nenkin',
          '国民年金の加入手続き（第1号被保険者）',
          'https://www.nenkin.go.jp/service/kokunen/kanyu/20140710-03.html'
        )
      ]
    },
    {
      id: 'national-health-insurance',
      category: 'social',
      name: '国民健康保険への加入',
      canMarkNotApplicable: true,
      deadline: SOCIAL_INSURANCE_SWITCH_DEADLINE,
      office: '住所地の市区町村',
      checks: ['健康保険の資格喪失証明書', '任意継続と保険料を比較したか'],
      points: [
        '保険料は前年の所得をもとに計算され、自治体ごとに異なる。',
        '加入が遅れると、保険料は資格喪失時まで遡って請求される。'
      ],
      solutions: ['任意継続のほうが安い場合がある。両方を試算してから決める（次の「健康保険の任意継続」参照）。'],
      links: [officialLink('mhlw', '国民健康保険（詳細はお住まいの市区町村の案内を確認）')]
    },
    {
      id: 'voluntary-continuation',
      category: 'social',
      name: '健康保険の任意継続',
      formalName: '任意継続被保険者の資格取得申出（加入するかどうかを選ぶもの）',
      canMarkNotApplicable: true,
      deadline: {
        rule: '退職日の翌日から 20日以内に申請（退職日の翌日を1日目として20日目まで。この期限を過ぎると選べなくなる）',
        basis: 'retirement',
        calculate: Dates.voluntaryContinuationDeadline
      },
      office: '全国健康保険協会（協会けんぽ）または加入していた健康保険組合',
      checks: [
        '退職前に継続して 2か月以上の被保険者期間があるか',
        '国民健康保険料との比較',
        '原則 2年間は継続すること'
      ],
      points: [
        '保険料は全額自己負担になるが、退職時の標準報酬月額が基準で上限があるため、国保より安くなることがある。',
        '扶養家族が多い場合は特に比較の価値がある。'
      ],
      solutions: [
        '20日の期限が国保の 14日より後ろにあるため、先に両方を試算し、国保を選ぶ場合でも 14日以内の加入手続きを忘れない。'
      ],
      links: [officialLink('kyoukaikenpo', '任意継続（健康保険組合の加入者は各組合の案内を確認）')]
    },
    {
      id: 'resident-tax',
      category: 'other',
      name: '住民税の納付方法',
      deadline: { rule: '計算対象外（納税通知書の納期に従う。年 4 回の納期が目安）' },
      office: '住所地の市区町村（税務窓口）',
      checks: [
        '最後の給与から残額が一括徴収されたか（給与明細で確認）',
        '普通徴収の納付書が届く時期（6月頃）'
      ],
      points: [
        '退職時期によって会社の徴収方法が変わる。',
        'フリー初年度は住民税の請求がまとまって来るため、資金を残しておく。'
      ],
      solutions: ['納付書が届かない場合は市区町村の税務窓口に確認する。'],
      links: [officialLink('soumu', '個人住民税')]
    },
    {
      id: 'employment-insurance',
      category: 'other',
      name: '雇用保険（失業給付）の扱い',
      deadline: { rule: '計算対象外（確認項目）' },
      office: 'ハローワーク',
      checks: [
        '開業すると原則として失業給付は受けられないこと',
        '給付を受けたい場合は、受給と開業の順番・時期をハローワークに確認してから動くこと'
      ],
      points: ['給付を受けたあとに開業する進め方もあるが、条件が細かい。'],
      solutions: ['判断に迷う場合は、開業届を出す前にハローワークへ相談する。'],
      links: [officialLink('hellowork', '雇用保険の基本手当（失業給付）')]
    },
    {
      id: 'ses-contract',
      category: 'ses',
      name: '現場との契約の確認',
      checks: [
        '退職後に誰と・どの形態（業務委託／入社）で契約するか',
        '引き抜き禁止条項の有無と対象範囲'
      ]
    },
    {
      id: 'ses-equipment',
      category: 'ses',
      name: '貸与 PC・機材の扱い',
      checks: ['返却か買い取りか', 'データの消去と返却の期限']
    },
    {
      id: 'ses-handover',
      category: 'ses',
      name: '引き継ぎの有無',
      checks: ['常駐の場合は引き継ぎが発生しないことが多いが、範囲を先に確認する']
    },
    {
      id: 'ses-loss-certificate',
      category: 'ses',
      name: '資格喪失証明書の受け取り',
      checks: [
        '健康保険・厚生年金の資格喪失証明書は国保と年金の手続きに必要になるため、会社からいつ・どう受け取るか先に決めておく'
      ]
    }
  ];

  /**
   * ページ下部の公式リンク集用に、全手続きのリンクをサイトごとにまとめる（手続き名の重複は除く）。
   * 戻り値: [{ siteKey, links: [officialLink の戻り値, ...] }, ...]（初出の順）
   */
  function linksBySite() {
    var groups = [];
    var groupByKey = {};
    PROCEDURES.forEach(function (procedure) {
      (procedure.links || []).forEach(function (link) {
        var group = groupByKey[link.siteKey];
        if (!group) {
          group = groupByKey[link.siteKey] = { siteKey: link.siteKey, links: [] };
          groups.push(group);
        }
        // 同じ手続き名は同じ URL を持つ前提（test/procedures.test.js で確認している）
        var alreadyListed = group.links.some(function (existing) {
          return existing.topic === link.topic;
        });
        if (!alreadyListed) group.links.push(link);
      });
    });
    return groups;
  }

  /** 「対象外」に設定できる手続きの id（js/state.js の parseState に渡す）。 */
  var NOT_APPLICABLE_ELIGIBLE_IDS = PROCEDURES.filter(function (procedure) {
    return procedure.canMarkNotApplicable;
  }).map(function (procedure) {
    return procedure.id;
  });

  /**
   * 国民健康保険と任意継続は、通常どちらか一方に加入するもの。両方を対象外にしたときだけ、
   * 社会保険の区分に注意文を出す（仕様 決定事項（2026-12-02・修正第3ラウンド）6）。
   */
  var HEALTH_INSURANCE_CHOICE = {
    categoryId: 'social',
    procedureIds: ['national-health-insurance', 'voluntary-continuation'],
    warning:
      '国民健康保険と任意継続の両方が対象外になっています。家族の健康保険の被扶養者になる場合などを除き、' +
      '通常はどちらか一方への加入が必要です。'
  };

  /**
   * 区分に出す、状態によって出し分ける注意文。無ければ null（置き場所は js/app.js の appendCategoryWarning）。
   * notApplicable … 画面状態の state.notApplicable（{ [手続きid]: true }。js/state.js）
   */
  function categoryWarning(categoryId, notApplicable) {
    if (categoryId !== HEALTH_INSURANCE_CHOICE.categoryId) return null;
    // 状態を作る js/state.js を経ずに単体で呼ばれても例外にしない（対象外なしとして扱う）
    if (!notApplicable || typeof notApplicable !== 'object') return null;
    var allNotApplicable = HEALTH_INSURANCE_CHOICE.procedureIds.every(function (id) {
      return notApplicable[id] === true;
    });
    return allNotApplicable ? HEALTH_INSURANCE_CHOICE.warning : null;
  }

  var api = {
    linksBySite: linksBySite,
    categoryWarning: categoryWarning,
    HEALTH_INSURANCE_CHOICE: HEALTH_INSURANCE_CHOICE,
    NOT_APPLICABLE_ELIGIBLE_IDS: NOT_APPLICABLE_ELIGIBLE_IDS,
    OFFICIAL_SITES: OFFICIAL_SITES,
    CATEGORIES: CATEGORIES,
    PROCEDURES: PROCEDURES
  };

  if (inNode) {
    module.exports = api;
  } else {
    root.ProcedureData = api;
  }
})(this);
