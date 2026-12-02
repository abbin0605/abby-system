/* ============ BENTO 配餐游戏 ============
 * 流程（按 Group-PDF-Export.pdf 第 5 页的说明）：
 *   0 展厅：点海报看大图 + 背后意义；点餐盒开始游戏
 *   1 桌子一：把餐盒拖到屏幕下方 → 出现「下一张桌子」图标
 *   2 桌子二：从一堆调料包里挑喜欢的放进餐盒（同一个软件不能重复拿）
 *   3 桌子三：刚选的调料包（未开封）→ 拉开盖子撕开；鸡块拖进调料上色，再放进餐盒
 *   4 桌子四：拟人土豆放进盆里 → 用社交媒体压子压成一样的土豆泥 → 拖进餐盒，配餐完成
 *   5 完成
 * 所有坐标都是设计稿像素（2420 x 1668），舞台整体等比缩放。
 */
(function () {
  'use strict';
  var W = 2420, H = 1668;
  var stage = document.getElementById('stage');
  var scale = 1;

  /* ---------- 舞台缩放：整张完整显示在屏幕中央 ---------- */
  function fit() {
    scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    stage.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
  }
  window.addEventListener('resize', function () { fit(); if (infoKey && TXT.info[infoKey].img) { var bx = $('infoBox'); bx.dataset.sk = ''; sketchOn(bx, 5, 'none', '#222'); } });
  fit();

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 日 / 中 双语（和 ANXIEPPY 共用同一个语言记忆） ---------- */
  var TXT = window.BENTO_TEXT, LS_KEY = 'anxieppy_lang';
  var lang = 'ja';
  var LANGS = ['ja', 'zh', 'en'];
  try { var sv = localStorage.getItem(LS_KEY); if (LANGS.indexOf(sv) !== -1) lang = sv; } catch (e) {}
  function TT(key, n) {
    var v = TXT.ui[key]; v = v ? (v[lang] || v.ja) : key;
    return n == null ? v : v.replace('{n}', n);
  }
  function applyLang() {
    document.querySelectorAll('[data-i18n]').forEach(function (e) { e.innerHTML = TT(e.dataset.i18n); });
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
    var im = document.querySelector('#langcycle img');
    if (im) im.src = 'img/lang_' + lang + '.png';
    if (typeof refreshCounts === 'function') refreshCounts();
    if (infoKey) showInfo(infoKey);
  }
  var infoKey = null;
  function showInfo(key) {
    var I = TXT.info[key], L = I[lang] || I.ja;
    infoKey = key;
    $('info').classList.toggle('textonly', !I.img);
    if (I.img) { $('infoImg').src = I.img; $('infoImg').alt = L.h; }
    /* 墙上的小标签：没有图，用普通的标题（研究题目）+ 说明文字 */
    $('infoTitle').textContent = I.img ? (I.t[lang] || I.t.ja) : L.h;
    $('infoSub').textContent = I.s ? (I.s[lang] || I.s.ja) : '';
    $('infoBody').innerHTML = L.body;
    $('info').classList.add('on');
    /* 作品介绍外面的手绘方框 */
    var bx = $('infoBox'); bx.dataset.sk = '';
    var old = bx.querySelector('svg.sketch'); if (old) old.remove();
    if (I.img) requestAnimationFrame(function () { sketchOn(bx, 5, 'none', '#222'); });
  }
  function hideInfo() { infoKey = null; $('info').classList.remove('on'); }
  document.getElementById('langcycle').addEventListener('click', function () {
    lang = LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length];
    try { localStorage.setItem(LS_KEY, lang); } catch (e) {}
    applyLang();
  });
  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function place(e, x, y, w) {
    e.style.left = x + 'px'; e.style.top = y + 'px';
    if (w != null) e.style.width = w + 'px';
  }

  /* 屏幕坐标 → 设计稿坐标 */
  function toStage(cx, cy) {
    var r = stage.getBoundingClientRect();
    return { x: (cx - r.left) / scale, y: (cy - r.top) / scale };
  }
  /* 元素在设计稿坐标里的矩形 */
  function rectOf(e) {
    var r = e.getBoundingClientRect(), s = stage.getBoundingClientRect();
    return { x: (r.left - s.left) / scale, y: (r.top - s.top) / scale, w: r.width / scale, h: r.height / scale };
  }
  function inside(p, e, pad) {
    pad = pad || 0;
    var r = rectOf(e);
    return p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad;
  }

  /* 简单的可复现随机数 */
  function rng(seed) {
    var s = seed % 2147483647; if (s <= 0) s += 2147483646;
    return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; };
  }

  /* ---------- 提示条 ---------- */
  var toastT;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('on');
    if (window.__sketch) window.__sketch(t, 7);
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('on'); }, 1800);
  }
  function shake(e) { if (window.SFX) SFX.play('nope'); e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); }

  /* ---------- 通用拖拽 ----------
   * opts.onDrop(point, el) 返回 true 表示已被接住；否则按 opts.snapBack 决定是否回到原处
   * opts.onMove(point, el) 用于高亮目标 */
  function draggable(e, opts) {
    e.classList.add('drag');
    e.addEventListener('pointerdown', function (ev) {
      if (e.dataset.locked === '1') return;
      ev.preventDefault();
      e.setPointerCapture(ev.pointerId);
      var p0 = toStage(ev.clientX, ev.clientY);
      var x0 = parseFloat(e.style.left) || 0, y0 = parseFloat(e.style.top) || 0;
      var moved = false;
      e.classList.add('dragging');
      if (window.SFX) SFX.play('pick');
      if (opts.onStart) opts.onStart(e);
      function mv(evm) {
        var p = toStage(evm.clientX, evm.clientY);
        if (Math.abs(p.x - p0.x) + Math.abs(p.y - p0.y) > 6) moved = true;
        e.style.left = (x0 + p.x - p0.x) + 'px';
        e.style.top = (y0 + p.y - p0.y) + 'px';
        if (opts.onMove) opts.onMove(p, e);
      }
      function up(evu) {
        e.removeEventListener('pointermove', mv);
        e.removeEventListener('pointerup', up);
        e.removeEventListener('pointercancel', up);
        e.classList.remove('dragging');
        var p = toStage(evu.clientX, evu.clientY);
        var ok = false;
        if (!moved && opts.onClick) { ok = opts.onClick(e); }
        else if (opts.onDrop) { ok = opts.onDrop(p, e); }
        if (!ok && (opts.snapBack || !moved)) {
          e.style.transition = 'left .3s ease, top .3s ease';
          e.style.left = x0 + 'px'; e.style.top = y0 + 'px';
          setTimeout(function () { e.style.transition = ''; }, 320);
        }
        if (opts.onEnd) opts.onEnd(e);
      }
      e.addEventListener('pointermove', mv);
      e.addEventListener('pointerup', up);
      e.addEventListener('pointercancel', up);
    });
  }

  /* 把元素飞到某个设计坐标后执行回调 */
  function flyTo(e, x, y, w, done) {
    e.style.transition = 'left .35s ease, top .35s ease, width .35s ease, opacity .35s ease';
    e.style.left = x + 'px'; e.style.top = y + 'px';
    if (w) e.style.width = w + 'px';
    setTimeout(function () { e.style.transition = ''; if (done) done(); }, 360);
  }

  /* ======================================================
   *  手绘风格的形状（鸡块、土豆泥、调料杯）
   * ====================================================== */
  function blob(r, cx, cy, rx, ry, n, jit) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, k = 1 + (r() - 0.5) * jit;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var j = 0; j < n; j++) {
      var p0 = pts[(j - 1 + n) % n], p1 = pts[j], p2 = pts[(j + 1) % n], p3 = pts[(j + 2) % n];
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) +
           ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) +
           ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d + 'Z';
  }

  /* 土豆泥：Abby 画的形状（Bento/土豆泥.png） */
  var MASH_IMG = '<img src="img/mash.png" alt="" style="width:100%;display:block">';

  /* 社交媒体调料：颜色取各自的品牌色 */
  var SAUCES = {
    x:         { name: 'X',         color: '#2a2a2a' },
    youtube:   { name: 'YouTube',   color: '#e0362c' },
    weibo:     { name: '微博',       color: '#f2a93b' },
    facebook:  { name: 'Facebook',  color: '#4a78e0' },
    xhs:       { name: '小红书',     color: '#ec4057' },
    pinterest: { name: 'Pinterest', color: '#c8232c' },
    threads:   { name: 'Threads',   color: '#3b3b3b' },
    openai:    { name: 'ChatGPT',   color: '#f4f1e8' },
    tiktok:    { name: 'TikTok',    color: '#25d4d0' }
  };
  var SAUCE_KEYS = Object.keys(SAUCES);

  function cupSVG(color) {
    return '<svg class="cup" viewBox="0 0 270 200">' +
      '<path d="M14 26 C 12 12, 22 6, 36 6 L 232 7 C 252 6, 262 14, 262 30 L 262 160 C 263 184, 252 193, 230 193 L 38 194 C 18 194, 8 184, 9 162 Z" fill="#f7f7f5" stroke="#6e6160" stroke-width="5"/>' +
      '<path d="M40 38 C 38 30, 44 26, 54 27 L 214 28 C 226 28, 232 33, 231 44 L 232 150 C 232 162, 226 167, 214 166 L 56 167 C 44 167, 39 161, 39 150 Z" fill="' + color + '" stroke="#6e6160" stroke-width="3" opacity=".95"/>' +
      '<ellipse cx="96" cy="62" rx="34" ry="10" fill="#fff" opacity=".35"/></svg>';
  }

  /* ======================================================
   *  状态
   * ====================================================== */
  var state;
  function resetState() {
    state = { box: false, sauces: [], opened: {}, nuggetsInTray: 0, potsInBowl: 0, presses: 0, masher: null, mashed: false, done: false };
  }
  resetState();
  function refreshCounts() {
    $('sauceCount').innerHTML = TT('count2', state.sauces.length);
    $('nugCount').innerHTML = TT('count3', state.nuggetsInTray);
    $('potCount').innerHTML = state.mashed ? TT('count4done') : TT('count4', state.potsInBowl);
    requestAnimationFrame(function () { if (typeof drawCards === 'function') drawCards(); });
  }

  /* ---------- 餐盘（跨桌子保留） ---------- */
  var tray = $('tray'), trayItems = $('trayItems');
  var SAUCE_SLOTS = [[20, 22], [20, 36], [20, 50], [20, 64]];
  /* 鸡块印章：餐盒中间 2 x 2 的四个 outline */
  var TRAY_Y = 1170;
  function trayAdd(html, x, y, w, rot) {
    var t = el('div', 'ti', trayItems);
    t.innerHTML = html;
    t.style.left = x + '%'; t.style.top = y + '%'; t.style.width = w + '%';
    if (rot) t.style.transform = 'rotate(' + rot + 'deg)';
    tray.classList.remove('bump'); void tray.offsetWidth; tray.classList.add('bump');
    return t;
  }
  function trayHot(p) { tray.classList.toggle('hot', !!p && inside(p, tray, 30)); }
  function overTray(p) { return inside(p, tray, 30); }

  /* ---------- 下一张桌子 ---------- */
  var nextBtn = $('next');
  function showNext(on) { nextBtn.classList.toggle('on', !!on); }

  /* ======================================================
   *  场景切换
   * ====================================================== */
  var cur = -1;
  var builders = {};
  function go(n, dir) {
    var prev = cur;
    cur = n;
    document.querySelectorAll('.scene').forEach(function (s) { s.classList.remove('on', 'anim-in'); });
    var s = $('s' + n);
    s.classList.add('on');
    document.body.style.background = document.documentElement.style.background = (n === 0 ? '#ebebeb' : '#ffffff');
    if (prev !== -1) { void s.offsetWidth; s.classList.add('anim-in'); }
    if (builders[n]) builders[n](dir);
    tray.classList.toggle('on', n >= 1 && state.box);
    showNext(false);
    try { history.replaceState(null, '', '#t' + n); } catch (e) {}
    updateNext();
  }
  function updateNext() {
    if (cur === 1) showNext(state.box);
    else if (cur === 2) showNext(state.sauces.length > 0);
    else if (cur === 3) showNext(state.nuggetsInTray > 0);
    else showNext(false);
  }
  nextBtn.addEventListener('click', function () { if (window.SFX) SFX.play('next'); if (cur < 4) go(cur + 1, 'fwd'); });

  /* ======================================================
   *  0. 展厅
   * ====================================================== */
  document.querySelectorAll('#s0 .hot[data-info]').forEach(function (h) {
    h.addEventListener('click', function (e) { e.preventDefault(); showInfo(h.dataset.info); });
  });
  $('info').addEventListener('click', function (e) { if (e.target === $('info') || e.target.classList.contains('inner')) hideInfo(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideInfo(); });
  $('startStack').addEventListener('click', function (e) {
    e.preventDefault();
    if (state.done) { resetGame(); }
    go(1, 'fwd');
  });

  /* ======================================================
   *  1. 拿餐盒
   * ====================================================== */
  builders[1] = function () {
    var host = $('boxStack'); host.innerHTML = '';
    $('boxGuide').style.display = state.box ? 'none' : 'block';
    var n = state.box ? 3 : 4;
    for (var i = 0; i < n; i++) {
      var b = el('img', 'abs', host);
      b.src = 'img/box.png';
      place(b, 0, 60 - i * 34, 500);
      b.style.zIndex = i;
      if (i === n - 1 && !state.box) {
        b.style.left = '0px'; b.style.top = (60 - i * 34) + 'px';
        draggable(b, {
          snapBack: true,
          onMove: function (p) { $('boxGuide').classList.toggle('hot', inside(p, $('boxGuide'), 60)); },
          onDrop: function (p, e) {
            $('boxGuide').classList.remove('hot');
            if (!inside(p, $('boxGuide'), 60)) { toast(TT('dropHere')); return false; }
            takeBox(e); return true;
          },
          onClick: function (e) { takeBox(e); return true; }
        });
        b.classList.add('hoverable');
      }
    }
  };
  function takeBox(e) {
    e.dataset.locked = '1';
    var r = rectOf(e);
    /* 换算到舞台坐标后飞到餐盘位置 */
    stage.appendChild(e);
    place(e, r.x, r.y, r.w);
    e.style.zIndex = 30;
    flyTo(e, 960, TRAY_Y, 500, function () {
      e.remove();
      state.box = true;
      if (window.SFX) SFX.play('box'); 
      $('boxGuide').style.display = 'none';
      tray.classList.add('on');
      updateNext();
    });
  }

  /* ======================================================
   *  2. 选调料包
   * ====================================================== */
  var pileBuilt = false;
  builders[2] = function () {
    if (!pileBuilt) buildPile();
    refreshCounts();
  };
  function buildPile() {
    pileBuilt = true;
    var host = $('pile'); host.innerHTML = '';
    var r = rng(20261202);
    var list = [];
    for (var c = 0; c < 4; c++) SAUCE_KEYS.forEach(function (k) { list.push(k); });
    list.forEach(function (k, i) {
      var s = el('div', 'sauce', host);
      s.innerHTML = '<img src="img/sauce_' + k + '.png" alt="' + SAUCES[k].name + '">';
      s.dataset.k = k;
      /* 中间密、四周稀的一堆 */
      var a = r() * Math.PI * 2, rr = Math.pow(r(), 0.7);
      var x = 1110 + Math.cos(a) * rr * 600, y = 560 + Math.sin(a) * rr * 380;
      place(s, Math.round(x), Math.round(Math.max(150, Math.min(980, y))));
      s.style.transform = 'rotate(' + Math.round((r() - 0.5) * 90) + 'deg)';
      s.style.zIndex = i;
      draggable(s, {
        snapBack: false,
        onStart: function (e) { e.style.zIndex = 500; },
        onMove: trayHot,
        onDrop: function (p, e) { trayHot(null); if (overTray(p)) return pickSauce(e); return true; },
        onClick: function (e) { return pickSauce(e); }
      });
    });
  }
  function pickSauce(e) {
    var k = e.dataset.k;
    if (state.sauces.indexOf(k) !== -1) { shake(e); toast(TT('sameApp')); return false; }
    if (state.sauces.length >= 4) { shake(e); toast(TT('maxSauce')); return false; }
    state.sauces.push(k);
    e.dataset.locked = '1';
    var tr = rectOf(tray), slot = SAUCE_SLOTS[state.sauces.length - 1];
    flyTo(e, tr.x + tr.w * slot[0] / 100, tr.y + tr.h * slot[1] / 100, tr.w * 0.15, function () {
      e.remove();
      if (window.SFX) SFX.play('sauce'); 
      trayAdd('<img src="img/sauce_' + k + '.png" style="width:100%;display:block">', slot[0], slot[1], 15, (state.sauces.length % 2 ? -6 : 5)).dataset.sauce = k;
      refreshCounts();
      updateNext();
    });
    return true;
  }

  /* ======================================================
   *  3. 撕开调料 + 鸡块上色
   * ====================================================== */
  var s3BuiltFor = '';
  builders[3] = function () {
    var key = state.sauces.join(',');
    if (s3BuiltFor !== key) { buildTubs(); s3BuiltFor = key; }
    if (!$('nuggets').children.length) buildNuggets();
    refreshCounts();
  };
  function buildTubs() {
    var host = $('tubs'); host.innerHTML = '';
    state.sauces.forEach(function (k, i) {
      var t = el('div', 'tub', host);
      t.dataset.k = k;
      place(t, 150 + (i % 2) * 310, 220 + Math.floor(i / 2) * 300);
      /* 撕开后的酱料盒：外形就是 Abby 画的酱料包轮廓，里面是有光泽的浓酱（img/cup_*.png） */
      t.innerHTML = '<img class="cup" src="img/cup_' + k + '.png" alt="">';
      var lid = el('img', 'lid', t);
      lid.src = 'img/sauce_' + k + '.png';
      /* 弯曲的箭头：从盖子右下往左上撕 */
      var tip = el('div', 'peel', t);
      tip.innerHTML = '<svg viewBox="0 0 220 200"><path d="M190 175 C 170 95, 120 45, 38 34" fill="none" stroke="#f0675f" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M70 8 C 56 18, 44 27, 36 34 C 46 44, 56 54, 66 66" fill="none" stroke="#f0675f" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      if (state.opened[k]) { lid.classList.add('gone'); lid.style.transform = 'translate(-120px,-60px) rotate(-60deg)'; tip.style.display = 'none'; }
      else peelable(t, lid, k, tip);
    });
  }
  /* 撕开：按住盖子往外拉，盖子跟着手指翘起来，超过一定距离就撕下 */
  function peelable(t, lid, k, tip) {
    lid.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      lid.setPointerCapture(ev.pointerId);
      var p0 = toStage(ev.clientX, ev.clientY);
      function mv(e) {
        var p = toStage(e.clientX, e.clientY);
        var dx = p.x - p0.x, dy = p.y - p0.y, d = Math.sqrt(dx * dx + dy * dy);
        var ang = Math.max(-75, Math.min(0, -d / 3.2));
        lid.style.transform = 'translate(' + (dx * 0.35) + 'px,' + (dy * 0.35) + 'px) rotate(' + ang + 'deg)';
        tip.style.opacity = '0';
        if (d > 170) finish();
      }
      function finish() {
        cleanup();
        state.opened[k] = true;
        if (window.SFX) SFX.play('tear'); 
        lid.classList.add('gone');
        lid.style.transform = 'translate(-160px,-90px) rotate(-80deg)';
        tip.style.display = 'none';
      }
      function up() {
        cleanup();
        if (!state.opened[k]) {
          lid.style.transition = 'transform .25s ease';
          lid.style.transform = ''; tip.style.opacity = '';
          setTimeout(function () { lid.style.transition = ''; }, 260);
          toast(TT('pullMore'));
        }
      }
      function cleanup() {
        lid.removeEventListener('pointermove', mv);
        lid.removeEventListener('pointerup', up);
        lid.removeEventListener('pointercancel', up);
      }
      lid.addEventListener('pointermove', mv);
      lid.addEventListener('pointerup', up);
      lid.addEventListener('pointercancel', up);
    });
  }
  function tubAt(p) {
    var hit = null;
    document.querySelectorAll('#tubs .tub').forEach(function (t) { if (inside(p, t, 10)) hit = t; });
    return hit;
  }
  /* 鸡块：用 nugget.png 切出来的 40 块手绘鸡块，位置沿用原图的排列 */
  var NUG_POS = [[427, 240], [643, 270], [836, 232], [1034, 242], [1283, 239], [1485, 267], [1680, 246], [1863, 259], [1693, 493], [423, 522], [643, 497], [819, 498], [1035, 499], [1268, 522], [1474, 507], [1871, 516], [414, 742], [625, 730], [839, 727], [1030, 732], [1283, 751], [1477, 742], [1669, 739], [1866, 745], [402, 980], [631, 955], [839, 943], [1039, 954], [1276, 966], [1465, 948], [1685, 971], [1882, 962], [406, 1186], [597, 1197], [823, 1174], [1036, 1180], [1278, 1176], [1485, 1177], [1701, 1173], [1892, 1184]];
  var NUG_SCALE = 0.72;
  /* 画布上画鸡块；蘸了调料就在鸡块形状内叠一层调料色（中间浓、边缘淡，露出面衣） */
  /* colors 可以是多种调料：每蘸一种就在不同位置叠一团颜色，混在一起 */
  var COAT_SPOTS = [[0.48, 0.45], [0.3, 0.62], [0.68, 0.32], [0.62, 0.7]];
  function drawNug(cv, img, colors) {
    var c = cv.getContext('2d');
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, cv.width, cv.height);
    c.drawImage(img, 0, 0);
    if (!colors || !colors.length) return;
    c.globalCompositeOperation = 'source-atop';
    var R = Math.max(cv.width, cv.height);
    colors.forEach(function (color, i) {
      var sp = colors.length === 1 ? COAT_SPOTS[0] : COAT_SPOTS[i % 4];
      var g = c.createRadialGradient(cv.width * sp[0], cv.height * sp[1], 0, cv.width * sp[0], cv.height * sp[1], R * (colors.length === 1 ? 0.55 : 0.42));
      g.addColorStop(0, color); g.addColorStop(0.3, color); g.addColorStop(0.85, 'rgba(0,0,0,0)');
      c.globalAlpha = 0.72; c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
    });
    c.globalAlpha = 0.35; c.fillStyle = '#ffffff';
    c.beginPath(); c.ellipse(cv.width * 0.38, cv.height * 0.32, cv.width * 0.13, cv.height * 0.05, -0.5, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
  }
  function coatOf(e) { try { return JSON.parse(e.dataset.coat || '[]'); } catch (x) { return []; } }
  function buildNuggets() {
    var host = $('nuggets');
    NUG_POS.forEach(function (pp, i) {
      var n = el('div', 'nug', host);
      var img = new Image();
      var cv = el('canvas', '', n);
      img.onload = function () {
        cv.width = img.naturalWidth; cv.height = img.naturalHeight;
        n.style.width = Math.round(img.naturalWidth * NUG_SCALE) + 'px';
        drawNug(cv, img);
      };
      img.src = 'img/nugget_' + ('0' + i).slice(-2) + '.png';
      n._img = img; n._cv = cv;
      place(n, Math.round(760 + (pp[0] - 402) * 0.92), Math.round(170 + (pp[1] - 232) * 0.86));
      n.dataset.hx = Math.round(760 + (pp[0] - 402) * 0.92); n.dataset.hy = Math.round(170 + (pp[1] - 232) * 0.86);
      draggable(n, {
        snapBack: false,
        onClick: function (e) { if (e.dataset.ready === '1') { doStamp(e); return true; } return false; },
        onMove: function (p) {
          trayHot(p);
          document.querySelectorAll('#tubs .tub').forEach(function (tb) { tb.classList.toggle('hot', inside(p, tb, 10) && !!state.opened[tb.dataset.k]); });
        },
        onDrop: function (p, e) {
          trayHot(null);
          unready(e); e.style.zIndex = '';
          document.querySelectorAll('#tubs .tub').forEach(function (tb) { tb.classList.remove('hot'); });
          var tb = tubAt(p);
          if (tb) {
            var k = tb.dataset.k;
            if (!state.opened[k]) { shake(tb); toast(TT('openFirst')); return true; }
            var cs = coatOf(e);
            if (cs.indexOf(SAUCES[k].color) === -1) cs.push(SAUCES[k].color);
            e.dataset.coat = JSON.stringify(cs);
            drawNug(e._cv, e._img, cs);
            if (window.SFX) SFX.play('dip'); 
            /* 蘸完稍微弹一下 */
            e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 300 });
            return true;
          }
          if (overTray(p)) return putNugget(e, p);
          return true;
        }
      });
    });
  }
  /* ---------- 鸡块印章 ----------
   * 鸡块看起来各不相同，但印出来只有 4 种基本形（outline_1~4.png）。
   * 第 i 块鸡块印出第 (i % 4) 种。outline 图还没放进来时，先用鸡块轮廓自动生成。 */
  var OUTLINE_FALLBACK = [1, 4, 13, 9];
  /* 每块鸡块对应哪个 outline（0~3 = outline_1~4），按鸡块的轮廓形状自动比对出来 */
  var NUG_TYPE = [0, 3, 0, 0, 1, 3, 2, 3, 1, 3, 2, 2, 1, 3, 0, 3, 3, 2, 1, 1, 3, 2, 1, 0, 3, 1, 2, 1, 3, 2, 3, 2, 3, 0, 0, 1, 0, 1, 2, 1];
  var outlineCache = {};
  function outlineCanvas(type, done) {
    if (outlineCache[type]) return done(outlineCache[type]);
    var im = new Image();
    im.onload = function () {
      var cv = document.createElement('canvas');
      cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      var c = cv.getContext('2d'); c.drawImage(im, 0, 0);
      outlineCache[type] = cv; done(cv);
    };
    im.onerror = function () {
      var src = new Image();
      src.onload = function () { outlineCache[type] = ringFrom(src); done(outlineCache[type]); };
      src.src = 'img/nugget_' + ('0' + OUTLINE_FALLBACK[type]).slice(-2) + '.png';
    };
    im.src = 'img/outline_' + (type + 1) + '.png';
  }
  /* 从鸡块图的轮廓做一圈抖动的线（印章的边） */
  function ringFrom(img) {
    var w = img.naturalWidth, h = img.naturalHeight, pad = 10;
    var cv = document.createElement('canvas'); cv.width = w + pad * 2; cv.height = h + pad * 2;
    var c = cv.getContext('2d');
    c.drawImage(img, pad, pad);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height);
    var er = document.createElement('canvas'); er.width = cv.width; er.height = cv.height;
    var e = er.getContext('2d');
    e.drawImage(cv, 0, 0);
    e.globalCompositeOperation = 'destination-in';
    var k = 7;
    [[k, 0], [-k, 0], [0, k], [0, -k], [k * .7, k * .7], [-k * .7, k * .7], [k * .7, -k * .7], [-k * .7, -k * .7]].forEach(function (o) { e.drawImage(cv, o[0], o[1]); });
    c.globalCompositeOperation = 'destination-out'; c.drawImage(er, 0, 0);
    return cv;
  }
  /* 用调料颜色印出来，带一点印章的斑驳 */
  function stampCanvas(type, colors, seed, done) {
    outlineCanvas(type, function (src) {
      var cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
      var c = cv.getContext('2d');
      var r = rng(seed * 97 + 3);
      /* 先铺颜色：只有一种就是纯色；蘸了几种就是几团颜色混在一起 */
      c.fillStyle = colors[0]; c.fillRect(0, 0, cv.width, cv.height);
      for (var j = 1; j < colors.length; j++) {
        for (var q = 0; q < 3; q++) {
          var gx = r() * cv.width, gy = r() * cv.height, gr = (0.25 + r() * 0.25) * Math.max(cv.width, cv.height);
          var g = c.createRadialGradient(gx, gy, 0, gx, gy, gr);
          g.addColorStop(0, colors[j]); g.addColorStop(0.55, colors[j]); g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
        }
      }
      /* 再用 outline 的线条形状裁出来 */
      c.globalCompositeOperation = 'destination-in'; c.drawImage(src, 0, 0);
      c.globalCompositeOperation = 'destination-out';
      for (var i = 0; i < 90; i++) {
        c.globalAlpha = 0.25 + r() * 0.5;
        c.beginPath(); c.arc(r() * cv.width, r() * cv.height, 1 + r() * 4, 0, Math.PI * 2); c.fill();
      }
      done(cv);
    });
  }
  /* 拖到餐盒上：鸡块就停在放手的地方（浮在餐盒上方），点一下就在这个位置印下去 */
  var FLOOR = { x0: 21, x1: 80, y0: 24, y1: 76 };   /* 餐盒底部（内框）的范围，% */
  var STAMP_W = 12;                                   /* 印子宽度，占餐盒宽度的 % */
  function putNugget(e) {
    if (!coatOf(e).length) { shake(e); toast(TT('dipFirst')); return true; }
    document.querySelectorAll('#nuggets .nug').forEach(function (o) { if (o !== e && o.dataset.ready === '1') sendHome(o); });
    e.style.zIndex = 45;
    e.dataset.ready = '1';
    e.classList.add('ready');
    toast(TT('clickStamp'));
    return true;
  }
  function unready(e) { e.dataset.ready = ''; e.classList.remove('ready'); }
  function sendHome(e) {
    unready(e);
    e.style.zIndex = '';
    flyTo(e, e.dataset.hx, e.dataset.hy, null, function () { e.dataset.locked = ''; });
  }
  function doStamp(e) {
    unready(e);
    e.dataset.locked = '1';
    /* 鸡块中心在餐盒里的位置（%），限制在餐盒底部范围内 */
    var nr = rectOf(e), tr = rectOf(tray);
    var sh = STAMP_W * 1.29 * tr.w / tr.h;
    var cx = (nr.x + nr.w / 2 - tr.x) / tr.w * 100, cy = (nr.y + nr.h / 2 - tr.y) / tr.h * 100;
    cx = Math.max(FLOOR.x0 + STAMP_W / 2, Math.min(FLOOR.x1 - STAMP_W / 2, cx));
    cy = Math.max(FLOOR.y0 + sh / 2, Math.min(FLOOR.y1 - sh / 2, cy));
    var slot = [cx - STAMP_W / 2, cy - sh / 2];
    var idx = [].indexOf.call($('nuggets').children, e);
    var colors = coatOf(e);
    state.nuggetsInTray++;
    /* 往下按（印） → 抬起 → 回到原位，酱用掉了 */
    var a = e.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(40px) scale(.9)' }, { transform: 'translateY(0) scale(1)' }], { duration: 320 });
    setTimeout(function () {
      if (window.SFX) SFX.play('stamp'); 
      stampCanvas(NUG_TYPE[idx], colors, idx + state.nuggetsInTray, function (cv) {
        var ti = trayAdd('', slot[0], slot[1], STAMP_W, 0);
        cv.style.width = '100%'; cv.style.display = 'block';
        ti.appendChild(cv);
        ti.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      });
    }, 150);
    setTimeout(function () {
      drawNug(e._cv, e._img);
      delete e.dataset.coat;
      sendHome(e);
      refreshCounts();
      updateNext();
    }, 340);
  }

  /* ======================================================
   *  4. 土豆泥
   * ====================================================== */
  /* 土豆在原图（土豆泥.jpg）中的位置，往上收一点给说明卡留位置 */
  var POT_POS = [[249, 347], [313, 689], [322, 942], [323, 1113], [329, 496], [407, 307], [451, 722], [483, 959],
                 [500, 1160], [517, 526], [607, 671], [613, 1067], [619, 883], [626, 329], [677, 508], [731, 1004], [751, 744]];
  var MASHERS = ['tiktok', 'openai', 'x', 'youtube'];
  var MASHER_DY = { openai: 7, x: 1, youtube: 28 };   // 让四个手柄的圆钮中心在同一条水平线上
  var s4Built = false;
  builders[4] = function () {
    if (s4Built) return;
    s4Built = true;
    var host = $('potatoes');
    POT_POS.forEach(function (pp, i) {
      var p = el('img', 'potato', host);
      p.src = 'img/potato_' + ('0' + i).slice(-2) + '.png';
      place(p, pp[0], Math.round(190 + (pp[1] - 307) * 0.72));
      p.style.width = 'auto';
      draggable(p, {
        snapBack: false,
        onMove: function (pt) { $('bowl').classList.toggle('hot', inside(pt, $('bowl').firstElementChild, 0)); },
        onDrop: function (pt, e) {
          $('bowl').classList.remove('hot');
          if (inside(pt, $('bowl').firstElementChild, 0)) return potIntoBowl(e);
          return true;
        },
        onClick: function (e) { return potIntoBowl(e); }
      });
    });
    var mh = $('mashers');
    MASHERS.forEach(function (k, i) {
      var m = el('img', 'masher', mh);
      m.src = 'img/masher_' + k + '.png';
      m.dataset.k = k;
      /* 每个压子的图形高低不同，按圆钮位置微调，让四个手柄排成一条直线 */
      var my = 1180 + (MASHER_DY[k] || 0);
      place(m, 1570 + i * 190, my, 170);
      m.dataset.x = 1570 + i * 190; m.dataset.y = my;
      draggable(m, {
        snapBack: false,
        onMove: function (pt) { $('bowl').classList.toggle('hot', inside(pt, $('bowl').firstElementChild, 0)); },
        onDrop: function (pt, e) {
          $('bowl').classList.remove('hot');
          if (inside(pt, $('bowl').firstElementChild, 0)) { park(e); return true; }
          masherHome(e); return true;
        },
        onClick: function (e) { if (e.dataset.parked === '1') press(e); else park(e); return true; }
      });
    });
    refreshCounts();
    draggable($('mashInBowl'), {
      snapBack: true,
      onMove: trayHot,
      onDrop: function (p) { trayHot(null); if (overTray(p)) { mashToTray(); return true; } toast(TT('dragMash')); return false; },
      onClick: function () { mashToTray(); return true; }
    });
  };
  var POT_SLOTS = [[350, 370], [215, 250], [490, 255], [180, 420], [520, 425], [350, 220], [295, 520], [455, 525]];
  function potIntoBowl(e) {
    if (state.mashed) { toast(TT('mashed')); return false; }
    if (state.potsInBowl >= 8) { shake(e); toast(TT('bowlFull')); return false; }
    /* 盆里固定的 8 个位置，土豆分散摆开，不叠在一起 */
    var c = POT_SLOTS[state.potsInBowl];
    var bx = c[0] - e.naturalWidth * 0.4, by = c[1] - e.naturalHeight * 0.4;
    var br = rectOf($('bowl'));
    e.dataset.locked = '1';
    flyTo(e, br.x + bx, br.y + by, null, function () {
      var img = el('img', 'p', $('bowlIn'));
      img.src = e.src; img.style.width = (e.naturalWidth * 0.8) + 'px';
      img.style.left = bx + 'px'; img.style.top = by + 'px';
      e.remove();
      state.potsInBowl++;
      if (window.SFX) SFX.play('potato'); 
      refreshCounts();
      if (state.potsInBowl === 1) toast(TT('pickMasher'));
    });
    return true;
  }
  /* 压子先停在盆的正上方，点一下压一下 */
  function masherHome(m) {
    m.dataset.parked = ''; m.classList.remove('ready');
    m.style.transition = 'left .25s ease, top .25s ease';
    m.style.left = m.dataset.x + 'px'; m.style.top = (m.dataset.y || 1180) + 'px'; m.style.zIndex = '';
    setTimeout(function () { m.style.transition = ''; }, 260);
  }
  function park(m) {
    if (state.mashed) { masherHome(m); toast(TT('alreadyMash')); return; }
    if (!state.potsInBowl) { masherHome(m); shake($('bowl')); toast(TT('potFirst')); return; }
    if (state.masher && state.masher !== m.dataset.k) { masherHome(m); toast(TT('sameMasher')); return; }
    document.querySelectorAll('#mashers .masher').forEach(function (o) { if (o !== m && o.dataset.parked === '1') masherHome(o); });
    var br = rectOf($('bowl'));
    m.style.transition = 'left .25s ease, top .25s ease';
    m.style.left = (br.x + br.w / 2 - 85) + 'px';
    m.style.top = (br.y + br.h / 2 - 230) + 'px';
    m.style.zIndex = 40;
    m.dataset.parked = '1';
    if (window.SFX) SFX.play('park'); 
    setTimeout(function () { m.style.transition = ''; m.classList.add('ready'); }, 260);
    toast(TT('pickMasher'));
  }
  function press(m) {
    if (state.mashed || m.dataset.busy === '1') return;
    state.masher = m.dataset.k;
    m.dataset.busy = '1';
    m.classList.remove('ready');
    m.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(150px) scale(.92)' }, { transform: 'translateY(0)' }], { duration: 360 });
    setTimeout(function () {
      if (window.SFX) SFX.play('mash'); 
      state.presses++;
      var k = Math.min(state.presses / 3, 1);
      $('bowlIn').querySelectorAll('img.p').forEach(function (p, i) {
        p.style.transform = 'scale(' + (1 + 0.35 * k) + ',' + (1 - 0.55 * k) + ') rotate(' + ((i % 2 ? 1 : -1) * 8 * k) + 'deg)';
        if (state.presses >= 3) p.style.opacity = '0';
      });
    }, 170);
    setTimeout(function () {
      m.dataset.busy = '';
      if (state.presses >= 3) { finishMash(); masherHome(m); }
      else { toast(TT('pressMore', 3 - state.presses)); m.classList.add('ready'); }
    }, 380);
  }
  function finishMash() {
    state.mashed = true;
    setTimeout(function () { if (window.SFX) SFX.play('mashed'); }, 120);
    var mi = $('mashInBowl');
    mi.innerHTML = MASH_IMG;
    mi.classList.add('on');
    refreshCounts();
    toast(TT('allSame'));
  }
  function mashToTray() {
    if (!state.mashed || state.done) return;
    state.done = true;
    var mi = $('mashInBowl');
    mi.classList.remove('on');
    trayAdd(MASH_IMG, 61, 40, 18, 0);
    if (window.SFX) SFX.play('scoop'); 
    setTimeout(finishGame, 600);
  }

  /* ======================================================
   *  5. 完成
   * ====================================================== */
  function finishGame() {
    clearTimeout(toastT); $('toast').classList.remove('on');
    go(5, 'fwd');
    if (window.SFX) SFX.play('done'); 
    tray.classList.add('on');
    place(tray, 560, 330, 1300);
    tray.style.height = (1300 * 404 / 500) + 'px';
  }
  builders[5] = function () {};
  function resetGame() {
    resetState();
    trayItems.innerHTML = '';
    place(tray, 960, TRAY_Y, 500); tray.style.height = '404px';
    tray.classList.remove('on');
    pileBuilt = false; $('pile').innerHTML = '';
    s3BuiltFor = ''; $('tubs').innerHTML = ''; $('nuggets').innerHTML = '';
    s4Built = false; $('potatoes').innerHTML = ''; $('mashers').innerHTML = ''; $('bowlIn').innerHTML = '';
    $('mashInBowl').innerHTML = ''; $('mashInBowl').classList.remove('on');
  }
  /* 截图：把配餐完成的画面（不含按钮和返回键）存成一张 PNG */
  $('saveBtn').addEventListener('click', function () {
    var btn = this;
    if (btn.disabled || !window.html2canvas) return;
    btn.disabled = true;
    if (window.SFX) SFX.play('shutter'); 
    window.html2canvas(stage, {
      backgroundColor: '#ffffff', scale: 1, useCORS: true, logging: false,
      width: 2420, height: 1668, windowWidth: 2420, windowHeight: 1668, x: 0, y: 0, scrollX: 0, scrollY: 0,
      ignoreElements: function (el) { return el.classList && (el.classList.contains('btns') || el.id === 'toast' || el.id === 'next' || el.id === 'langbar'); },
      onclone: function (doc) {
        var s = doc.getElementById('stage');
        s.style.transition = 'none'; s.style.transform = 'none';
        s.style.left = '0'; s.style.top = '0'; s.style.position = 'absolute';
        doc.body.style.overflow = 'visible';
        /* 克隆出来的页面会重新播放进场动画（从透明开始），截图前先关掉 */
        var st = doc.createElement('style');
        st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
        doc.head.appendChild(st);
      }
    }).then(function (canvas) {
      var name = 'bento-' + new Date().toISOString().slice(0, 10) + '.png';
      canvas.toBlob(function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        /* 按钮上短暂显示「已保存」，不挡住标题 */
        var label = function (txt) {
          var sk = btn.querySelector('svg.sketch');
          btn.style.minWidth = btn.offsetWidth + 'px';
          btn.textContent = txt; if (sk) btn.appendChild(sk);
        };
        label(TT('saved'));
        setTimeout(function () { label(TT('save')); btn.style.minWidth = ''; btn.disabled = false; }, 1600);
      }, 'image/png');
    }).catch(function () { btn.disabled = false; });
  });
  $('againBtn').addEventListener('click', function () { resetGame(); go(1, 'fwd'); });
  $('hallBtn').addEventListener('click', function () { resetGame(); go(0, 'back'); });
  $('homeBtn').addEventListener('click', function () { leave(); });

  /* ======================================================
   *  返回键 + 与主页衔接的缩放过渡（和 ANXIEPPY 用同一个标记）
   * ====================================================== */
  function leave() {
    try { sessionStorage.setItem('anx_nav', 'back'); } catch (e) {}
    stage.style.transition = 'transform .10s ease, opacity .10s ease';
    stage.style.transform = 'translate(-50%, -50%) scale(' + (scale * 0.88) + ')';
    stage.style.opacity = '0';
    setTimeout(function () { location.href = document.body.dataset.home || '../index.html'; }, 100);
  }
  $('backbtn').addEventListener('click', function () {
    if ($('info').classList.contains('on')) { hideInfo(); return; }
    if (cur <= 0) leave();
    else if (cur === 5) { resetGame(); go(0, 'back'); }
    else go(cur - 1, 'back');
  });

  /* 从主页点进来：放大进场 */
  (function entrance() {
    var dir = null;
    try { dir = sessionStorage.getItem('anx_nav'); sessionStorage.removeItem('anx_nav'); } catch (e) {}
    if (!dir) return;
    var from = dir === 'back' ? 1.12 : 0.9;
    stage.style.transform = 'translate(-50%, -50%) scale(' + (scale * from) + ')';
    stage.style.opacity = '0';
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        stage.style.transition = 'transform .10s ease, opacity .10s ease';
        fit(); stage.style.opacity = '1';
        setTimeout(function () { stage.style.transition = ''; }, 180);
      });
    });
  })();
  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted) { stage.style.transition = ''; stage.style.opacity = '1'; fit(); }
  });

  /* 开始：默认展厅；地址带 #t1~#t4 时直接到对应桌子（方便调试） */
  var m = /#t(\d)/.exec(location.hash);
  var start = m ? Math.min(4, +m[1]) : 0;
  if (start >= 1) { state.box = true; }
  if (start >= 3 && !state.sauces.length) { state.sauces = ['youtube', 'openai', 'xhs']; state.sauces.forEach(function (k, i) {
    trayAdd('<img src="img/sauce_' + k + '.png" style="width:100%;display:block">', SAUCE_SLOTS[i][0], SAUCE_SLOTS[i][1], 15, 0); }); }
  /* 说明卡的手绘边框：两层抖动线条，像用笔描了两遍 */
  function sketchRect(r, w, h, jit) {
    var pts = [], step = 40, x, y;
    function j() { return (r() - 0.5) * jit; }
    for (x = 0; x <= w; x += step) pts.push([x + j(), j()]);
    for (y = step; y <= h; y += step) pts.push([w + j(), y + j()]);
    for (x = w - step; x >= 0; x -= step) pts.push([x + j(), h + j()]);
    for (y = h - step; y > 0; y -= step) pts.push([j(), y + j()]);
    return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L') + ' Z';
  }
  function sketchOn(c, seed, fill, ink) {
    var w = c.offsetWidth, h = c.offsetHeight;
    if (!w || !h || c.dataset.sk === w + 'x' + h) return;
    c.dataset.sk = w + 'x' + h;
    var old = c.querySelector('svg.sketch'); if (old) old.remove();
    var r = rng(seed);
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'sketch');
    svg.setAttribute('viewBox', '-10 -10 ' + (w + 20) + ' ' + (h + 20));
    svg.style.cssText = 'position:absolute;left:-10px;top:-10px;width:' + (w + 20) + 'px;height:' + (h + 20) + 'px;overflow:visible;z-index:-1;pointer-events:none';
    svg.innerHTML =
      '<path d="' + sketchRect(r, w, h, 6) + '" fill="' + (fill || '#fffdf8') + '" stroke="' + (ink || '#6e6160') + '" stroke-width="4.5" stroke-linejoin="round"/>' +
      '<path d="' + sketchRect(r, w, h, 9) + '" fill="none" stroke="' + (ink || '#6e6160') + '" stroke-width="2" opacity=".55" stroke-linejoin="round"/>';
    c.insertBefore(svg, c.firstChild);
  }
  window.__sketch = function (el, seed) { el.dataset.sk = ''; requestAnimationFrame(function () { sketchOn(el, seed); }); };
  function drawCards() {
    document.querySelectorAll('.btns button').forEach(function (b, i) { sketchOn(b, 70 + i, b.classList.contains('main') ? '#f0675f' : '#fffdf8'); });
    document.querySelectorAll('.card').forEach(function (c, i) {
      var w = c.offsetWidth, h = c.offsetHeight;
      if (!w || !h) return;
      if (c.dataset.sk === w + 'x' + h) return;
      c.dataset.sk = w + 'x' + h;
      var old = c.querySelector('svg.sketch'); if (old) old.remove();
      var r = rng(31 + i * 17);
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'sketch');
      svg.setAttribute('viewBox', '-10 -10 ' + (w + 20) + ' ' + (h + 20));
      svg.style.inset = '-10px'; svg.style.width = (w + 20) + 'px'; svg.style.height = (h + 20) + 'px';
      svg.innerHTML =
        '<path d="' + sketchRect(r, w, h, 6) + '" fill="#fffdf8" stroke="#6e6160" stroke-width="4.5" stroke-linejoin="round"/>' +
        '<path d="' + sketchRect(r, w, h, 9) + '" fill="none" stroke="#6e6160" stroke-width="2" opacity=".55" stroke-linejoin="round"/>';
      c.insertBefore(svg, c.firstChild);
    });
  }
  var _go = go;
  go = function (n, dir) { _go(n, dir); requestAnimationFrame(drawCards); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawCards);
  var _apply = applyLang;
  applyLang = function () { _apply(); requestAnimationFrame(drawCards); };

  applyLang();
  go(start);
})();
