/* 语音、提示音和屏幕常亮。iOS 要求第一次发声必须发生在用户点击里，所以 unlock() 要在点按“开始”时调用。 */
(function (root) {
  'use strict';

  var synth = root.speechSynthesis || null;
  var zhVoice = null;
  var audioCtx = null;

  function pickVoice() {
    if (!synth) return;
    var voices = synth.getVoices() || [];
    var pref = ['zh-CN', 'zh_CN', 'cmn-Hans-CN', 'zh-Hans', 'zh-TW', 'zh-HK', 'zh'];
    for (var p = 0; p < pref.length; p++) {
      for (var i = 0; i < voices.length; i++) {
        var lang = (voices[i].lang || '').replace('_', '-');
        if (lang.toLowerCase().indexOf(pref[p].toLowerCase()) === 0) { zhVoice = voices[i]; return; }
      }
    }
  }

  if (synth) {
    pickVoice();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', pickVoice);
    else synth.onvoiceschanged = pickVoice;
  }

  var Voice = {
    speechEnabled: true,
    beepEnabled: true,
    lastSpoken: '',

    supported: function () { return !!synth; },
    voiceName: function () { return zhVoice ? zhVoice.name + '（' + zhVoice.lang + '）' : (synth ? '系统默认' : '不支持'); },

    /** 必须在点击事件里同步调用 */
    unlock: function () {
      try {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (AC) {
          if (!audioCtx) audioCtx = new AC();
          if (audioCtx.state === 'suspended') audioCtx.resume();
          // 播一个无声的极短音，解锁 iOS 的音频
          var o = audioCtx.createOscillator(), g = audioCtx.createGain();
          g.gain.value = 0;
          o.connect(g); g.connect(audioCtx.destination);
          o.start(); o.stop(audioCtx.currentTime + 0.01);
        }
      } catch (e) { /* 忽略 */ }
      if (synth) {
        pickVoice();
        try { synth.resume(); } catch (e) { /* 忽略 */ }
      }
    },

    speak: function (text) {
      this.lastSpoken = text;
      if (!this.speechEnabled || !synth || !text) return;
      try {
        synth.cancel(); // 新提示优先，保证“开始”和倒数准时
        var u = new SpeechSynthesisUtterance(text);
        u.lang = zhVoice ? zhVoice.lang : 'zh-CN';
        if (zhVoice) u.voice = zhVoice;
        u.rate = 1.05;
        u.volume = 1;
        synth.speak(u);
      } catch (e) { /* 忽略 */ }
    },

    /** 正在念的时候不打滴声，免得两个声音叠在一起 */
    isSpeaking: function () {
      try { return !!(synth && this.speechEnabled && (synth.speaking || synth.pending)); } catch (e) { return false; }
    },

    stopSpeaking: function () {
      if (synth) { try { synth.cancel(); } catch (e) { /* 忽略 */ } }
    },

    /** kind: 'tick' 短促高音（倒数），'go' 长音（开始），'end' 双音（完成） */
    beep: function (kind) {
      if (!this.beepEnabled || !audioCtx) return;
      try {
        var t0 = audioCtx.currentTime;
        var vol = kind === 'soft' ? 0.12 : 0.5;
        var tones = kind === 'soft' ? [[1000, 0, 0.07]]
          : kind === 'go' ? [[880, 0, 0.45]]
          : kind === 'end' ? [[660, 0, 0.2], [990, 0.25, 0.45]]
          : kind === 'rest' ? [[520, 0, 0.3]]
          : [[740, 0, 0.12]];
        tones.forEach(function (t) {
          var o = audioCtx.createOscillator(), g = audioCtx.createGain();
          o.type = 'sine';
          o.frequency.value = t[0];
          g.gain.setValueAtTime(0.0001, t0 + t[1]);
          g.gain.exponentialRampToValueAtTime(vol, t0 + t[1] + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + t[2]);
          o.connect(g); g.connect(audioCtx.destination);
          o.start(t0 + t[1]); o.stop(t0 + t[2] + 0.05);
        });
      } catch (e) { /* 忽略 */ }
    }
  };

  /* 屏幕常亮：Screen Wake Lock API。切回前台时需要重新申请。 */
  var WakeLock = {
    sentinel: null,
    wanted: false,
    supported: function () { return 'wakeLock' in navigator; },
    active: function () { return !!(this.sentinel && !this.sentinel.released); },
    request: function () {
      this.wanted = true;
      if (!this.supported() || this.active()) return Promise.resolve(this.active());
      var self = this;
      return navigator.wakeLock.request('screen').then(function (s) {
        self.sentinel = s;
        s.addEventListener('release', function () { if (root.App) root.App.renderWakeState(); });
        return true;
      }).catch(function () { return false; });
    },
    release: function () {
      this.wanted = false;
      if (this.sentinel) { try { this.sentinel.release(); } catch (e) { /* 忽略 */ } }
      this.sentinel = null;
    }
  };

  root.Voice = Voice;
  root.WakeLock = WakeLock;
})(self);
