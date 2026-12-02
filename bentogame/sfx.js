/* 便当小游戏的音效
 * 所有声音都是用浏览器的 Web Audio 当场合成的，没有用任何音频文件，所以没有版权问题，也不用额外加载。
 * 用法：SFX.play('tear') 等。声音都很短、很轻。
 * 浏览器规定要等用户第一次点击之后才能出声，所以在第一次按下时才建立音频。 */
(function () {
  var ctx = null, master = null, noiseBuf = null;
  var VOLUME = 0.38;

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
    g.connect(master);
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
    /* 轻轻拿起东西 */
    pick: function (t) { tone(t, 'sine', 900, 1300, 0.06, 0.12); },
    /* 塑料餐盒放到桌上：空心的“咚” */
    box: function (t) {
      tone(t, 'triangle', 190, 120, 0.16, 0.55);
      noise(t, 0.08, 'bandpass', 1400, 1.2, 0.25);
    },
    /* 酱料包落进餐盒：软软的“啪” */
    sauce: function (t) {
      noise(t, 0.09, 'lowpass', 2200, 0.8, 0.45, 0.003, 500);
      tone(t, 'sine', 260, 180, 0.07, 0.25);
    },
    /* 撕开酱料包：一串细碎的“嘶啦” */
    tear: function (t) {
      for (var i = 0; i < 14; i++) {
        var ti = t + i * 0.022 + Math.random() * 0.01;
        noise(ti, 0.03, 'bandpass', 2600 + Math.random() * 2200, 2.5, 0.22 + Math.random() * 0.2, 0.002);
      }
      noise(t, 0.34, 'highpass', 3000, 0.7, 0.08, 0.02);
    },
    /* 鸡块蘸酱：黏黏的“啵唧” */
    dip: function (t) {
      tone(t, 'sine', 520, 170, 0.12, 0.35, 0.006);
      noise(t + 0.02, 0.12, 'lowpass', 1200, 4, 0.3, 0.01, 300);
    },
    /* 鸡块印在餐盒里：闷闷的“噗” + 一点黏 */
    stamp: function (t) {
      tone(t, 'sine', 150, 70, 0.16, 0.6, 0.003);
      noise(t, 0.1, 'lowpass', 900, 1, 0.35, 0.003, 250);
      noise(t + 0.09, 0.08, 'bandpass', 1800, 3, 0.1, 0.01);
    },
    /* 土豆放进盆里：落在盆里的“咕咚” */
    potato: function (t) {
      tone(t, 'sine', 340, 140, 0.14, 0.5, 0.003);
      noise(t, 0.05, 'bandpass', 2400, 2, 0.18);
      tone(t + 0.07, 'sine', 240, 120, 0.08, 0.15);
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
    /* 土豆泥压好了 */
    mashed: function (t) {
      noise(t, 0.3, 'lowpass', 1200, 4, 0.4, 0.02, 150);
      tone(t + 0.05, 'sine', 330, 495, 0.18, 0.12, 0.02);
    },
    /* 土豆泥盛进餐盒：软软的“啪嗒” */
    scoop: function (t) {
      noise(t, 0.12, 'lowpass', 1400, 2, 0.4, 0.004, 300);
      tone(t, 'sine', 200, 110, 0.12, 0.35);
    },
    /* 配餐完成：两声轻轻的叮 */
    done: function (t) {
      tone(t, 'sine', 784, 0, 0.5, 0.22, 0.005);
      tone(t, 'sine', 1568, 0, 0.3, 0.05, 0.005);
      tone(t + 0.16, 'sine', 1047, 0, 0.7, 0.22, 0.005);
      tone(t + 0.16, 'sine', 2094, 0, 0.4, 0.05, 0.005);
    },
    /* 不行的时候：轻轻的“嘟” */
    nope: function (t) { tone(t, 'triangle', 220, 180, 0.12, 0.2); },
    /* 翻到下一张桌子 / 普通按钮 */
    next: function (t) { noise(t, 0.16, 'bandpass', 700, 0.7, 0.1, 0.05, 2200); },
    click: function (t) { tone(t, 'sine', 1200, 900, 0.04, 0.12); },
    /* 截图：相机快门 */
    shutter: function (t) {
      noise(t, 0.04, 'highpass', 2500, 0.7, 0.35);
      noise(t + 0.07, 0.05, 'bandpass', 1800, 1.5, 0.3);
    }
  };

  window.SFX = {
    play: function (name) {
      if (!SOUNDS[name] || !init()) return;
      if (ctx.state === 'suspended') ctx.resume();
      try { SOUNDS[name](ctx.currentTime + 0.005); } catch (e) {}
    }
  };
})();
