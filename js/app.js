/*
 * 画面の描画と、localStorage への状態の読み書き。
 * 期限の計算は js/dates.js、状態の形と検証は js/state.js、日付・状態の表記は js/format.js、
 * 手続きごとの文言は js/procedures.js が担う。ここにはカード共通の見出しなど画面の枠の文言だけを置く。
 */
(function () {
  'use strict';

  var Dates = window.DeadlineDates;
  var SavedState = window.SavedState;
  var Format = window.DeadlineFormat;
  var Procedures = window.ProcedureData;

  var STORAGE_KEY = 'freelance-procedure-checker:v1';
  var SECTION_HEADINGS = {
    office: '提出先・窓口',
    checks: '確認すべきこと',
    points: 'ポイント',
    solutions: 'つまずいたときの解決策',
    links: '公式情報'
  };

  var KNOWN_IDS = Procedures.PROCEDURES.map(function (procedure) {
    return procedure.id;
  });
  var listContainer = document.getElementById('procedure-list');
  var state = loadState();
  var renderedToday = '';

  // loadState / saveState: localStorage が使えない環境（一部ブラウザのプライベートモード等）でも、
  // 保存できないだけで画面は動かすため、例外は握りつぶす。
  function loadState() {
    try {
      return SavedState.parseState(
        window.localStorage.getItem(STORAGE_KEY),
        KNOWN_IDS,
        Procedures.NOT_APPLICABLE_ELIGIBLE_IDS
      );
    } catch (e) {
      return SavedState.emptyState();
    }
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // 上記のとおり、保存できなくても表示は続ける
    }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function dateInput(basis) {
    return document.getElementById(basis + '-date');
  }

  /** 入力欄のラベル文言（index.html が正本）。見つからなくても描画は止めない。 */
  function dateInputLabel(basis) {
    var label = document.querySelector('label[for="' + basis + '-date"]');
    return label ? label.textContent : '予定日';
  }

  function appendSection(parent, heading, content) {
    parent.appendChild(el('h4', 'card__subheading', heading));
    parent.appendChild(content);
  }

  function appendTextList(parent, heading, items) {
    if (!items || items.length === 0) return;
    var list = el('ul', 'card__list');
    items.forEach(function (item) {
      list.appendChild(el('li', null, item));
    });
    appendSection(parent, heading, list);
  }

  function externalLink(text, url) {
    var anchor = el('a', null, text);
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }

  /**
   * 公式リンクの1行「サイト名（「手続き名」…）」。
   * siteUrl … サイト名のリンク先 / links … js/procedures.js の officialLink の戻り値の配列
   * linkTopics … true なら、url を持つ手続き名をそのページへリンクする
   */
  function renderOfficialLinkItem(siteKey, siteUrl, links, linkTopics) {
    var item = el('li');
    item.appendChild(externalLink(Procedures.OFFICIAL_SITES[siteKey].name, siteUrl));
    item.appendChild(document.createTextNode('（'));
    links.forEach(function (link) {
      var topic = linkTopics && link.url ? externalLink(link.topic, link.url) : document.createTextNode(link.topic);
      item.appendChild(document.createTextNode('「'));
      item.appendChild(topic);
      item.appendChild(document.createTextNode('」'));
    });
    item.appendChild(document.createTextNode('）'));
    return item;
  }

  /** カード内: サイト名を手続きのページ（無ければトップページ）へリンクする。 */
  function renderCardLink(link) {
    var siteUrl = link.url || Procedures.OFFICIAL_SITES[link.siteKey].url;
    return renderOfficialLinkItem(link.siteKey, siteUrl, [link], false);
  }

  /** ページ下部の公式リンク集: サイト名はトップページへ、手続き名をそれぞれのページへリンクする。 */
  function renderSiteLinkGroup(group) {
    var siteUrl = Procedures.OFFICIAL_SITES[group.siteKey].url;
    return renderOfficialLinkItem(group.siteKey, siteUrl, group.links, true);
  }

  function renderDeadline(deadline, display) {
    var box = el('div', 'card__deadline');
    box.appendChild(el('p', 'card__rule', '期限: ' + deadline.rule));

    // 対象外は起点の日付が未入力でも表示があり、そのときは期限日が無い（js/format.js の deadlineDisplay）
    if (display) {
      var row = el('p', 'card__date-row');
      if (display.date) row.appendChild(el('span', 'card__date', Format.formatJapaneseDate(display.date)));
      row.appendChild(el('span', 'badge badge--' + display.kind, display.label));
      box.appendChild(row);
    }
    if (deadline.calculate && !(display && display.date)) {
      box.appendChild(
        el('p', 'card__pending', dateInputLabel(deadline.basis) + 'を入力すると期限日と残り日数を表示します。')
      );
    }
    return box;
  }

  /** state.done / state.notApplicable の形（{ [手続きid]: true }）の値を設定・解除する。 */
  function setFlag(flags, id, on) {
    if (on) flags[id] = true;
    else delete flags[id];
  }

  /**
   * 状態を変えたあとに保存して描き直す。render() で DOM を作り直すため、操作した部品へフォーカスを戻す。
   * 前提: その部品は描き直したあとも必ず存在する（条件付きで出す部品から呼ぶときは null を考慮すること）。
   */
  function saveAndRender(focusElementId) {
    saveState();
    render();
    document.getElementById(focusElementId).focus();
  }

  /** カード内の部品の id（例: 'done-opening-notice'）。 */
  function cardElementId(prefix, procedure) {
    return prefix + '-' + procedure.id;
  }

  function renderDoneCheckbox(procedure, isDone) {
    var checkboxId = cardElementId('done', procedure);
    var label = el('label', 'card__check');
    label.htmlFor = checkboxId;

    var checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.id = checkboxId;
    checkbox.checked = isDone;
    checkbox.addEventListener('change', function () {
      setFlag(state.done, procedure.id, checkbox.checked);
      saveAndRender(checkboxId);
    });

    var title = el('span', 'card__title', procedure.name);
    title.id = cardElementId('title', procedure);
    label.appendChild(checkbox);
    label.appendChild(title);
    return label;
  }

  /** 「対象外」の設定・解除ボタン。「済」のチェックとは別の状態（state.notApplicable）を切り替える。 */
  function renderNotApplicableToggle(procedure, isNotApplicable) {
    var buttonId = cardElementId('not-applicable', procedure);
    var button = el('button', 'button-secondary card__not-applicable-toggle', isNotApplicable ? '対象外を解除' : '対象外にする');
    button.type = 'button';
    button.id = buttonId;
    // 読み上げでどの手続きのボタンか分かるよう、カードの名称と結び付ける
    button.setAttribute('aria-describedby', cardElementId('title', procedure));
    button.addEventListener('click', function () {
      setFlag(state.notApplicable, procedure.id, !state.notApplicable[procedure.id]);
      saveAndRender(buttonId);
    });
    return button;
  }

  function renderCardHeader(procedure, display, isDone, isNotApplicable) {
    var header = el('div', 'card__header');
    header.appendChild(renderDoneCheckbox(procedure, isDone));
    if (procedure.formalName) header.appendChild(el('p', 'card__formal-name', procedure.formalName));
    if (procedure.deadline) header.appendChild(renderDeadline(procedure.deadline, display));
    if (procedure.canMarkNotApplicable) header.appendChild(renderNotApplicableToggle(procedure, isNotApplicable));
    return header;
  }

  function renderCardBody(procedure) {
    var body = el('div', 'card__body');
    if (procedure.office) appendSection(body, SECTION_HEADINGS.office, el('p', null, procedure.office));
    appendTextList(body, SECTION_HEADINGS.checks, procedure.checks);
    appendTextList(body, SECTION_HEADINGS.points, procedure.points);
    appendTextList(body, SECTION_HEADINGS.solutions, procedure.solutions);

    if (procedure.links && procedure.links.length > 0) {
      var links = el('ul', 'card__list');
      procedure.links.forEach(function (link) {
        links.appendChild(renderCardLink(link));
      });
      appendSection(body, SECTION_HEADINGS.links, links);
    }
    return body;
  }

  function renderCard(procedure, today) {
    var isDone = !!state.done[procedure.id];
    var isNotApplicable = !!state.notApplicable[procedure.id];
    var display = Format.deadlineDisplay(procedure, state, today);
    var card = el('article', 'card');
    // 期限表示がある手続きは状態の色帯（対象外は色帯なし）。
    // 済は期限表示の有無や対象外にかかわらず付け、チェックの操作が見た目に必ず表れるようにする
    if (display) card.classList.add('card--' + display.kind);
    if (isDone) card.classList.add('card--done');
    card.appendChild(renderCardHeader(procedure, display, isDone, isNotApplicable));
    card.appendChild(renderCardBody(procedure));
    return card;
  }

  /**
   * 区分の注意文（js/procedures.js の categoryWarning）を、カード一覧の後ろに出す。
   * 後ろに置くのは、出し消しで対象外のボタンの位置をずらさないため。
   * 押したボタンから離れた位置に出ることもあるので、注意文の対象の手続き（国保・任意継続）の
   * 対象外ボタンの説明にも結び付け、再描画でフォーカスがボタンに戻ったときに読み上げられるようにする。
   */
  function appendCategoryWarning(section, category) {
    var warning = Procedures.categoryWarning(category.id, state.notApplicable);
    if (!warning) return;
    var warningElement = el('p', 'category__warning', warning);
    warningElement.id = 'warning-' + category.id;
    section.appendChild(warningElement);
    var targetIds = Procedures.HEALTH_INSURANCE_CHOICE.procedureIds;
    Procedures.PROCEDURES.filter(function (procedure) {
      return targetIds.indexOf(procedure.id) !== -1;
    }).forEach(function (procedure) {
      var button = section.querySelector('#' + cardElementId('not-applicable', procedure));
      if (button) addDescribedBy(button, warningElement.id);
    });
  }

  /** aria-describedby に id を足す（既にある説明は残す）。 */
  function addDescribedBy(element, id) {
    var current = element.getAttribute('aria-describedby');
    element.setAttribute('aria-describedby', current ? current + ' ' + id : id);
  }

  function render() {
    var today = Dates.todayIsoDate();
    renderedToday = today;
    listContainer.textContent = '';

    Procedures.CATEGORIES.forEach(function (category) {
      var section = el('section', 'category');
      section.setAttribute('aria-label', category.name);
      section.appendChild(el('h2', 'category__title', category.name));
      if (category.note) section.appendChild(el('p', 'category__note', category.note));

      var cards = el('div', 'cards');
      Procedures.PROCEDURES.filter(function (procedure) {
        return procedure.category === category.id;
      }).forEach(function (procedure) {
        cards.appendChild(renderCard(procedure, today));
      });
      section.appendChild(cards);
      appendCategoryWarning(section, category);
      listContainer.appendChild(section);
    });

    document.getElementById('today-line').textContent = '今日: ' + Format.formatJapaneseDate(today);
  }

  function renderLegend() {
    var legend = document.getElementById('legend');
    Object.keys(Format.STATUS_LABELS).forEach(function (kind) {
      var text = Format.STATUS_LABELS[kind];
      if (kind === 'near') text += '（' + Dates.NEAR_DEADLINE_DAYS + '日以内）';
      legend.appendChild(el('span', 'badge badge--' + kind, text));
    });
  }

  function renderOfficialLinkIndex() {
    var list = document.getElementById('official-link-list');
    Procedures.linksBySite().forEach(function (group) {
      list.appendChild(renderSiteLinkGroup(group));
    });
  }

  function forEachDateInput(callback) {
    Object.keys(SavedState.DATE_KEYS).forEach(function (basis) {
      callback(dateInput(basis), SavedState.DATE_KEYS[basis]);
    });
  }

  /** 状態を入力欄に反映する。keepFocused なら、入力中の欄は上書きしない。 */
  function syncInputsFromState(keepFocused) {
    forEachDateInput(function (input, stateKey) {
      if (keepFocused && input === document.activeElement) return;
      input.value = state[stateKey];
    });
  }

  forEachDateInput(function (input, stateKey) {
    input.addEventListener('change', function () {
      // 受け付けない値（年を打ち込む途中の "0202-..." など）は未入力として扱う。
      // 入力欄へは書き戻さない（書き戻すと年をキー入力で直している途中に欄が消えるため）。
      state[stateKey] = SavedState.validIsoDateOrEmpty(input.value);
      saveState();
      render();
    });
  });

  document.getElementById('reset-button').addEventListener('click', function () {
    if (!window.confirm('入力した日付とチェック状態をすべて消します。よろしいですか？')) return;
    state = SavedState.emptyState();
    syncInputsFromState();
    saveState();
    render();
  });

  // 別のタブで保存された内容に追従する（古いタブの状態で上書きしないため）
  window.addEventListener('storage', function (event) {
    // key が null なのは別タブで localStorage.clear() された場合
    if (event.key !== null && event.key !== STORAGE_KEY) return;
    state = loadState();
    syncInputsFromState(true);
    render();
  });

  // 開いたまま日付が変わっても残り日数が古くならないようにする。
  // 日付が変わっていなければ描き直さない（DOM を作り直すとフォーカス位置が失われるため）。
  function renderIfDayChanged() {
    if (Dates.todayIsoDate() !== renderedToday) render();
  }

  function scheduleMidnightRefresh() {
    var now = new Date();
    var nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    window.setTimeout(function () {
      renderIfDayChanged();
      scheduleMidnightRefresh();
    }, nextMidnight - now + 1000);
  }

  // スリープ復帰などでタイマーが遅れる場合に備え、画面に戻ったときにも確認する
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') renderIfDayChanged();
  });
  window.addEventListener('focus', renderIfDayChanged);

  syncInputsFromState();
  renderLegend();
  renderOfficialLinkIndex();
  render();
  scheduleMidnightRefresh();
})();
