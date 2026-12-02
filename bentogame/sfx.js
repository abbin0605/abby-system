/* 便当小游戏的音效
 * 所有声音都是用浏览器的 Web Audio 当场合成的，没有用任何音频文件，所以没有版权问题，也不用额外加载。
 * 用法：SFX.play('tear') 等。声音都很短、很轻。
 * 浏览器规定要等用户第一次点击之后才能出声，所以在第一次按下时才建立音频。 */
(function () {
  var ctx = null, master = null, noiseBuf = null, bus = null;
  var VOLUME = 0.6;   // 总音量（之前 0.38，在笔记本上偏小）

  function init() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);
    /* 一秒钟的白噪声，撕、蘸、压这些“沙沙/噗”的声音都从它滤出来 */
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function unlock() { if (init() && ctx.state === 'suspended') ctx.resume(); }
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  /* ---------- 小工具 ---------- */
  function gainEnv(t, peak, attack, decay) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(bus || master);
    return g;
  }
  function noise(t, dur, filterType, freq, q, peak, attack, freqEnd) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter();
    f.type = filterType; f.frequency.setValueAtTime(freq, t); f.Q.value = q || 1;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    var g = gainEnv(t, peak, attack || 0.005, dur);
    src.connect(f); f.connect(g);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }
  function tone(t, type, f0, f1, dur, peak, attack) {
    var o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var g = gainEnv(t, peak, attack || 0.004, dur);
    o.connect(g);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /* ---------- 各个步骤的声音 ---------- */
  var SOUNDS = {
    /* 选中、拿起东西：很轻的一声塑料“嗒” */
    pick: function (t) { noise(t, 0.018, 'bandpass', 3200, 2.5, 0.12, 0.001); },
    /* 塑料餐盒放到纸板桌面上：清脆的塑料“咔哒”+ 纸板闷闷的托底，没有弹跳感 */
    box: function (t) {
      noise(t, 0.035, 'bandpass', 2600, 3, 0.4, 0.001);
      noise(t + 0.012, 0.03, 'bandpass', 4200, 4, 0.18, 0.001);
      noise(t, 0.06, 'lowpass', 500, 0.7, 0.35, 0.002);
      noise(t + 0.05, 0.02, 'bandpass', 2900, 3, 0.12, 0.001);     // 轻轻再磕一下
    },
    /* 塑料酱料包放到纸板上：薄塑料的“嗒”+ 一点点窸窣 */
    sauce: function (t) {
      noise(t, 0.03, 'bandpass', 1800, 1.5, 0.35, 0.001);
      noise(t, 0.05, 'lowpass', 450, 0.7, 0.2, 0.002);
      for (var i = 0; i < 4; i++) noise(t + 0.02 + Math.random() * 0.06, 0.008, 'highpass', 5000, 1, 0.08, 0.001);
    },
    /* 撕开塑料酱料包：先被拉紧的几声细碎“吱”，再一下清脆的“嘶啦”薄膜撕裂 */
    tear: function (t) {
      var i, ti;
      for (i = 0; i < 6; i++) {                       // 拉紧时的塑料细响
        ti = t + i * 0.018 + Math.random() * 0.008;
        noise(ti, 0.006, 'bandpass', 3500 + Math.random() * 2500, 4, 0.06 + Math.random() * 0.05, 0.0008);
      }
      var t2 = t + 0.11;
      for (i = 0; i < 40; i++) {                      // 撕裂：密集、越来越快的高频颗粒
        ti = t2 + 0.2 * Math.pow(i / 40, 0.8) + Math.random() * 0.004;
        noise(ti, 0.004 + Math.random() * 0.004, 'highpass', 4000 + Math.random() * 4000, 0.8, 0.12 + Math.random() * 0.2, 0.0005);
      }
      noise(t2, 0.2, 'bandpass', 6000, 0.8, 0.07, 0.02);   // 薄膜的“嘶”
    },
    /* 鸡块蘸酱：轻轻一点酥脆声，然后是明显的湿黏声——按进浓稠酱里的“咕叽”，
     * 再把鸡块拔出来时酱拉丝、吸住的“啵——啾”，中间夹着几个黏泡 */
    dip: function (t) {
      var i;
      for (i = 0; i < 3; i++) {                                           // 很轻的酥脆碰触
        noise(t + i * 0.01, 0.005, 'bandpass', 3000 + Math.random() * 2000, 2, 0.04, 0.0008);
      }
      var t1 = t + 0.03;                                                  // 按进酱里：几层共鸣的“咕叽”
      noise(t1, 0.14, 'bandpass', 380, 9, 0.38, 0.02, 230);
      noise(t1 + 0.03, 0.12, 'bandpass', 620, 10, 0.26, 0.015, 380);
      noise(t1, 0.18, 'lowpass', 700, 5, 0.22, 0.03, 200);
      for (i = 0; i < 5; i++) {                                           // 黏黏的小泡
        var tb = t1 + 0.05 + Math.random() * 0.25;
        var f = 350 + Math.random() * 350;
        noise(tb, 0.03, 'bandpass', f, 16, 0.12 + Math.random() * 0.08, 0.004, f * 1.8);
      }
      var t2 = t + 0.24;                                                  // 拔出来：酱被拉长、吸住
      noise(t2, 0.22, 'bandpass', 280, 11, 0.32, 0.06, 900);
      noise(t2 + 0.05, 0.16, 'bandpass', 500, 13, 0.18, 0.05, 1300);
      noise(t2 + 0.2, 0.04, 'bandpass', 900, 14, 0.14, 0.004, 1500);      // 最后断开的“啾”
    },
    /* 鸡块像印章一样印在纸上：橡皮章压到纸上的闷“啪”，抬起时纸轻轻“嗒” */
    stamp: function (t) {
      noise(t, 0.035, 'lowpass', 700, 0.8, 0.5, 0.001);
      noise(t, 0.03, 'bandpass', 2200, 1.2, 0.22, 0.001);
      noise(t + 0.12, 0.02, 'bandpass', 2600, 2, 0.08, 0.001);   // 抬起时和纸分开
    },
    /* 土豆放进盆里：沉沉的、闷闷的一声“噗”，没有金属声。
     * 笔记本喇叭放不出很低的低音，所以闷声主要放在 300–700Hz，小喇叭也听得到 */
    potato: function (t) {
      noise(t, 0.09, 'lowpass', 650, 1.2, 0.9, 0.003, 260);
      noise(t, 0.07, 'bandpass', 420, 1.8, 0.7, 0.003, 300);
      noise(t, 0.03, 'bandpass', 1000, 1.2, 0.18, 0.002);
    },
    /* 压子停到盆上方 */
    park: function (t) { noise(t, 0.12, 'bandpass', 900, 0.8, 0.12, 0.04, 1800); },
    /* 压一下土豆：软软黏黏的“咕叽”，带一点碎碎的颗粒感，没有弹跳的“咚” */
    mash: function (t) {
      /* 被压扁时挤出来的湿润声：几下很短的、往下滑的低通噪声 */
      for (var i = 0; i < 5; i++) {
        var ti = t + i * 0.045 + Math.random() * 0.02;
        noise(ti, 0.07 + Math.random() * 0.04, 'bandpass', 500 + Math.random() * 500, 6, 0.22 + Math.random() * 0.12, 0.008, 180 + Math.random() * 80);
      }
      /* 整体的“噗嗤”：从中频慢慢变闷 */
      noise(t, 0.32, 'lowpass', 1300, 2, 0.28, 0.03, 220);
      /* 碎碎的土豆颗粒 */
      for (var j = 0; j < 9; j++) {
        noise(t + 0.03 + Math.random() * 0.25, 0.015, 'bandpass', 1800 + Math.random() * 1600, 3, 0.05 + Math.random() * 0.05, 0.002);
      }
    },
    /* 土豆泥压好了：一声更长、更软的“咕叽” */
    mashed: function (t) {
      noise(t, 0.35, 'lowpass', 1100, 3, 0.35, 0.03, 160);
      for (var i = 0; i < 4; i++) noise(t + 0.05 + i * 0.06, 0.08, 'bandpass', 450 + Math.random() * 300, 7, 0.18, 0.008, 200);
    },
    /* 土豆泥盛进塑料餐盒：软的“啪嗒” */
    scoop: function (t) {
      noise(t, 0.1, 'lowpass', 800, 2, 0.4, 0.004, 220);
      noise(t + 0.02, 0.06, 'bandpass', 600, 6, 0.2, 0.006, 300);
    },
    /* 配餐完成：两声轻轻的叮 */
    done: function (t) {
      tone(t, 'sine', 784, 0, 0.5, 0.22, 0.005);
      tone(t, 'sine', 1568, 0, 0.3, 0.05, 0.005);
      tone(t + 0.16, 'sine', 1047, 0, 0.7, 0.22, 0.005);
      tone(t + 0.16, 'sine', 2094, 0, 0.4, 0.05, 0.005);
    },
    /* 不行的时候：两下轻轻的木头“嗒嗒” */
    nope: function (t) {
      noise(t, 0.03, 'bandpass', 900, 5, 0.25, 0.001);
      noise(t + 0.09, 0.03, 'bandpass', 800, 5, 0.2, 0.001);
    },
    /* 翻到下一张桌子 / 普通按钮 */
    next: function (t) { noise(t, 0.16, 'bandpass', 700, 0.7, 0.1, 0.05, 2200); },
    click: function (t) { tone(t, 'sine', 1200, 900, 0.04, 0.12); },
    /* 截图：相机快门 */
    shutter: function (t) {
      noise(t, 0.04, 'highpass', 2500, 0.7, 0.35);
      noise(t + 0.07, 0.05, 'bandpass', 1800, 1.5, 0.3);
    }
  };

  /* 每个声音单独的音量倍数：窄带滤波会让声音变得很小，这里按实测把它们拉到差不多的响度 */
  var LEVEL = { pick: 7.3, box: 8.3, sauce: 7.1, tear: 2.9, dip: 12.5, stamp: 6.2, potato: 5, park: 10.0, mash: 8.3, mashed: 6.2, scoop: 8.3, done: 2.1, nope: 14, next: 7.3, shutter: 1.8 };

  window.SFX = {
    play: function (name) {
      if (!SOUNDS[name] || !init()) return;
      if (ctx.state === 'suspended') ctx.resume();
      bus = ctx.createGain();
      bus.gain.value = LEVEL[name] || 1;
      bus.connect(master);
      try { SOUNDS[name](ctx.currentTime + 0.005); } catch (e) {}
      bus = null;
    }
  };
})();
