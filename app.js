/*
 * 情報系 単語帳
 *   メニュー / 単語カード / 小テスト / 結果 の4画面を切り替えて使います。
 *   データ（data-it.js, data-en.js）はページ内に持ち、設定と「知ってた・知らなかった」の
 *   分類はブラウザの localStorage に保存します。サーバーやデータベースは使いません。
 */
{
  const $ = (id) => document.getElementById(id);
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------- 単語帳データ ----------

  const DECKS = {
    it: {
      name: "情報用語",
      items: IT_TERMS.map((t) => ({ id: t.term, term: t.term, sub: t.sub, tag: t.cat, mean: t.mean, ex: "", rel: t.rel || [], en: false }))
    },
    en: {
      name: "英単語",
      items: EN_WORDS.map((w) => ({ id: w.word, term: w.word, sub: "", tag: w.pos, mean: w.mean, ex: w.ex, rel: w.rel || [], en: true }))
    }
  };
  for (const d of Object.values(DECKS)) d.byId = new Map(d.items.map((i) => [i.id, i]));

  // ---------- 設定と分類の保存 ----------

  const KEY = "wordbook-v2";
  const OPTIONS = {
    deck: ["it", "en"],
    dir: ["tw", "mw"],
    filter: ["all", "unknown", "unmarked"],
    per: ["1", "2", "4", "6"],
    order: ["seq", "shuffle"],
    qcount: ["10", "20", "all"],
    time: ["0", "5", "10", "20"]
  };
  const settings = { deck: "it", dir: "tw", filter: "all", per: "1", order: "seq", qcount: "10", time: "10" };
  const marks = { it: {}, en: {} };

  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) {
    saved = {};
  }
  for (const k in OPTIONS) {
    const v = saved.settings ? String(saved.settings[k]) : "";
    if (OPTIONS[k].includes(v)) settings[k] = v;
  }
  for (const k in marks) {
    const m = saved.marks && saved.marks[k];
    if (!m || typeof m !== "object") continue;
    for (const id in m) {
      if (DECKS[k].byId.has(id) && (m[id] === "known" || m[id] === "unknown")) marks[k][id] = m[id];
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ settings, marks }));
    } catch (e) {
      // 保存できない環境でも、そのまま使えるようにする
    }
  }

  const deck = () => DECKS[settings.deck];
  const deckMarks = () => marks[settings.deck];

  function counts(k) {
    const m = marks[k];
    const total = DECKS[k].items.length;
    let known = 0;
    let unknown = 0;
    for (const i of DECKS[k].items) {
      if (m[i.id] === "known") known++;
      else if (m[i.id] === "unknown") unknown++;
    }
    return { total, known, unknown, unmarked: total - known - unknown };
  }

  // メニューの設定に合う単語（並びは元の順番）
  function basePool() {
    const m = deckMarks();
    const items = deck().items;
    if (settings.filter === "unknown") return items.filter((i) => m[i.id] === "unknown");
    if (settings.filter === "unmarked") return items.filter((i) => !m[i.id]);
    return items.slice();
  }

  // ---------- 画面の切り替え ----------

  const SCREENS = ["menu", "cards", "quiz", "result"];
  let current = "menu";
  const live = $("live");

  function showScreen(name) {
    for (const s of SCREENS) $(s).hidden = s !== name;
    current = name;
    document.body.dataset.screen = name;
    window.scrollTo(0, 0);
  }

  function clearHash() {
    if (!location.hash) return;
    try {
      history.replaceState(null, "", location.pathname + location.search);
    } catch (e) {
      location.replace("#");
    }
  }

  // メニューから学習を始めるときは履歴を1つ積み、ブラウザの「戻る」でメニューに戻れるようにする
  function enterScreen(name) {
    if (current === "menu") location.hash = name;
    else location.replace("#" + name);
    showScreen(name);
  }

  function goMenu() {
    stopTimer();
    showScreen("menu");
    clearHash();
    renderMenu();
  }

  window.addEventListener("hashchange", () => {
    if ((!location.hash || location.hash === "#") && current !== "menu") goMenu();
  });

  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-action='menu']")) goMenu();
  });

  // ---------- メニュー ----------

  const menuForm = $("menuForm");
  const resetBtn = $("resetMarks");
  let resetTimer = 0;

  function renderMenu() {
    for (const k in settings) {
      const input = menuForm.querySelector(`input[name="${k}"][value="${settings[k]}"]`);
      if (input) input.checked = true;
    }
    for (const k of Object.keys(DECKS)) {
      const c = counts(k);
      $("total-" + k).textContent = c.total;
      $("mk-" + k).style.width = (c.known / c.total) * 100 + "%";
      $("mu-" + k).style.width = (c.unknown / c.total) * 100 + "%";
      $("stat-" + k).textContent = `知ってた ${c.known} ・ 知らなかった ${c.unknown} ・ 未分類 ${c.unmarked}`;
    }
    const c = counts(settings.deck);
    $("cnt-all").textContent = c.total;
    $("cnt-unknown").textContent = c.unknown;
    $("cnt-unmarked").textContent = c.unmarked;

    const n = basePool().length;
    $("startCards").disabled = n === 0;
    $("startQuiz").disabled = n === 0;
    const msg = $("emptyMsg");
    msg.hidden = n > 0;
    if (n === 0) {
      msg.textContent = settings.filter === "unknown"
        ? "「知らなかった」に分類した単語はまだありません。「出題する単語」を変えてください。"
        : "未分類の単語はありません。「出題する単語」を変えてください。";
    }
    resetBtn.textContent = "この単語帳の分類をリセット";
    resetBtn.classList.remove("is-confirm");
  }

  menuForm.addEventListener("change", (e) => {
    const t = e.target;
    if (t.name in settings && OPTIONS[t.name].includes(t.value)) {
      settings[t.name] = t.value;
      save();
      renderMenu();
    }
  });
  menuForm.addEventListener("submit", (e) => e.preventDefault());

  // リセットは誤操作を防ぐため、2回押しで実行する
  resetBtn.addEventListener("click", () => {
    if (!resetBtn.classList.contains("is-confirm")) {
      resetBtn.classList.add("is-confirm");
      resetBtn.textContent = "本当にリセットする？（もう一度押す）";
      clearTimeout(resetTimer);
      resetTimer = setTimeout(renderMenu, 4000);
      return;
    }
    clearTimeout(resetTimer);
    marks[settings.deck] = {};
    save();
    renderMenu();
    live.textContent = deck().name + "の分類をリセットしました";
  });

  $("startCards").addEventListener("click", () => {
    const items = basePool();
    startCards(settings.order === "shuffle" ? shuffle(items) : items);
  });
  $("startQuiz").addEventListener("click", () => startQuiz(basePool()));

  // ---------- 単語カード ----------

  const grid = $("grid");
  const stage = $("stage");
  const prevBtn = $("prev");
  const nextBtn = $("next");
  const nextLbl = $("nextLbl");
  const judge = $("judge");
  const pageInfo = $("pageInfo");
  const controls = $("cardControls");
  const cs = { items: [], page: 0, per: 1, busy: false };

  function markHTML(m) {
    if (!m) return "";
    return m === "known"
      ? '<span class="mark known">○<span class="mk-text"> 知ってた</span></span>'
      : '<span class="mark unknown">×<span class="mk-text"> 知らなかった</span></span>';
  }

  function relHTML(it) {
    const d = deck();
    const list = it.rel
      .map((r) => {
        if (Array.isArray(r)) return { t: r[0], m: r[1] };
        const hit = d.byId.get(r);
        return hit ? { t: hit.term, m: hit.mean } : null;
      })
      .filter(Boolean);
    if (!list.length) return "";
    const lang = it.en ? ' lang="en"' : "";
    return `<div class="rel"><p class="rel-title">関連語</p><ul>${list
      .map((x) => `<li><b${lang}>${esc(x.t)}</b><span>${esc(x.m)}</span></li>`)
      .join("")}</ul></div>`;
  }

  function cardHTML(it) {
    const tw = settings.dir === "tw";
    const lang = it.en ? ' lang="en"' : "";
    const sub = it.sub ? `<p class="sub">${esc(it.sub)}</p>` : "";
    const front = tw
      ? `<p class="term"${lang}>${esc(it.term)}</p>${sub}`
      : `<p class="mean-big">${esc(it.mean)}</p>`;
    const head = tw ? `<p class="a-head"${lang}>${esc(it.term)}</p>` : `<p class="a-head">${esc(it.mean)}</p>`;
    const main = tw
      ? `<p class="a-main">${esc(it.mean)}</p>`
      : `<p class="a-main is-term"${lang}>${esc(it.term)}</p>${sub}`;
    const ex = it.ex ? `<p class="ex" lang="en">${esc(it.ex)}</p>` : "";
    return `<div class="card" role="button" tabindex="0" data-id="${esc(it.id)}">
  <div class="card-inner">
    <div class="face front">
      <span class="ring" aria-hidden="true"></span><span class="hole" aria-hidden="true"></span>
      <span class="chips">${markHTML(deckMarks()[it.id])}${tw ? `<span class="tag">${esc(it.tag)}</span>` : ""}</span>
      <div class="f-body">${front}</div>
      <p class="flip-hint"><span class="pc-only">クリックで裏返す</span><span class="touch-only">タップで裏返す</span></p>
    </div>
    <div class="face back" aria-hidden="true" inert>
      <span class="ring" aria-hidden="true"></span><span class="hole" aria-hidden="true"></span>
      <span class="chips"><span class="tag">${esc(it.tag)}</span></span>
      <div class="b-body">${head}${main}${ex}${relHTML(it)}</div>
      <div class="mini">
        <button type="button" class="mini-btn unknown" data-mark="unknown">知らない</button>
        <button type="button" class="mini-btn known" data-mark="known">知ってた</button>
      </div>
    </div>
  </div>
</div>`;
  }

  const pageCount = () => Math.ceil(cs.items.length / cs.per);

  function startCards(items) {
    cs.items = items;
    cs.page = 0;
    cs.per = Number(settings.per);
    cs.busy = false;
    $("cardsTitle").textContent = deck().name + "・単語カード";
    enterScreen("cards");
    renderCards(0);
  }

  function renderCards(direction) {
    const per = cs.per;
    const total = cs.items.length;
    const start = cs.page * per;
    const slice = cs.items.slice(start, start + per);
    const end = start + slice.length;
    const last = cs.page === pageCount() - 1;

    grid.className = "grid no-anim per-" + per;
    grid.innerHTML = slice.map(cardHTML).join("");
    void grid.offsetWidth;
    grid.classList.remove("no-anim");
    if (direction) grid.classList.add(direction > 0 ? "enter-next" : "enter-prev");

    stage.classList.toggle("is-single", per === 1);
    controls.classList.toggle("is-wide", per > 1);
    judge.hidden = per > 1;
    pageInfo.hidden = per === 1;
    pageInfo.textContent = `${cs.page + 1} / ${pageCount()} ページ`;

    $("cardsCount").textContent = per === 1 || slice.length === 1 ? `${start + 1} / ${total}` : `${start + 1}–${end} / ${total}`;
    $("cardsBar").style.width = (end / total) * 100 + "%";
    prevBtn.disabled = cs.page === 0;
    nextLbl.textContent = last ? "結果" : "次へ";
    nextLbl.classList.toggle("is-end", last);
    nextBtn.setAttribute("aria-label", last ? "結果を見る" : "次へ");
    $("markKnown").disabled = false;
    $("markUnknown").disabled = false;
  }

  function go(delta) {
    if (current !== "cards" || cs.busy) return;
    const target = cs.page + delta;
    if (target < 0) return;
    if (target >= pageCount()) {
      showCardResult();
      return;
    }
    cs.page = target;
    renderCards(delta);
    const first = cs.items[cs.page * cs.per];
    live.textContent = `${cs.page * cs.per + 1}枚目：${settings.dir === "tw" ? first.term : first.mean}`;
  }

  function flip(card) {
    if (!card) return;
    const on = !card.classList.contains("is-flipped");
    card.classList.toggle("is-flipped", on);
    const front = card.querySelector(".front");
    const back = card.querySelector(".back");
    front.setAttribute("aria-hidden", String(on));
    back.setAttribute("aria-hidden", String(!on));
    front.inert = on;
    back.inert = !on;
    if (on) {
      const it = deck().byId.get(card.dataset.id);
      live.textContent = settings.dir === "tw" ? `${it.term}：${it.mean}` : `答え：${it.term}`;
    }
  }

  function setMark(id, value) {
    deckMarks()[id] = value;
    save();
  }

  function refreshBadge(card) {
    const chips = card.querySelector(".front .chips");
    const old = chips.querySelector(".mark");
    if (old) old.remove();
    chips.insertAdjacentHTML("afterbegin", markHTML(deckMarks()[card.dataset.id]));
  }

  // 1枚表示：分類したら少し見せてから次のカードへ
  function judgeCurrent(value) {
    if (cs.per !== 1 || cs.busy) return;
    const card = grid.querySelector(".card");
    setMark(card.dataset.id, value);
    refreshBadge(card);
    live.textContent = value === "known" ? "知ってた に分類しました" : "知らなかった に分類しました";
    cs.busy = true;
    $("markKnown").disabled = true;
    $("markUnknown").disabled = true;
    setTimeout(() => {
      cs.busy = false;
      go(1);
    }, 260);
  }

  $("markKnown").addEventListener("click", () => judgeCurrent("known"));
  $("markUnknown").addEventListener("click", () => judgeCurrent("unknown"));
  prevBtn.addEventListener("click", () => go(-1));
  nextBtn.addEventListener("click", () => go(1));

  // カードのクリック（タップ）。スワイプ直後のクリックは無視する
  let swiped = false;
  grid.addEventListener("click", (e) => {
    if (swiped) {
      swiped = false;
      return;
    }
    const card = e.target.closest(".card");
    if (!card) return;
    const btn = e.target.closest(".mini-btn");
    if (btn) {
      // 複数枚表示：カードの裏面で分類し、表に戻す
      setMark(card.dataset.id, btn.dataset.mark);
      refreshBadge(card);
      flip(card);
      card.focus();
      return;
    }
    flip(card);
  });

  grid.addEventListener("keydown", (e) => {
    if ((e.key === " " || e.key === "Enter") && e.target.classList.contains("card")) {
      e.preventDefault();
      flip(e.target);
    }
  });

  // スマートフォン：左右のスワイプでページ移動
  let sx = 0;
  let sy = 0;
  let tracking = false;
  stage.addEventListener("touchstart", (e) => {
    swiped = false;
    tracking = e.touches.length === 1;
    if (tracking) {
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    }
  }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (!tracking) return;
    tracking = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx;
    const dy = t.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      swiped = true;
      go(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
  stage.addEventListener("touchcancel", () => {
    tracking = false;
  }, { passive: true });

  function showCardResult() {
    const m = deckMarks();
    const items = cs.items;
    const known = items.filter((i) => m[i.id] === "known");
    const unknown = items.filter((i) => m[i.id] === "unknown");
    const unmarked = items.length - known.length - unknown.length;
    const actions = [];
    if (unknown.length) actions.push({ label: `知らなかった ${unknown.length}語を復習`, primary: true, fn: () => startCards(unknown) });
    actions.push({ label: "この単語で小テスト", primary: !unknown.length, fn: () => startQuiz(items) });
    actions.push({ label: "もう一度カードを見る", fn: () => startCards(items) });
    actions.push({ label: "メニューへ", fn: goMenu });
    renderResult({
      label: deck().name + "・単語カードの結果",
      score: `知ってた ${known.length} / ${items.length}`,
      detail: `知らなかった ${unknown.length} ・ 未分類 ${unmarked}`,
      listTitle: unknown.length ? "知らなかった単語" : "「知らなかった」に分類した単語はありません",
      list: unknown.map((i) => ({ t: i.term, m: i.mean, en: i.en })),
      actions
    });
  }

  // ---------- 小テスト ----------

  const optionsEl = $("options");
  const feedback = $("feedback");
  const qNext = $("qNext");
  const timerEl = $("timer");
  const timerFill = $("timerFill");
  const timerText = $("timerText");
  const qs = { source: [], items: [], i: 0, score: 0, wrong: [], opts: [], answered: true, started: 0, raf: 0 };

  function startQuiz(items) {
    const n = settings.qcount === "all" ? items.length : Math.min(Number(settings.qcount), items.length);
    qs.source = items;
    qs.items = shuffle(items).slice(0, n);
    qs.i = 0;
    qs.score = 0;
    qs.wrong = [];
    qs.started = Date.now();
    $("quizTitle").textContent = deck().name + "・小テスト";
    enterScreen("quiz");
    renderQuestion();
  }

  function renderQuestion() {
    const it = qs.items[qs.i];
    const tw = settings.dir === "tw";
    const key = tw ? "mean" : "term";
    const others = shuffle(deck().items.filter((x) => x.id !== it.id && x[key] !== it[key])).slice(0, 3);
    qs.opts = shuffle([it, ...others]);
    qs.answered = false;

    const en = settings.deck === "en";
    // 「意味 → 単語」では分野が答えのヒントになるので表示しない
    $("qTag").textContent = it.tag;
    $("qTag").hidden = !tw;
    $("qLabel").textContent = tw
      ? (en ? "この英単語の意味は？" : "この用語の意味は？")
      : (en ? "この意味の英単語は？" : "この説明に当てはまる用語は？");
    const qText = $("qText");
    qText.textContent = tw ? it.term : it.mean;
    qText.className = "q-text " + (tw ? "is-term" : "is-mean");
    qText.lang = tw && en ? "en" : "ja";
    $("qSub").textContent = tw ? it.sub : "";
    $("qSub").hidden = !(tw && it.sub);

    const optLang = !tw && en ? ' lang="en"' : "";
    optionsEl.innerHTML = qs.opts
      .map((o, k) => `<button type="button" class="opt" data-k="${k}"><span class="num">${k + 1}</span><span${optLang}>${esc(o[key])}</span></button>`)
      .join("");

    $("quizCount").textContent = `第${qs.i + 1}問 / ${qs.items.length}`;
    $("quizBar").style.width = (qs.i / qs.items.length) * 100 + "%";
    $("quizScore").textContent = `正解 ${qs.score}`;
    feedback.textContent = "";
    feedback.className = "feedback";
    qNext.disabled = true;
    qNext.textContent = qs.i === qs.items.length - 1 ? "結果を見る" : "次の問題";
    startTimer();
  }

  function answer(k) {
    if (qs.answered) return;
    qs.answered = true;
    stopTimer();
    const it = qs.items[qs.i];
    const correct = qs.opts.indexOf(it);
    optionsEl.querySelectorAll(".opt").forEach((b, j) => {
      b.disabled = true;
      if (j === correct) b.classList.add("is-correct");
      else if (j === k) b.classList.add("is-wrong");
    });
    const ok = k === correct;
    if (ok) {
      qs.score++;
      feedback.textContent = "○ 正解！";
      feedback.className = "feedback ok";
    } else {
      qs.wrong.push({ item: it, chosen: k === null ? null : qs.opts[k] });
      feedback.textContent = k === null ? "× 時間切れ" : "× 不正解";
      feedback.className = "feedback ng";
    }
    $("quizScore").textContent = `正解 ${qs.score}`;
    $("quizBar").style.width = ((qs.i + 1) / qs.items.length) * 100 + "%";
    live.textContent = `${feedback.textContent}　正解は ${settings.dir === "tw" ? it.mean : it.term}`;
    qNext.disabled = false;
    qNext.focus();
  }

  function nextQuestion() {
    if (!qs.answered) return;
    if (qs.i >= qs.items.length - 1) {
      showQuizResult();
      return;
    }
    qs.i++;
    renderQuestion();
  }

  optionsEl.addEventListener("click", (e) => {
    const b = e.target.closest(".opt");
    if (b) answer(Number(b.dataset.k));
  });
  qNext.addEventListener("click", nextQuestion);

  // 1問ごとの制限時間
  function startTimer() {
    stopTimer();
    const sec = Number(settings.time);
    timerEl.classList.toggle("is-off", sec === 0);
    if (!sec) return;
    const limit = sec * 1000;
    const t0 = performance.now();
    const tick = (now) => {
      const left = Math.max(0, limit - (now - t0));
      timerFill.style.width = (left / limit) * 100 + "%";
      timerFill.classList.toggle("is-low", left < limit * 0.3);
      timerText.textContent = "残り " + Math.ceil(left / 1000) + "秒";
      if (left <= 0) {
        qs.raf = 0;
        answer(null);
        return;
      }
      qs.raf = requestAnimationFrame(tick);
    };
    timerFill.style.width = "100%";
    timerText.textContent = "残り " + sec + "秒";
    qs.raf = requestAnimationFrame(tick);
  }

  function stopTimer() {
    if (qs.raf) cancelAnimationFrame(qs.raf);
    qs.raf = 0;
  }

  function formatTime(sec) {
    return sec >= 60 ? `${Math.floor(sec / 60)}分${sec % 60}秒` : `${sec}秒`;
  }

  function showQuizResult() {
    stopTimer();
    const n = qs.items.length;
    const sec = Math.round((Date.now() - qs.started) / 1000);
    const tw = settings.dir === "tw";
    const wrongItems = qs.wrong.map((w) => w.item);
    const actions = [];
    if (wrongItems.length) {
      actions.push({ label: "間違えた単語をカードで復習", primary: true, fn: () => startCards(wrongItems) });
      actions.push({
        label: "間違えた単語を「知らなかった」に登録",
        fn: (btn) => {
          for (const i of wrongItems) deckMarks()[i.id] = "unknown";
          save();
          btn.disabled = true;
          btn.textContent = `${wrongItems.length}語を登録しました`;
        }
      });
    }
    actions.push({ label: "もう一度挑戦", primary: !wrongItems.length, fn: () => startQuiz(qs.source) });
    actions.push({ label: "メニューへ", fn: goMenu });
    renderResult({
      label: deck().name + "・小テストの結果",
      score: `${qs.score} / ${n} 問正解`,
      detail: `正答率 ${Math.round((qs.score / n) * 100)}% ・ 所要時間 ${formatTime(sec)}`,
      listTitle: wrongItems.length ? "間違えた問題" : "全問正解です！",
      list: qs.wrong.map((w) => ({
        t: w.item.term,
        m: w.item.mean,
        en: w.item.en,
        note: w.chosen === null ? "時間切れ" : "あなたの回答：" + (tw ? w.chosen.mean : w.chosen.term)
      })),
      actions
    });
  }

  // ---------- 結果 ----------

  function renderResult(r) {
    $("rLabel").textContent = r.label;
    $("rScore").textContent = r.score;
    $("rDetail").textContent = r.detail;
    $("rListTitle").textContent = r.listTitle;
    $("rList").innerHTML = r.list
      .map((x) => `<li><b${x.en ? ' lang="en"' : ""}>${esc(x.t)}</b><span>${esc(x.m)}</span>${x.note ? `<span class="note">${esc(x.note)}</span>` : ""}</li>`)
      .join("");
    const box = $("rActions");
    box.innerHTML = "";
    for (const a of r.actions) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn" + (a.primary ? " primary" : "");
      b.textContent = a.label;
      b.addEventListener("click", () => a.fn(b));
      box.appendChild(b);
    }
    enterScreen("result");
    const first = box.querySelector("button");
    if (first) first.focus({ preventScroll: true });
  }

  // ---------- キーボード操作 ----------

  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const onControl = e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement;
    if (current === "cards") {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(-1);
      } else if ((e.key === " " || e.key === "Enter") && !onControl && !e.target.classList.contains("card") && cs.per === 1) {
        e.preventDefault();
        flip(grid.querySelector(".card"));
      }
    } else if (current === "quiz") {
      if (!qs.answered && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        answer(Number(e.key) - 1);
      } else if (qs.answered && (e.key === "Enter" || e.key === " ") && !onControl) {
        e.preventDefault();
        nextQuestion();
      }
    }
  });

  // ---------- 起動 ----------

  clearHash();
  renderMenu();
  showScreen("menu");
}
