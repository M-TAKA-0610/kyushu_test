/*
 * IT用語 単語帳 - カードの表示・裏返し・移動の処理
 * terms.js で定義した TERMS を使います。サーバーやデータベースは使いません。
 */
{
  const $ = (id) => document.getElementById(id);

  const card = $("card");
  const front = $("front");
  const back = $("back");
  const prevBtn = $("prev");
  const nextBtn = $("next");
  const shuffleBtn = $("shuffle");
  const restartBtn = $("restart");
  const bar = $("bar");
  const live = $("live");

  const originalOrder = TERMS.map((_, i) => i);
  let order = originalOrder.slice(); // 表示する順番（TERMS の添字の並び）
  let index = 0;                     // 何枚目を表示しているか
  let flipped = false;               // 裏面を表示中か

  const current = () => TERMS[order[index]];

  // 現在のカードの内容とボタンの状態を画面に反映する
  function render() {
    const t = current();
    $("frontTag").textContent = t.category;
    $("backTag").textContent = t.category;
    $("term").textContent = t.term;
    $("sub").textContent = t.sub;
    $("backTerm").textContent = t.term;
    $("desc").textContent = t.desc;
    $("desc").scrollTop = 0;

    $("pos").textContent = index + 1;
    $("total").textContent = order.length;
    $("barFill").style.width = ((index + 1) / order.length) * 100 + "%";
    bar.setAttribute("aria-valuemax", order.length);
    bar.setAttribute("aria-valuenow", index + 1);

    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === order.length - 1;
  }

  // 表面・裏面を切り替える
  function setFlipped(value) {
    flipped = value;
    card.classList.toggle("is-flipped", flipped);
    front.setAttribute("aria-hidden", String(flipped));
    back.setAttribute("aria-hidden", String(!flipped));
    live.textContent = flipped ? current().term + "：" + current().desc : "";
  }

  // 指定した位置のカードを表示する（必ず表面から始める）
  function show(newIndex, direction) {
    index = Math.max(0, Math.min(order.length - 1, newIndex));

    // 裏面のまま次のカードへ移ると答えが一瞬見えるので、アニメーションなしで表に戻す
    card.classList.add("no-anim");
    setFlipped(false);
    render();
    void card.offsetWidth;
    card.classList.remove("no-anim");

    card.classList.remove("enter-next", "enter-prev");
    if (direction) {
      void card.offsetWidth;
      card.classList.add(direction > 0 ? "enter-next" : "enter-prev");
    }
    live.textContent = (index + 1) + "枚目：" + current().term;
  }

  function go(delta) {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    show(target, delta);
  }

  // Fisher-Yates 法で並びをシャッフルする
  function shuffled(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------- イベント ----------

  // カードのクリック（タップ）で裏返す。スワイプ直後のクリックは無視する
  let swiped = false;
  card.addEventListener("click", () => {
    if (swiped) {
      swiped = false;
      return;
    }
    setFlipped(!flipped);
  });

  // スマートフォン：左右のスワイプで前後に移動
  let startX = 0;
  let startY = 0;
  let tracking = false;
  card.addEventListener("touchstart", (e) => {
    swiped = false;
    tracking = e.touches.length === 1;
    if (tracking) {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }
  }, { passive: true });

  card.addEventListener("touchend", (e) => {
    if (!tracking) return;
    tracking = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      swiped = true;
      go(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  card.addEventListener("touchcancel", () => {
    tracking = false;
  }, { passive: true });

  prevBtn.addEventListener("click", () => go(-1));
  nextBtn.addEventListener("click", () => go(1));

  // シャッフルのオン・オフ（どちらも1枚目から）
  shuffleBtn.addEventListener("click", () => {
    const on = shuffleBtn.getAttribute("aria-pressed") !== "true";
    shuffleBtn.setAttribute("aria-pressed", String(on));
    order = on ? shuffled(originalOrder) : originalOrder.slice();
    show(0, 0);
  });

  restartBtn.addEventListener("click", () => show(0, index > 0 ? -1 : 0));

  // PC：キーボード操作
  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    } else if (e.key === " " || e.key === "Enter") {
      // ボタンにフォーカスがあるときは、そのボタンの操作を優先する
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      setFlipped(!flipped);
    }
  });

  show(0, 0);
  live.textContent = "";
}
