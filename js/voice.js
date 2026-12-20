/* 语音、提示音和屏幕常亮。iOS 要求第一次发声必须发生在用户点击里，所以 unlock() 要在点按“开始”时调用。 */
(function (root) {
  'use strict';

  var synth = root.speechSynthesis || null;
  var zhVoice = null;
  var audioCtx = null;
  var speakingUntil = 0; // 自己记录语音大约什么时候念完，不依赖 iOS 不太可靠的 speaking 状态

  function nowMs() { return (root.performance && performance.now) ? performance.now() : Date.now(); }

  /* iOS 17+：把音频会话设为“播放”，这样侧边静音键打开时滴声也能响（语音本来就会响） */
  function setPlaybackSession() {
    try {
      if (root.navigator && navigator.audioSession && navigator.audioSession.type !== 'playback') {
        navigator.audioSession.type = 'playback';
      }
    } catch (e) { /* 不支持时忽略 */ }
  }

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
      setPlaybackSession();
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
        // 按字数估算念完的时间，最多 4 秒；念完事件来了就提前结束
        speakingUntil = nowMs() + Math.min(4000, 300 + text.length * 200);
        u.onend = u.onerror = function () { if (synth && !synth.pending) speakingUntil = 0; };
        synth.speak(u);
      } catch (e) { /* 忽略 */ }
    },

    /** 正在念的时候不打滴声，免得两个声音叠在一起 */
    isSpeaking: function () {
      return !!(synth && this.speechEnabled && nowMs() < speakingUntil);
    },

    stopSpeaking: function () {
      speakingUntil = 0;
      if (synth) { try { synth.cancel(); } catch (e) { /* 忽略 */ } }
    },

    /**
     * kind: 'soft' 每秒滴声，'tick' 短促高音（倒数），'go' 长音（开始），'end' 双音（完成）
     * force: 不受“提示音”开关影响（每秒滴声有自己的开关）
     */
    beep: function (kind, force) {
      if ((!this.beepEnabled && !force) || !audioCtx) return;
      try {
        // iOS 在语音播放、来电或切后台后可能把音频挂起，每次响之前先恢复
        if (audioCtx.state !== 'running' && audioCtx.resume) audioCtx.resume();
        var t0 = audioCtx.currentTime + 0.01;
        var vol = kind === 'soft' ? 0.35 : 0.6;
        var tones = kind === 'soft' ? [[1320, 0, 0.1]]
          : kind === 'go' ? [[880, 0, 0.45]]
          : kind === 'end' ? [[660, 0, 0.2], [990, 0.25, 0.45]]
          : kind === 'rest' ? [[520, 0, 0.3]]
          : [[740, 0, 0.12]];
        tones.forEach(function (t) {
          var o = audioCtx.createOscillator(), g = audioCtx.createGain();
          o.type = kind === 'soft' ? 'triangle' : 'sine';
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
