/* ============ ANXIEPPY 共通脚本 ============
 * 1) 舞台缩放：
 *    - fit 模式（店面/店内/柜台）：整张图完整居中显示
 *    - scroll 模式（说明/传单/菜单/作品页）：整宽显示，可向下滚动
 * 2) 页面背景色：自动取图片左上角像素的颜色（透明则用白色），
 *    让整页背景和图片底色一致、不突兀
 * 3) 全站语言切换（左上角，localStorage 记忆，任意页面可切换）
 *    - 日语 = 原图打字文字，不覆盖
 *    - 中文/英文 = 白底覆盖层盖住打字部分，显示译文（位置与原文相同）
 *    - 手写部分永远保持原样，不翻译
 */
(function () {
  var LS_KEY = 'anxieppy_lang';

  /* ---------- 打字文本的译文（key 对应各页 .tr 的 data-key） ---------- */
  var I18N = {
    /* 查看作品说明2：左侧打字段落 */
    about2_p: {
      zh: '我在3月末来到日本，开始了留学生活。每天语言学校的学习，加上升学的压力，让我的掉发急剧增多。焦虑无穷无尽，但与此同时，我开始想：「不如把这些掉落的头发收集起来，让它不再是焦虑，而是变成一件有点好玩的事？」于是，从这个想法出发，「贩卖焦虑」这个项目诞生了。',
      en: 'I arrived in Japan at the end of March to begin my life as an international student. With daily studies at language school and the pressure of getting into graduate school, my hair began falling out rapidly. The anxiety felt endless — yet at the same time I started to think: “What if I collected this fallen hair and turned it into something a little fun, rather than a source of anxiety?” That idea became the starting point of this project: “Selling Anxiety.”'
    },

    /* 说明3、传单2、传单3 为整图替换，不走文字覆盖 */

    /* 传单页1：左下角小字说明 */
    flyer1_cap: {
      zh: '在秋叶原的快闪店',
      en: 'The pop-up store in Akihabara'
    }
  };

  /* ---------- 舞台缩放 ---------- */
  function fit() {
    var stage = document.getElementById('stage');
    if (!stage) return;
    var vw = window.innerWidth, vh = window.innerHeight;

    if (document.body.classList.contains('scroll')) {
      /* 整宽显示，短于一屏时垂直居中，长于一屏时向下滚动 */
      stage.style.width = vw + 'px';
      stage.style.fontSize = (vw / 100) + 'px';
      var h = stage.offsetHeight;
      stage.style.marginTop = Math.max(0, (vh - h) / 2) + 'px';
    } else {
      var img = stage.querySelector('img.page');
      if (!img || !img.naturalWidth) return;
      var ratio = img.naturalWidth / img.naturalHeight;
      var w = vw, h2 = vw / ratio;
      if (h2 > vh) { w = vh * ratio; }
      stage.style.width = w + 'px';
      stage.style.fontSize = (w / 100) + 'px';
    }
    refreshTr();
  }

  /* ---------- 页面过渡动画：点击放大进入，返回缩小退出 ---------- */
  var NAV_KEY = 'anx_nav', NAV_MS = 100;

  function scrollTopNow() {
    return (document.scrollingElement ? document.scrollingElement.scrollTop : 0) ||
           document.body.scrollTop || 0;
  }

  /* 离场动画后跳转。dir: 'fwd' 放大 / 'back' 缩小；ox/oy 为缩放中心（视口坐标） */
  function navigateWithZoom(go, dir, ox, oy) {
    try { sessionStorage.setItem(NAV_KEY, dir); } catch (e) {}
    var b = document.body, st = scrollTopNow();
    if (ox != null) {
      b.style.transformOrigin = ox + 'px ' + (oy + st) + 'px';
    } else {
      b.style.transformOrigin = '50% ' + (st + window.innerHeight / 2) + 'px';
    }
    b.classList.add('nav-anim');
    requestAnimationFrame(function () {
      b.classList.add(dir === 'back' ? 'nav-out-back' : 'nav-out-fwd');
    });
    setTimeout(go, NAV_MS);
  }

  /* 进场动画（读取上一页留下的方向标记） */
  function playEntrance() {
    var dir = null;
    try { dir = sessionStorage.getItem(NAV_KEY); sessionStorage.removeItem(NAV_KEY); } catch (e) {}
    if (!dir) return;
    var b = document.body;
    b.style.transformOrigin = '50% ' + (window.innerHeight / 2) + 'px';
    b.classList.add(dir === 'back' ? 'nav-in-back' : 'nav-in-fwd');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        b.classList.add('nav-anim');
        b.classList.remove('nav-in-back', 'nav-in-fwd');
        setTimeout(function () {
          b.classList.remove('nav-anim');
          b.style.transformOrigin = '';
        }, NAV_MS + 80);
      });
    });
  }

  /* 从缓存返回（bfcache）时清掉残留的离场状态 */
  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted) {
      var b = document.body;
      b.classList.remove('nav-anim', 'nav-out-fwd', 'nav-out-back', 'nav-in-fwd', 'nav-in-back');
      b.style.transformOrigin = '';
    }
  });

  /* ---------- 页面背景色 = 图片左上角像素色（透明 → 白色） ---------- */
  function sampleBg() {
    var img = document.querySelector('#stage img.page');
    if (!img) return;
    try {
      var c = document.createElement('canvas');
      c.width = 6; c.height = 6;
      var ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      var d = ctx.getImageData(3, 3, 1, 1).data;
      var col = (d[3] < 200) ? '#ffffff' : 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
      document.body.style.background = col;
      document.documentElement.style.background = col; /* 过渡动画时露出的底也保持同色 */
    } catch (e) {
      /* file:// 打开时 canvas 可能受限：退回到 data-bg 或白色 */
      var fb = document.body.dataset.bg || '#ffffff';
      document.body.style.background = fb;
      document.documentElement.style.background = fb;
    }
  }

  /* ---------- 译文自动缩小字号：保证装进和原文一样大的框里，不会溢出盖到照片 ---------- */
  function shrinkToFit(el) {
    if (el.clientHeight < 5 || el.clientWidth < 5) return; /* 图片尚未加载完，稍后再算 */
    if (!el.dataset.fs) {
      var m = /font-size:\s*([\d.]+)em/.exec(el.getAttribute('style') || '');
      el.dataset.fs = m ? m[1] : '1';
    }
    var base = parseFloat(el.dataset.fs);
    var f = 1, guard = 0;
    el.style.fontSize = base + 'em';
    while ((el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) &&
           f > 0.5 && guard < 24) {
      f -= 0.04; guard++;
      el.style.fontSize = (base * f) + 'em';
    }
  }
  function refreshTr() {
    document.querySelectorAll('.tr').forEach(function (el) {
      if (el.style.display !== 'none' && el.innerHTML) shrinkToFit(el);
    });
  }

  /* ---------- 语言切换 ---------- */
  var LANG_ORDER = ['ja', 'zh', 'en'];          /* 点击循环：日 → 中 → 英 → 日 */
  var LANG_ICON  = { ja: '日语.png', zh: '中文.png', en: '英语.png' };
  var LANG_NAME  = { ja: '日本語', zh: '中文', en: 'English' };
  var currentLang = 'ja';

  function applyLang(lang) {
    currentLang = lang;
    try { localStorage.setItem(LS_KEY, lang); } catch (e) {}

    /* 1) 文字覆盖层 */
    document.querySelectorAll('.tr').forEach(function (el) {
      var t = I18N[el.dataset.key];
      if (lang === 'ja' || !t) {
        el.style.display = 'none';
      } else {
        el.innerHTML = t[lang] || '';
        el.style.display = 'block';
        shrinkToFit(el);
      }
    });

    /* 2) 有语言版本的整图直接换图（如传单2、3） */
    document.querySelectorAll('img.page[data-zh]').forEach(function (im) {
      var f = im.getAttribute('data-' + lang) || im.getAttribute('data-ja');
      if (f && im.getAttribute('src') !== f) im.setAttribute('src', f);
    });

    /* 3) 更新循环按钮的图标为当前语言 */
    var btn = document.getElementById('langcycle');
    if (btn) {
      btn.querySelector('img').src = LANG_ICON[lang];
      btn.title = LANG_NAME[lang];
    }
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  }

  /* ---------- 注入左上角操作栏：返回键在最前 + 三个语言图标 ---------- */
  function buildUI() {
    var bar = document.createElement('div');
    bar.id = 'langbar';

    var back = document.createElement('a');
    back.id = 'backbtn';
    back.textContent = '←';
    back.title = document.body.dataset.home ? 'HOME' : '返回';
    back.addEventListener('click', function () {
      navigateWithZoom(function () {
        var home = document.body.dataset.home;
        if (home) { location.href = home; }
        else if (history.length > 1) { history.back(); }
        else { location.href = 'index.html'; }
      }, 'back');
    });
    bar.appendChild(back);

    /* 单个语言按钮：显示当前语言，点一下切到下一个（日 → 中 → 英 → 日） */
    var b = document.createElement('button');
    b.id = 'langcycle';
    var im = document.createElement('img');
    im.alt = '切换语言';
    b.appendChild(im);
    b.addEventListener('click', function () {
      var next = LANG_ORDER[(LANG_ORDER.indexOf(currentLang) + 1) % LANG_ORDER.length];
      applyLang(next);
    });
    bar.appendChild(b);
    document.body.appendChild(bar);
  }

  document.addEventListener('DOMContentLoaded', function () {
    buildUI();
    playEntrance();

    /* 热区点击：向点击的地方放大进入 */
    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a.hot') : null;
      if (!a) return;
      e.preventDefault();
      var r = a.getBoundingClientRect();
      var href = a.getAttribute('href');
      navigateWithZoom(function () { location.href = href; }, 'fwd',
                       r.left + r.width / 2, r.top + r.height / 2);
    });

    var imgs = document.querySelectorAll('#stage img.page');
    imgs.forEach(function (im) {
      /* 始终监听：切换语言换图后也要重新排版 */
      im.addEventListener('load', fit);
    });
    var first = imgs[0];
    if (first) {
      if (first.complete) { fit(); sampleBg(); }
      else first.addEventListener('load', function () { fit(); sampleBg(); });
    }
    window.addEventListener('resize', fit);
    window.addEventListener('load', fit);

    var lang = 'ja';
    try { lang = localStorage.getItem(LS_KEY) || 'ja'; } catch (e) {}
    applyLang(lang);
  });
})();
