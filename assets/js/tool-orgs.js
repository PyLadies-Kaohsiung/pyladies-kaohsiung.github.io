/* 社群工具共用：頁尾的主辦 / 合辦 / 贊助單位 Logo。
 * 全程在瀏覽器裡處理，上傳的 Logo 不會傳到任何伺服器。
 *
 * HTML 需要：
 *   <div class="orgs" id="orgs">
 *     <div class="org-group" data-role="host"><span class="foot-lbl">主辦單位</span><div class="org-logos">…</div></div>
 *     <div class="org-group" data-role="cohost">…</div>
 *     <div class="org-group" data-role="sponsor">…</div>
 *   </div>
 * 各工具用 CSS 變數 --lg-h 決定 Logo 基準高度（.foot.multi 時可另設較小的值）。
 *
 * initOrgs({ addButton, presetSelect, max, wrap, onChange })
 *   presetSelect：合作夥伴組合的下拉選單（選項由這支檔案依 PRESETS 產生）
 *   wrap：同一排放不下（要縮到 WRAP_K 以下）時才換排：
 *         先加 .foot.wrap（樣式由各工具自己定，例如時間地點跟 Logo 分兩行），
 *         還是太擠再加 .foot.wrap2（Logo 本身換行）
 * 網址參數 ?orgs=<組合 id> 可以直接套用組合（給 headless 截圖用）。
 */
