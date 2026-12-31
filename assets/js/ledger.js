/* 開放帳本：讀公開試算表（知道連結的人可檢視）匯出的 CSV，算出總額。
   明細是頁面上直接嵌入的試算表，不經過這支程式。

   每年一個分頁：新增年度分頁後，把它網址裡 gid= 後面的數字加進 TAB_GIDS，
   總額會跨年度累計。每個分頁的欄位名稱要一致，不要放「期初」之類的摘要列。 */
(function () {
  "use strict";

  const SHEET_URL = "https://docs.google.com/spreadsheets/d/1EIAUjKXnCeeiUbvSuC4kOfDns0iy_OaoqvclmvaJ0m0";
  const TAB_GIDS = [
    "0", // 2026
  ];

  const $ = (id) => document.getElementById(id);

  // RFC 4180: quoted fields may contain commas, line breaks and "" escapes.
  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    const src = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (quoted) {
        if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
        else if (c === '"') quoted = false;
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
      else if (c !== "\r") field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function toNumber(text) {
    const cleaned = (text || "").replace(/[,\s$]|NT/g, "");
    if (!cleaned) return 0;
    const n = Number(cleaned);
    // A wrong total is worse than no total: let the page show its error state.
    if (!Number.isFinite(n)) throw new Error(`Not a number: ${text}`);
    return n;
  }

  // Columns are found by header name, so reordering the sheet is safe.
  function toEntries(rows) {
    const header = (rows[0] || []).map((h) => h.trim());
    const column = (name) => {
      const i = header.findIndex((h) => h.startsWith(name));
      if (i < 0) throw new Error(`Missing column: ${name}`);
      return i;
    };
    const col = {
      date: column("日期"),
      income: column("收入類型"),
      revenue: column("Revenue"),
      ocf: column("OCF 服務費"),
      expense: column("Expense"),
    };
    return rows.slice(1).filter((r) => (r[col.date] || "").trim()).map((r) => {
      const ocf = toNumber(r[col.ocf]);
      return {
        // 捐款 (10% OCF fee), 發票 (12%), ...; empty on expense rows.
        incomeType: (r[col.income] || "").trim(),
        // The sheet's Revenue is already net of the OCF fee; show the gross amount.
        gross: toNumber(r[col.revenue]) + ocf,
        ocf,
        expense: toNumber(r[col.expense]),
      };
    });
  }

  const money = (n) => n.toLocaleString("zh-TW");
  const sum = (list, pick) => list.reduce((total, e) => total + pick(e), 0);

  function renderSummary(entries) {
    const incomes = entries.filter((e) => e.incomeType);
    const gross = sum(entries, (e) => e.gross);
    const ocf = sum(entries, (e) => e.ocf);
    const fees = sum(incomes, (e) => e.expense);
    const spent = sum(entries.filter((e) => !e.incomeType), (e) => e.expense);
    const minus = (n) => (n ? `−${money(n)}` : "0");
    const lines = [
      ["收入", money(gross)],
      ["OCF 服務費", minus(ocf)],
      ["金流手續費", minus(fees)],
      ["社群支出", minus(spent)],
      ["目前結餘", money(gross - ocf - fees - spent)],
    ];
    $("ledger-summary").replaceChildren(...lines.map(([label, value], i) => {
      const line = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = value;
      line.append(dt, dd);
      if (i === lines.length - 1) line.className = "is-total";
      return line;
    }));
  }

  async function loadTab(gid) {
    const res = await fetch(`${SHEET_URL}/export?format=csv&gid=${gid}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} (gid ${gid})`);
    return toEntries(parseCsv(await res.text()));
  }

  async function load() {
    renderSummary((await Promise.all(TAB_GIDS.map(loadTab))).flat());
    $("ledger-summary").hidden = false;
  }

  load()
    .catch((err) => {
      console.error("Ledger failed to load:", err);
      $("ledger-error").hidden = false;
    })
    .finally(() => { $("ledger-loading").hidden = true; });
})();
