/* 捐款感謝：讀 data/donors.json，沒有資料時整塊保持隱藏。
   - 首頁一行（#donor-line）：home_until 還沒過的人
   - 支持我們頁（#donors）：每年一份完整名單 */
(function () {
  "use strict";

  const line = document.getElementById("donor-line");
  const lists = document.getElementById("donors");
  if (!line && !lists) return;

  // Keeps the homepage line short; everyone gets a turn across page loads.
  const MAX_ON_HOME = 5;

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function shuffled(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function renderLine(years) {
    // sv-SE formats dates as YYYY-MM-DD, so they compare as strings.
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });
    const names = [...new Set(
      years.flatMap((y) => y.donors).filter((d) => d.home_until >= today).map((d) => d.name)
    )];
    if (!names.length) return;
    const shown = names.length > MAX_ON_HOME ? shuffled(names).slice(0, MAX_ON_HOME) : names;
    const target = document.getElementById("donor-line-names");
    shown.forEach((name, i) => {
      if (i) target.append("、");
      target.append(el("b", name));
    });
    if (names.length > shown.length) target.append(` 等 ${names.length} 位朋友`);
    line.hidden = false;
  }

  function renderLists(years) {
    const filled = years
      .filter((y) => y.donors.length || y.anonymous)
      .sort((a, b) => b.year - a.year);
    if (!filled.length) return;
    filled.forEach((y) => {
      const block = el("div", "", "donor-year");
      block.append(el("h3", `${y.year} 年度感謝名單`));
      if (y.donors.length) {
        const ul = el("ul");
        ul.append(...y.donors.map((d) => el("li", d.name)));
        block.append(ul);
      }
      if (y.anonymous) {
        block.append(el("p", `${y.donors.length ? "以及 " : ""}${y.anonymous} 位匿名支持者`));
      }
      lists.append(block);
    });
    lists.hidden = false;
    // The block was hidden when the browser first looked for the anchor.
    if (location.hash === "#donors") lists.scrollIntoView();
  }

  const base = document.currentScript.src;
  fetch(new URL("../../data/donors.json", base))
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((years) => {
      if (line) renderLine(years);
      if (lists) renderLists(years);
    })
    .catch((err) => console.error("Donor list failed to load:", err));
})();