(function () {
  var ROLES = [['host', '主辦'], ['cohost', '合辦'], ['sponsor', '贊助']];
  var REF_RATIO = 2.2;   // 以 PyLadies Logo 的長寬比為基準
  var MAX_SIDE = 1200;   // 上傳的 Logo 先縮到這個長邊，匯出檔不會太大
  var MIN_K = 0.5;       // 整排最多縮到一半，再小就看不清楚了
  var WRAP_K = 0.8;      // 同一排要縮到這個比例以下才換排

  /* 常用的合作夥伴組合：檔案放在 assets/img/orgs/，依序排在 PyLadies 後面，預設歸在「主辦單位」 */
  var PRESETS = [
    { id: 'ait-kaohsiung', name: 'AIT 高雄組合', files: ['ait-kaohsiung.jpg', 'american-spaces.png', 'ksml-heti.png'] },
    { id: 'ait-taipei', name: 'AIT 台北組合', files: ['ait.png', 'aic.png'] },
    { id: 'ait', name: 'AIT 組合', files: ['ait-kaohsiung.jpg', 'american-spaces.png', 'ksml-heti.png', 'ait.png', 'aic.png'] },
  ];
  var SCRIPT = document.currentScript;
  var PRESET_DIR = SCRIPT ? new URL('../img/orgs/', SCRIPT.src).href : '../../assets/img/orgs/';

  var css = ''
    + '.orgs{display:flex;align-items:flex-end;min-width:0;flex:none}'
    + '.org-group{display:flex;align-items:center;gap:14px;flex:none}'
    + '.org-group.is-empty{display:none}'
    + '.org-logos{display:flex;align-items:center;gap:calc(22px * var(--lg-k,1))}'
    + '.foot.multi .orgs{flex:none;max-width:100%}'
    + '.foot.multi .org-group{flex-direction:column;align-items:flex-start;gap:6px}'
    + '.foot.multi .org-group:not(.is-empty) ~ .org-group:not(.is-empty){'
    + '  margin-left:calc(26px * var(--lg-k,1));padding-left:calc(26px * var(--lg-k,1));border-left:1px solid var(--hair)}'
    + '.foot.multi .foot-lbl{font-size:12px}'
    + '.foot.multi .org-logos{height:calc(var(--lg-h) * var(--lg-k,1))}'
    // 換排後還是太擠：讓單位區塊可以變窄，裡面的 Logo 換行
    + '.foot.wrap2 .orgs{max-width:100%;align-items:flex-start}'
    + '.foot.wrap2 .org-group{flex:0 1 auto;min-width:0}'
    + '.foot.wrap2 .org-logos{flex-wrap:wrap;height:auto;min-height:calc(var(--lg-h) * var(--lg-k,1));row-gap:10px}'
    + '.orgs .logo{flex:none;min-width:0;height:auto;border-radius:0;border:none;cursor:pointer;position:relative;'
    + '  background-repeat:no-repeat;background-position:center;background-size:contain}'
    + '.lg-tools{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);padding-bottom:5px;'
    + '  display:flex;gap:3px;opacity:0;transition:opacity .15s;z-index:5;white-space:nowrap}'
    + '.orgs .logo:hover .lg-tools{opacity:1}'
    + '.lg-tools select{font:inherit;font-size:11px;border:none;border-radius:4px;padding:2px 3px;background:rgba(0,0,0,.6);color:#fff;cursor:pointer}'
    + 'body.locked .editor-only,body.shot .editor-only{display:none !important}'
    + 'body.locked .orgs .logo{cursor:default;pointer-events:none}'
    + '.orgs .logo[data-base]{cursor:default}';
  var st = document.createElement('style');
  st.id = 'tool-orgs-css';
  st.textContent = css;
  document.head.appendChild(st);

  function loadImage(src) {
    return new Promise(function (ok, fail) {
      var img = new Image();
      img.onload = function () { ok(img); };
      img.onerror = fail;
      img.src = src;
    });
  }

  function readFile(file) {
    return new Promise(function (ok, fail) {
      var r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = fail;
      r.readAsDataURL(file);
    });
  }

  /* 去掉四周的空白：JPG 這類沒有透明背景、四角又是白色的，先把「從邊緣連過來的白色」變透明
   *（Logo 裡面的白色不會動），再裁掉透明的留白。 */
  async function cleanLogo(src) {
    var img = await loadImage(src);
    var s = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    var w = Math.max(1, Math.round(img.naturalWidth * s));
    var h = Math.max(1, Math.round(img.naturalHeight * s));
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var cx = cv.getContext('2d');
    cx.drawImage(img, 0, 0, w, h);
    var data = cx.getImageData(0, 0, w, h);
    var px = data.data;

    var isWhite = function (i) { return px[i + 3] > 200 && px[i] >= 236 && px[i + 1] >= 236 && px[i + 2] >= 236; };
    var corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4];
    var opaque = true;
    for (var i = 3; i < px.length; i += 4) { if (px[i] < 250) { opaque = false; break; } }
    if (opaque && corners.every(isWhite)) {
      var seen = new Uint8Array(w * h), stack = [];
      for (var x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
      for (var y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
      while (stack.length) {
        var p = stack.pop();
        if (seen[p]) continue;
        seen[p] = 1;
        if (!isWhite(p * 4)) continue;
        px[p * 4 + 3] = 0;
        var px_ = p % w, py_ = (p - px_) / w;
        if (px_ > 0) stack.push(p - 1);
        if (px_ < w - 1) stack.push(p + 1);
        if (py_ > 0) stack.push(p - w);
        if (py_ < h - 1) stack.push(p + w);
      }
    }

    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var yy = 0; yy < h; yy++) {
      for (var xx = 0; xx < w; xx++) {
        if (px[(yy * w + xx) * 4 + 3] > 16) {
          if (xx < x0) x0 = xx; if (xx > x1) x1 = xx;
          if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
        }
      }
    }
    if (x1 < 0) return { url: src, ratio: img.naturalWidth / img.naturalHeight };
    cx.putImageData(data, 0, 0);
    var cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    var out = document.createElement('canvas');
    out.width = cw; out.height = ch;
    out.getContext('2d').drawImage(cv, x0, y0, cw, ch, 0, 0, cw, ch);
    return { url: out.toDataURL('image/png'), ratio: cw / ch };
  }

  window.initOrgs = function (opts) {
    var orgs = document.getElementById('orgs');
    var foot = orgs.closest('.foot');
    var max = opts.max || 6;
    var canWrap = !!opts.wrap;
    var presetSel = opts.presetSelect;
    var addBtn = opts.addButton;
    var onChange = opts.onChange || function () {};

    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    document.body.appendChild(input);
    var pending = null;

    function pick(multiple, cb) {
      input.multiple = multiple;
      pending = cb;
      input.click();
    }
    input.addEventListener('change', async function () {
      var files = [].slice.call(input.files);
      input.value = '';
      var cb = pending; pending = null;
      if (!cb || !files.length) return;
      for (var i = 0; i < files.length; i++) {
        try { cb(await cleanLogo(await readFile(files[i]))); }
        catch (err) { console.error(err); alert('這張圖片讀不出來，請換一個檔案試試。'); }
      }
    });

    function logos() { return [].slice.call(orgs.querySelectorAll('.logo')); }
    function group(role) { return orgs.querySelector('.org-group[data-role="' + role + '"] .org-logos'); }

    function setImage(el, info) {
      el.style.backgroundImage = "url('" + info.url + "')";
      el.dataset.ratio = info.ratio.toFixed(4);
    }

    function decorate(el) {
      // PyLadies 自己的 Logo：固定在主辦單位第一個，不能移動、刪除、改類型或換圖
      if (el.dataset.base) { el.removeAttribute('title'); return; }
      el.title = '點擊可更換 Logo';
      var tools = document.createElement('div');
      tools.className = 'lg-tools editor-only';
      var sel = document.createElement('select');
      sel.title = '單位類型';
      ROLES.forEach(function (r) {
        var o = document.createElement('option');
        o.value = r[0]; o.textContent = r[1];
        sel.appendChild(o);
      });
      tools.appendChild(sel);
      [['left', '◀', '往前'], ['right', '▶', '往後'], ['remove', '✕', '移除']].forEach(function (b) {
        var btn = document.createElement('button');
        btn.className = 'tbtn'; btn.type = 'button';
        btn.dataset.act = b[0]; btn.textContent = b[1]; btn.title = b[2];
        tools.appendChild(btn);
      });
      el.appendChild(tools);

      tools.addEventListener('click', function (e) {
        e.stopPropagation();
        var act = e.target.dataset && e.target.dataset.act;
        if (act === 'remove') el.remove();
        else if (act === 'left' && el.previousElementSibling && !el.previousElementSibling.dataset.base) el.parentNode.insertBefore(el, el.previousElementSibling);
        else if (act === 'right' && el.nextElementSibling) el.parentNode.insertBefore(el.nextElementSibling, el);
        else return;
        layout();
      });
      sel.addEventListener('click', function (e) { e.stopPropagation(); });
      sel.addEventListener('change', function () { group(sel.value).appendChild(el); layout(); });
      el.addEventListener('click', function () {
        if (document.body.classList.contains('locked')) return;
        pick(false, function (info) { setImage(el, info); layout(); });
      });
    }

    function addLogo(info, role) {
      var el = document.createElement('div');
      el.className = 'logo';
      setImage(el, info);
      decorate(el);
      group(role).appendChild(el);
      return el;
    }

    /* Logo 能用的寬度：頁尾寬度扣掉同一排的其他東西（例如時間地點）和間距 */
    function roomFor() {
      var box = foot || orgs.parentNode;
      var cs = getComputedStyle(box);
      var room = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (cs.flexDirection === 'column') return room;   // 換排後 Logo 獨佔一整行
      var gap = parseFloat(cs.columnGap) || 0;
      [].forEach.call(box.children, function (c) {
        if (c === orgs || getComputedStyle(c).display === 'none') return;
        room -= c.offsetWidth + gap;
      });
      return room;
    }

    /* 依長寬比給每個 Logo 尺寸：越扁長的 Logo 高度越低，讓視覺份量接近；
     * 整排放不下時再一起等比縮小；縮太多（< WRAP_K）而且工具允許的話，才換成兩排。 */
    function layout() {
      var all = logos();
      var multi = all.length > 1 || all.some(function (el) { return !el.closest('[data-role="host"]'); });
      if (foot) foot.classList.toggle('multi', multi);
      orgs.querySelectorAll('.org-group').forEach(function (g) {
        g.classList.toggle('is-empty', !g.querySelector('.logo'));
        g.querySelectorAll('.lg-tools select').forEach(function (s) { s.value = g.dataset.role; });
      });
      if (addBtn) {
        addBtn.disabled = all.length >= max;
        addBtn.title = all.length >= max ? '最多 ' + max + ' 個 Logo' : '上傳合作單位 Logo（可一次選多張）';
      }

      var k = 1, guard = 0;
      var size = function () {
        orgs.style.setProperty('--lg-k', k);
        var H = parseFloat(getComputedStyle(orgs).getPropertyValue('--lg-h')) || 54;
        all.forEach(function (el) {
          var r = parseFloat(el.dataset.ratio) || REF_RATIO;
          var f = Math.min(1, Math.max(0.5, Math.pow(REF_RATIO / r, 0.4)));
          var h = H * k * f;
          el.style.height = h.toFixed(1) + 'px';
          el.style.width = (h * r).toFixed(1) + 'px';
        });
      };
      // 縮到放得下為止，回傳最後的比例；縮到 MIN_K 還放不下就回傳 0
      var shrink = function () {
        k = 1; guard = 0;
        size();
        var room = roomFor();
        while (multi && orgs.scrollWidth > room + 1 && k > MIN_K && guard++ < 30) {
          k = +(k - 0.04).toFixed(2);
          size();
        }
        return orgs.scrollWidth > room + 1 ? 0 : k;
      };
      if (foot) foot.classList.remove('wrap', 'wrap2');
      if (shrink() < WRAP_K && canWrap && multi && foot) {
        foot.classList.add('wrap');
        if (shrink() < WRAP_K) {
          foot.classList.add('wrap2');
          shrink();
        }
      }
      onChange();
    }

    if (addBtn) {
      addBtn.addEventListener('click', function () {
        pick(true, function (info) {
          if (logos().length >= max) return;
          addLogo(info, 'host');
          layout();
        });
      });
    }

    /* 合作夥伴組合：換掉 PyLadies 以外的 Logo */
    async function applyPreset(id) {
      var preset = PRESETS.filter(function (p) { return p.id === id; })[0];
      if (presetSel) presetSel.disabled = true;
      try {
        logos().forEach(function (el) { if (!el.dataset.base) el.remove(); });
        if (preset) {
          var infos = await Promise.all(preset.files.map(function (f) { return cleanLogo(PRESET_DIR + f); }));
          infos.forEach(function (info) { if (logos().length < max) addLogo(info, 'host'); });
        }
      } catch (err) {
        console.error(err);
        alert('合作夥伴 Logo 載入失敗，請重新整理頁面後再試一次。');
      } finally {
        if (presetSel) { presetSel.disabled = false; presetSel.value = preset ? preset.id : ''; }
        layout();
      }
    }
    if (presetSel) {
      presetSel.innerHTML = '';
      [['', '🤝 合作夥伴組合'], ['none', '不放合作夥伴']].concat(PRESETS.map(function (p) { return [p.id, p.name]; }))
        .forEach(function (o) {
          var op = document.createElement('option');
          op.value = o[0]; op.textContent = o[1];
          presetSel.appendChild(op);
        });
      presetSel.addEventListener('change', function () { applyPreset(presetSel.value); });
    }

    // 頁面上原本就有的 Logo（預設 PyLadies）：補上工具列並量出長寬比；套用組合時不會被換掉
    var ready = logos().map(function (el) {
      el.dataset.base = '1';
      decorate(el);
      var m = /url\(['"]?(.*?)['"]?\)$/.exec(el.style.backgroundImage);
      if (!m) return null;
      return loadImage(m[1]).then(function (img) {
        el.dataset.ratio = (img.naturalWidth / img.naturalHeight).toFixed(4);
      }).catch(function () {});
    });
    layout();
    Promise.all(ready).then(layout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    // 同一排的時間地點改了字，Logo 能用的寬度也跟著變
    if (foot) foot.addEventListener('input', function () { requestAnimationFrame(layout); });

    // 切換尺寸 / 版型時（.card 的 class 改變）基準高度跟可用寬度都會變，重新排一次
    var card = orgs.closest('.card');
    if (card && window.MutationObserver) {
      new MutationObserver(function () { requestAnimationFrame(layout); })
        .observe(card, { attributes: true, attributeFilter: ['class'] });
    }

    var q = new URLSearchParams(location.search).get('orgs');
    if (q) applyPreset(q);

    return { layout: layout, applyPreset: applyPreset };
  };
})();
