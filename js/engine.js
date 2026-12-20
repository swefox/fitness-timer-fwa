/*
 * 计时引擎：纯逻辑，不依赖 DOM，方便在浏览器和 Node 里测试。
 * 时间全部按时间戳计算：页面被节流或卡顿时，剩余时间仍然准确。
 */
(function (root) {
  'use strict';

  var DEFAULTS = {
    prepSec: 5,          // 开始前准备倒计时
    workSec: 30,         // 每个动作时长
    exerciseCount: 8,    // 动作个数
    restSec: 10,         // 动作之间休息
    rounds: 1,           // 轮数
    roundRestSec: 60,    // 轮与轮之间休息
    names: []            // 可选：每个动作的名字
  };

  function clampInt(v, min, max, fallback) {
    var n = parseInt(v, 10);
    if (isNaN(n)) n = fallback;
    return Math.min(max, Math.max(min, n));
  }

  function normalizeConfig(cfg) {
    cfg = cfg || {};
    var names = Array.isArray(cfg.names) ? cfg.names : [];
    return {
      prepSec: clampInt(cfg.prepSec, 0, 60, DEFAULTS.prepSec),
      workSec: clampInt(cfg.workSec, 1, 3600, DEFAULTS.workSec),
      exerciseCount: clampInt(cfg.exerciseCount, 1, 100, DEFAULTS.exerciseCount),
      restSec: clampInt(cfg.restSec, 0, 600, DEFAULTS.restSec),
      rounds: clampInt(cfg.rounds, 1, 20, DEFAULTS.rounds),
      roundRestSec: clampInt(cfg.roundRestSec, 0, 1800, DEFAULTS.roundRestSec),
      names: names.map(function (s) { return String(s || '').trim(); })
    };
  }

  /** 把设置展开成一串时间段：准备 → 动作 → 休息 → 动作 … → 轮间休息 → … */
  function buildPlan(rawCfg) {
    var cfg = normalizeConfig(rawCfg);
    var segs = [];
    if (cfg.prepSec > 0) segs.push({ type: 'prep', duration: cfg.prepSec });
    for (var r = 1; r <= cfg.rounds; r++) {
      for (var e = 1; e <= cfg.exerciseCount; e++) {
        segs.push({ type: 'work', duration: cfg.workSec, round: r, exercise: e, name: cfg.names[e - 1] || '' });
        var lastInRound = e === cfg.exerciseCount;
        var lastOverall = lastInRound && r === cfg.rounds;
        if (lastOverall) continue;
        if (lastInRound) {
          if (cfg.roundRestSec > 0) segs.push({ type: 'roundRest', duration: cfg.roundRestSec, round: r });
          else if (cfg.restSec > 0) segs.push({ type: 'rest', duration: cfg.restSec, round: r });
        } else if (cfg.restSec > 0) {
          segs.push({ type: 'rest', duration: cfg.restSec, round: r });
        }
      }
    }
    var t = 0;
    segs.forEach(function (s, i) {
      s.index = i;
      s.startMs = t;
      t += s.duration * 1000;
      s.endMs = t;
    });
    // 给休息段标出“下一个动作”
    segs.forEach(function (s, i) {
      if (s.type !== 'work') {
        for (var j = i + 1; j < segs.length; j++) {
          if (segs[j].type === 'work') { s.next = segs[j]; break; }
        }
      }
    });
    return { config: cfg, segments: segs, totalMs: t };
  }

  function Workout(plan) {
    this.plan = plan;
    this.status = 'idle'; // idle | running | paused | done
    this.accumulated = 0; // 之前各段运行累计的毫秒
    this.runStart = 0;    // 本次运行开始的时间戳
    this.holding = false; // 等语音念完：时间停住，但不算暂停
  }

  Workout.prototype.elapsed = function (now) {
    var e = this.accumulated + (this.status === 'running' && !this.holding ? now - this.runStart : 0);
    return Math.min(Math.max(e, 0), this.plan.totalMs);
  };

  Workout.prototype.start = function (now) {
    this.status = 'running';
    this.accumulated = 0;
    this.runStart = now;
    this.holding = false;
  };

  Workout.prototype.pause = function (now) {
    if (this.status !== 'running') return;
    this.accumulated = this.elapsed(now);
    this.holding = false;
    this.status = 'paused';
  };

  /**
   * 停住计时，等语音提示念完再走。atMs 给了就把时间放回这个位置（一般是本段开头），
   * 这样本段的倒计时从满格开始。
   */
  Workout.prototype.hold = function (now, atMs) {
    if (this.status !== 'running') return;
    this.accumulated = typeof atMs === 'number' ? Math.min(Math.max(atMs, 0), this.plan.totalMs) : this.elapsed(now);
    this.holding = true;
  };

  /** 语音念完，从现在起接着计时 */
  Workout.prototype.release = function (now) {
    if (!this.holding) return;
    this.holding = false;
    this.runStart = now;
  };

  Workout.prototype.resume = function (now) {
    if (this.status !== 'paused') return;
    this.runStart = now;
    this.status = 'running';
  };

  Workout.prototype.stop = function () {
    this.status = 'idle';
    this.holding = false;
    this.accumulated = 0;
  };

  Workout.prototype._seekTo = function (ms, now) {
    this.accumulated = Math.min(Math.max(ms, 0), this.plan.totalMs);
    this.runStart = now;
    this.holding = false;
  };

  /** 跳到下一段 */
  Workout.prototype.skip = function (now) {
    var st = this.state(now);
    if (!st.segment) return;
    this._seekTo(st.segment.endMs, now);
  };

  /** 回到本段开头；本段刚开始 2 秒内则回到上一段开头 */
  Workout.prototype.back = function (now) {
    var st = this.state(now);
    if (!st.segment) return;
    var target = st.segment.startMs;
    if (st.elapsedInSegMs < 2000 && st.segment.index > 0) {
      target = this.plan.segments[st.segment.index - 1].startMs;
    }
    this._seekTo(target, now);
  };

  Workout.prototype.state = function (now) {
    var segs = this.plan.segments;
    var el = this.elapsed(now);
    if (this.status === 'running' && el >= this.plan.totalMs) {
      this.accumulated = this.plan.totalMs;
      this.status = 'done';
    }
    if (this.status === 'done' || this.status === 'idle') {
      return { status: this.status, segment: null, elapsedMs: el, totalMs: this.plan.totalMs, remainingMs: 0, remainingSec: 0, elapsedInSegMs: 0 };
    }
    var seg = segs[segs.length - 1];
    for (var i = 0; i < segs.length; i++) {
      if (el < segs[i].endMs) { seg = segs[i]; break; }
    }
    var remaining = seg.endMs - el;
    return {
      status: this.status,
      segment: seg,
      elapsedMs: el,
      totalMs: this.plan.totalMs,
      elapsedInSegMs: el - seg.startMs,
      remainingMs: remaining,
      remainingSec: Math.ceil(remaining / 1000)
    };
  };

  /**
   * 提示跟踪器：对比上一次的状态，得出本次该播的提示。
   * 页面从后台回来跳过多段时，只播当前这一段，不补播过期提示。
   */
  function CueTracker() { this.reset(); }

  CueTracker.prototype.reset = function () {
    this.lastIndex = -1;
    this.lastSec = null;
    this.doneSent = false;
  };

  CueTracker.prototype.update = function (st) {
    var cues = [];
    if (st.status === 'done') {
      if (!this.doneSent) { cues.push({ kind: 'done' }); this.doneSent = true; }
      return cues;
    }
    if (!st.segment) return cues;
    var seg = st.segment;
    var sec = st.remainingSec;
    if (seg.index !== this.lastIndex) {
      cues.push({ kind: 'segment', segment: seg });
      this.lastIndex = seg.index;
      this.lastSec = sec;
      return cues;
    }
    if (sec !== this.lastSec) {
      var prev = this.lastSec;
      this.lastSec = sec;
      // 只在倒计时刚跨过某一秒时提示，避免重复
      if (!(prev > sec) || sec < 1) return cues;
      // 动作最后 5 秒语音倒数；休息、准备最后 3 秒倒数。段太短时不倒数，免得盖住开头那句提示
      var countFrom = seg.type === 'work' && seg.duration > 5 ? 5 : 3;
      if (seg.duration > countFrom && sec <= countFrom) {
        cues.push({ kind: 'count', n: sec });
      } else if (seg.type === 'work' && seg.duration >= 20 && sec === 10) {
        cues.push({ kind: 'tenLeft' });
      } else if (seg.type === 'work' && seg.duration >= 60 && sec === Math.ceil(seg.duration / 2)) {
        cues.push({ kind: 'half' });
      } else if (seg.type === 'work') {
        // 动作进行中每秒一声轻滴声
        cues.push({ kind: 'tick', n: sec });
      }
    }
    return cues;
  };

  var CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

  function describeSeconds(s) {
    if (s < 60) return s + '秒';
    var m = Math.floor(s / 60), r = s % 60;
    return m + '分' + (r ? r + '秒' : '钟');
  }

  /** 把提示变成要念的中文 */
  function cueTextZh(cue, plan) {
    var cfg = plan.config;
    switch (cue.kind) {
      case 'segment': {
        var s = cue.segment;
        if (s.type === 'prep') return s.duration >= 5 ? '准备，' + describeSeconds(s.duration) + '后开始' : '准备';
        if (s.type === 'work') {
          var head = '';
          if (cfg.rounds > 1 && s.exercise === 1) head = '第' + s.round + '轮，';
          return head + '第' + s.exercise + '个动作' + (s.name ? '，' + s.name : '') + '，开始';
        }
        if (s.type === 'rest') {
          var t = '休息' + describeSeconds(s.duration);
          // 休息太短时只念“休息”，留出时间给 3、2、1 倒数
          if (s.duration < 8) return '休息';
          if (s.next) t += '，下一个，第' + s.next.exercise + '个动作' + (s.next.name ? '，' + s.next.name : '');
          return t;
        }
        if (s.type === 'roundRest') return '第' + s.round + '轮完成，休息' + describeSeconds(s.duration);
        return '';
      }
      case 'count': return CN_DIGITS[cue.n] || String(cue.n);
      case 'tick': return '';
      case 'tenLeft': return '还剩10秒';
      case 'half': return '已过一半';
      case 'done': return '训练完成，辛苦了';
    }
    return '';
  }

  var EN_DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

  function describeSecondsEn(s) {
    var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
    if (s < 60) return plural(s, 'second');
    var m = Math.floor(s / 60), r = s % 60;
    return plural(m, 'minute') + (r ? ' ' + plural(r, 'second') : '');
  }

  /** 英文语音 */
  function cueTextEn(cue, plan) {
    var cfg = plan.config;
    switch (cue.kind) {
      case 'segment': {
        var s = cue.segment;
        if (s.type === 'prep') return s.duration >= 5 ? 'Get ready. Starting in ' + describeSecondsEn(s.duration) : 'Get ready';
        if (s.type === 'work') {
          var head = '';
          if (cfg.rounds > 1 && s.exercise === 1) head = 'Round ' + s.round + '. ';
          return head + 'Exercise ' + s.exercise + (s.name ? ', ' + s.name : '') + '. Go!';
        }
        if (s.type === 'rest') {
          if (s.duration < 8) return 'Rest';
          var t = 'Rest ' + describeSecondsEn(s.duration);
          if (s.next) t += '. Next up, exercise ' + s.next.exercise + (s.next.name ? ', ' + s.next.name : '');
          return t;
        }
        if (s.type === 'roundRest') return 'Round ' + s.round + ' complete. Rest ' + describeSecondsEn(s.duration);
        return '';
      }
      case 'count': return EN_DIGITS[cue.n] || String(cue.n);
      case 'tick': return '';
      case 'tenLeft': return '10 seconds left';
      case 'half': return 'Halfway there';
      case 'done': return 'Workout complete. Great job!';
    }
    return '';
  }

  /** 要念的话。lang 为 'en' 时念英文，否则中文 */
  function cueText(cue, plan, lang) {
    return lang === 'en' ? cueTextEn(cue, plan) : cueTextZh(cue, plan);
  }

  /** “试听语音”念的句子 */
  function sampleText(lang) {
    return lang === 'en' ? 'Exercise 1. Go! Five, four, three, two, one' : '第1个动作，开始。五，四，三，二，一';
  }

  var api = {
    DEFAULTS: DEFAULTS,
    normalizeConfig: normalizeConfig,
    buildPlan: buildPlan,
    Workout: Workout,
    CueTracker: CueTracker,
    cueText: cueText,
    sampleText: sampleText,
    describeSeconds: describeSeconds
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TimerEngine = api;
})(typeof self !== 'undefined' ? self : this);
