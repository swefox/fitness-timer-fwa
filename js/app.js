/* 界面与流程控制 */
(function () {
  'use strict';

  var E = self.TimerEngine;
  var Voice = self.Voice;
  var WakeLock = self.WakeLock;
  var I18n = self.I18n;
  var t = I18n.t;
  var BUILD = self.APP_BUILD || { version: '?', builtAt: '' };
  var STORE_KEY = 'fitness-timer.settings.v1';
  var RING_LEN = 2 * Math.PI * 90;

  var $ = function (id) { return document.getElementById(id); };

  var P = self.Profiles;
  var settings = loadSettings();
  var storage = safeStorage();
  var store = new P.Store(storage);
  I18n.load(storage);
  Voice.setLang(I18n.lang());
  var plan = null;
  var workout = null;
  var cues = new E.CueTracker();
  var timerId = null;
  var rafId = null;
  var autoPaused = false;

  /* ---------- 设置的读取与保存 ---------- */
  // 某些隐私模式下 localStorage 不可用，退回到只在本次打开期间有效的内存存储
  function safeStorage() {
    try {
      localStorage.setItem('fitness-timer.probe', '1');
      localStorage.removeItem('fitness-timer.probe');
      return localStorage;
    } catch (e) {
      var mem = {};
      return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem: function (k, v) { mem[k] = String(v); },
        removeItem: function (k) { delete mem[k]; }
      };
    }
  }

  function loadSettings() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { s = {}; }
    var cfg = E.normalizeConfig(Object.assign({}, E.DEFAULTS, s));
    cfg.speech = s.speech !== false;
    cfg.beep = s.beep !== false;
    cfg.autoPause = s.autoPause !== false;
    cfg.tick = s.tick !== false;
    return cfg;
  }

  function saveSettings() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) { /* 存储不可用时忽略 */ }
  }

  function readNames() {
    return $('opt-names').value.split('\n').map(function (s) { return s.trim(); });
  }

  /** 把 settings 写回表单（加载配置后用） */
  function fillForm() {
    Array.prototype.forEach.call(document.querySelectorAll('.row[data-key]'), function (row) {
      row.querySelector('input').value = settings[row.dataset.key];
    });
    $('opt-names').value = (settings.names || []).join('\n').replace(/\n+$/, '');
    renderTotal();
    renderProfileBar();
  }

  /* ---------- 设置页 ---------- */
  function initSetup() {
    var rows = document.querySelectorAll('.row[data-key]');
    Array.prototype.forEach.call(rows, function (row) {
      var key = row.dataset.key;
      var step = +row.dataset.step, min = +row.dataset.min, max = +row.dataset.max;
      var input = row.querySelector('input');
      input.value = settings[key];
      input.min = min; input.max = max;

      function set(v) {
        v = Math.min(max, Math.max(min, isNaN(v) ? settings[key] : v));
        settings[key] = v;
        input.value = v;
        saveSettings();
        renderTotal();
        renderProfileBar();
      }
      row.querySelector('.minus').addEventListener('click', function () {
        var cur = settings[key];
        // 按步长对齐，例如 32 → 30
        var next = cur % step === 0 ? cur - step : cur - (cur % step);
        set(next);
      });
      row.querySelector('.plus').addEventListener('click', function () {
        var cur = settings[key];
        set(cur - (cur % step) + step);
      });
      input.addEventListener('change', function () { set(parseInt(input.value, 10)); });
      input.addEventListener('focus', function () { input.select(); });
    });

    $('opt-speech').checked = settings.speech;
    $('opt-beep').checked = settings.beep;
    $('opt-autopause').checked = settings.autoPause;
    $('opt-tick').checked = settings.tick;
    $('opt-names').value = (settings.names || []).join('\n').replace(/\n+$/, '');

    $('opt-speech').addEventListener('change', function (e) { settings.speech = e.target.checked; saveSettings(); });
    $('opt-beep').addEventListener('change', function (e) { settings.beep = e.target.checked; saveSettings(); });
    $('opt-autopause').addEventListener('change', function (e) { settings.autoPause = e.target.checked; saveSettings(); });
    $('opt-tick').addEventListener('change', function (e) { settings.tick = e.target.checked; saveSettings(); });
    $('opt-names').addEventListener('input', function () { settings.names = readNames(); saveSettings(); renderProfileBar(); });

    $('btn-test-voice').addEventListener('click', function () {
      Voice.unlock();
      Voice.speechEnabled = true;
      Voice.beepEnabled = settings.beep;
      Voice.beep('soft', true);
      Voice.speak(E.sampleText(I18n.lang()));
      Voice.speechEnabled = settings.speech;
      renderEnvHint();
    });

    $('btn-start').addEventListener('click', startWorkout);
    Array.prototype.forEach.call(document.querySelectorAll('.lang-switch button'), function (b) {
      b.addEventListener('click', function () { switchLang(b.dataset.lang); });
    });
    initProfiles();
    applyLang();
    renderTotal();
    renderEnvHint();
    renderBuildInfo();
  }

  /* ---------- 语言 ---------- */
  function applyLang() {
    I18n.apply(document);
    Array.prototype.forEach.call(document.querySelectorAll('.lang-switch button'), function (b) {
      var on = b.dataset.lang === I18n.lang();
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function switchLang(l) {
    if (l === I18n.lang()) return;
    I18n.setLang(l, storage);
    Voice.setLang(l);
    applyLang();
    renderTotal();
    renderProfileBar();
    renderProfileList();
    renderBuildInfo();
    renderEnvHint();
  }

  /* ---------- 多份配置 ---------- */
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  function isDirty() {
    var a = store.active();
    return !!a && !P.sameConfig(a.config, settings);
  }

  function renderProfileBar() {
    var a = store.active();
    var el = $('profile-name');
    el.textContent = a ? a.name : t('profile.unsaved');
    el.classList.toggle('dirty', isDirty());
    $('btn-save').textContent = a && isDirty() ? t('profile.saveChanges') : t('profile.save');
  }

  function defaultName() {
    return t('p.defaultName', { w: settings.workSec, n: settings.exerciseCount });
  }

  function askName(title, current) {
    var v = window.prompt(title, current);
    if (v === null) return null; // 取消
    v = P.cleanName(v, '');
    if (!v) { toast(t('p.nameEmpty')); return null; }
    return v;
  }

  function saveAs() {
    var name = askName(t('p.askName'), defaultName());
    if (!name) return;
    var p = store.create(name, settings);
    renderProfileBar();
    renderProfileList();
    toast(t('p.savedAs', { name: p.name }));
  }

  function saveCurrent() {
    var a = store.active();
    if (!a) { saveAs(); return; }
    store.update(a.id, settings);
    renderProfileBar();
    renderProfileList();
    toast(t('p.savedTo', { name: a.name }));
  }

  function loadProfile(id) {
    var p = store.get(id);
    if (!p) return;
    if (isDirty() && !window.confirm(t('p.confirmLoad', { name: store.active().name }))) return;
    var c = P.pickConfig(p.config);
    Object.keys(c).forEach(function (k) { settings[k] = c[k]; });
    saveSettings();
    store.setActive(id);
    fillForm();
    renderProfileList();
    closeSheet();
    toast(t('p.loaded', { name: p.name }));
  }

  function renameProfile(id) {
    var p = store.get(id);
    if (!p) return;
    var name = askName(t('p.newName'), p.name);
    if (!name || name === p.name) return;
    var r = store.rename(id, name);
    renderProfileBar();
    renderProfileList();
    toast(r.name === name ? t('p.renamed', { name: r.name }) : t('p.renamedDup', { name: r.name }));
  }

  function deleteProfile(id) {
    var p = store.get(id);
    if (!p || !window.confirm(t('p.confirmDelete', { name: p.name }))) return;
    store.remove(id);
    renderProfileBar();
    renderProfileList();
    toast(t('p.deleted', { name: p.name }));
  }

  /* 导出：iOS 上弹出分享面板，可选“存储到文件”；不支持时退回到下载 */
  function downloadText(filename, text) {
    var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    toast(t('p.exported', { file: filename }));
  }

  function exportFile(filename, text) {
    var file = null;
    try { file = new File([text], filename, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      // 必须在点击里直接调用，iOS 才会弹出分享面板
      navigator.share({ files: [file] }).then(function () {
        toast(t('p.exported', { file: filename }));
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return; // 用户取消
        downloadText(filename, text);
      });
      return;
    }
    downloadText(filename, text);
  }

  function exportOne(id) {
    var p = store.get(id);
    if (p) exportFile(P.safeFileName(t('p.filePrefix') + p.name), P.exportText([p]));
  }

  function exportAll() {
    var list = store.list();
    if (!list.length) { toast(t('p.nothingToExport')); return; }
    exportFile(P.safeFileName(t('p.fileAll')), P.exportText(list));
  }

  function importFromFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var items;
      try {
        items = P.parseImport(String(reader.result || ''), file.name.replace(/\.[^.]*$/, ''));
      } catch (e) {
        window.alert(t('p.importFailed', { msg: e && e.message ? e.message : t('p.importBadFormat') }));
        return;
      }
      var added = store.addImported(items);
      renderProfileList();
      toast(added.length === 1 ? t('p.importedOne', { name: added[0].name }) : t('p.importedMany', { n: added.length }));
    };
    reader.onerror = function () { window.alert(t('p.importUnreadable')); };
    reader.readAsText(file);
  }

  function renderProfileList() {
    var ul = $('profile-list');
    var list = store.list();
    var activeId = store.data.activeId;
    ul.innerHTML = '';
    $('profile-empty').hidden = list.length > 0;
    list.forEach(function (p) {
      var li = document.createElement('li');
      li.className = 'profile-item' + (p.id === activeId ? ' active' : '');
      var name = document.createElement('div');
      name.className = 'p-name';
      name.textContent = (p.id === activeId ? '✓ ' : '') + p.name;
      var sum = document.createElement('div');
      sum.className = 'p-sum';
      sum.textContent = P.summary(p.config);
      var btns = document.createElement('div');
      btns.className = 'p-btns';
      [['load', loadProfile, ''], ['rename', renameProfile, ''], ['export', exportOne, ''], ['delete', deleteProfile, ' danger']]
        .forEach(function (b) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chip' + b[2];
          btn.textContent = t('p.' + b[0]);
          btn.dataset.action = b[0];
          btn.addEventListener('click', function () { b[1](p.id); });
          btns.appendChild(btn);
        });
      li.appendChild(name); li.appendChild(sum); li.appendChild(btns);
      ul.appendChild(li);
    });
  }

  function openSheet() { renderProfileList(); $('sheet-profiles').hidden = false; }
  function closeSheet() { $('sheet-profiles').hidden = true; }

  function initProfiles() {
    $('btn-profiles').addEventListener('click', openSheet);
    $('btn-sheet-close').addEventListener('click', closeSheet);
    $('sheet-profiles').addEventListener('click', function (e) { if (e.target === $('sheet-profiles')) closeSheet(); });
    $('btn-save').addEventListener('click', saveCurrent);
    $('btn-save-as').addEventListener('click', saveAs);
    $('btn-export-all').addEventListener('click', exportAll);
    $('btn-import').addEventListener('click', function () { $('file-import').value = ''; $('file-import').click(); });
    $('file-import').addEventListener('change', function (e) { importFromFile(e.target.files && e.target.files[0]); });
    renderProfileBar();
  }

  function fmtClock(ms) {
    var s = Math.round(ms / 1000);
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function renderTotal() {
    var p = E.buildPlan(settings);
    $('total-preview').textContent = t('total', { time: fmtClock(p.totalMs), n: p.config.exerciseCount * p.config.rounds });
  }

  /** 发布时间按埃德蒙顿时间显示，例如 2026-12-19 22:15 */
  function fmtBuildTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    try {
      var parts = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Edmonton', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).forEach(function (p) { parts[p.type] = p.value; });
      return parts.year + '-' + parts.month + '-' + parts.day + ' ' + parts.hour + ':' + parts.minute;
    } catch (e) {
      return d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
    }
  }

  function renderBuildInfo() {
    var when = fmtBuildTime(BUILD.builtAt);
    $('build-info').textContent = t('build', { v: BUILD.version }) + (when ? t('build.time', { t: when }) : '');
  }

  function renderEnvHint() {
    var parts = [];
    if (!Voice.supported()) parts.push(t('env.noSpeech'));
    else parts.push(t('env.voice', { name: Voice.voiceName() }));
    if (!WakeLock.supported()) parts.push(t('env.noWake'));
    var standalone = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
    if (!standalone && /iPhone|iPad/.test(navigator.userAgent)) parts.push(t('env.addHome'));
    $('env-hint').textContent = parts.join(' · ');
  }

  /* ---------- 训练流程 ---------- */
  function show(id) {
    Array.prototype.forEach.call(document.querySelectorAll('.screen'), function (s) {
      s.classList.toggle('active', s.id === id);
    });
  }

  function startWorkout() {
    settings.names = readNames();
    saveSettings();
    Voice.speechEnabled = settings.speech;
    Voice.beepEnabled = settings.beep;
    Voice.unlock(); // 必须在点击里同步执行，iOS 才允许后面发声

    plan = E.buildPlan(settings);
    cancelHold();
    workout = new E.Workout(plan);
    cues.reset();
    autoPaused = false;
    workout.start(performance.now());
    show('screen-run');
    WakeLock.request().then(renderWakeState);
    tick(); // 同步执行一次，第一句提示在点击里发出
    loop();
  }

  function loop() {
    clearInterval(timerId);
    cancelAnimationFrame(rafId);
    // setInterval 负责提示的准时；requestAnimationFrame 负责画面顺滑
    timerId = setInterval(tick, 200);
    var frame = function () { render(); rafId = requestAnimationFrame(frame); };
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    clearInterval(timerId); timerId = null;
    cancelAnimationFrame(rafId); rafId = null;
  }

  /* ---------- 等语音念完再计时 ---------- */
  var holdSeq = 0, holdTimer = null;

  function cancelHold() {
    holdSeq++;
    clearTimeout(holdTimer); holdTimer = null;
  }

  /** 念动作/休息提示：先停住计时，念完（或等到最长时间）再从满格开始倒数 */
  function speakAndHold(text, seg, st) {
    cancelHold();
    var my = holdSeq;
    var release = function () {
      if (my !== holdSeq) return;
      cancelHold();
      if (workout && workout.holding) {
        workout.release(performance.now());
        tick();
      }
    };
    // 刚进入这一段就放回段开头，倒计时从满格开始；继续/跳转后重念时停在原处
    workout.hold(performance.now(), st.elapsedInSegMs < 1000 ? seg.startMs : undefined);
    if (!Voice.speak(text, release)) { release(); return; }
    holdTimer = setTimeout(release, Voice.maxSpeechMs(text));
  }

  function tick() {
    if (!workout) return;
    var st = workout.state(performance.now());
    var list = cues.update(st);
    list.forEach(function (cue) { playCue(cue, st); });
    if (st.status === 'done') finish();
    render(st);
  }

  function playCue(cue, st) {
    var speech = Voice.speechEnabled && Voice.supported();
    if (cue.kind === 'tick') {
      // 每秒轻滴声：正在念提示时跳过，不和语音抢
      if (settings.tick && !Voice.isSpeaking()) Voice.beep('soft', true);
      return;
    }
    // 有语音时只念不响，免得滴声和语音叠在一起；关了语音才用提示音代替
    if (!speech) {
      if (cue.kind === 'count') Voice.beep('tick');
      else if (cue.kind === 'segment') Voice.beep(cue.segment.type === 'work' ? 'go' : 'rest');
      else if (cue.kind === 'done') Voice.beep('end');
      return;
    }
    var text = E.cueText(cue, plan, I18n.lang());
    // 动作和休息：等这句念完再开始计时
    if (cue.kind === 'segment' && cue.segment.type !== 'prep' && st && workout.status === 'running') {
      speakAndHold(text, cue.segment, st);
      return;
    }
    Voice.speak(text);
  }

  function togglePause() {
    if (!workout) return;
    var now = performance.now();
    if (workout.status === 'running') {
      cancelHold();
      workout.pause(now);
      Voice.stopSpeaking();
    } else if (workout.status === 'paused') {
      Voice.unlock();
      workout.resume(now);
      autoPaused = false;
      WakeLock.request().then(renderWakeState);
      // 继续时重念当前这一段
      cues.lastIndex = -1;
      tick();
    }
    render();
  }

  function seek(dir) {
    if (!workout || workout.status === 'done') return;
    var now = performance.now();
    cancelHold();
    if (dir > 0) workout.skip(now); else workout.back(now);
    cues.lastIndex = -1; // 跳转后念新的一段
    if (workout.status === 'running') tick(); else render();
  }

  function stopWorkout() {
    if (!workout) return;
    var wasRunning = workout.status === 'running';
    var wasHolding = workout.holding;
    if (wasRunning) { cancelHold(); workout.pause(performance.now()); }
    if (!window.confirm(t('confirm.stop'))) {
      if (wasRunning) {
        workout.resume(performance.now());
        // 刚才在等提示念完：重念一次，念完再计时
        if (wasHolding) { cues.lastIndex = -1; tick(); }
      }
      return;
    }
    cancelHold();
    stopLoop();
    Voice.stopSpeaking();
    WakeLock.release();
    workout.stop();
    workout = null;
    show('screen-setup');
  }

  function finish() {
    cancelHold();
    stopLoop();
    WakeLock.release();
    var cfg = plan.config;
    $('done-summary').textContent = t('done.summary', { time: fmtClock(plan.totalMs), r: cfg.rounds, n: cfg.exerciseCount });
    show('screen-done');
  }

  function render(st) {
    if (!workout) return;
    st = st || workout.state(performance.now());
    if (!st.segment) return;
    var seg = st.segment;
    var cfg = plan.config;
    document.body.dataset.phase = seg.type;
    document.body.classList.toggle('is-paused', st.status === 'paused');

    $('phase-pill').textContent = t('phase.' + seg.type);
    $('big-seconds').textContent = st.remainingSec;
    var frac = seg.duration > 0 ? st.remainingMs / (seg.duration * 1000) : 0;
    $('ring-fg').style.strokeDashoffset = String(RING_LEN * (1 - frac));

    var round = seg.round || 1;
    $('round-info').textContent = cfg.rounds > 1 ? t('run.round', { r: round, total: cfg.rounds }) : '';

    if (seg.type === 'work') {
      $('ex-title').textContent = t('run.exercise', { e: seg.exercise, n: cfg.exerciseCount }) + (seg.name ? ' · ' + seg.name : '');
      var nxt = plan.segments[seg.index + 1];
      while (nxt && nxt.type !== 'work') nxt = plan.segments[nxt.index + 1];
      $('ex-next').textContent = nxt ? t('run.next', { e: nxt.exercise }) + (nxt.name ? ' · ' + nxt.name : '') : t('run.last');
    } else {
      $('ex-title').textContent = seg.type === 'prep' ? t('run.prepTitle') : (seg.type === 'roundRest' ? t('run.roundDone', { r: seg.round }) : t('run.restTitle'));
      $('ex-next').textContent = seg.next ? t('run.nextAfterRest', { e: seg.next.exercise }) + (seg.next.name ? ' · ' + seg.next.name : '') : '';
    }

    $('overall-fill').style.width = (100 * st.elapsedMs / st.totalMs).toFixed(2) + '%';
    $('overall-left').textContent = t('run.left', { time: fmtClock(st.totalMs - st.elapsedMs) });
    $('btn-pause').textContent = st.status === 'paused' ? t('btn.resume') : t('btn.pause');
  }

  function renderWakeState() {
    var el = $('wake-state');
    if (!el) return;
    if (WakeLock.active()) el.textContent = t('wake.on');
    else if (!WakeLock.supported()) el.textContent = t('wake.off');
    else el.textContent = '';
  }

  /* ---------- 前后台切换 ---------- */
  document.addEventListener('visibilitychange', function () {
    if (!workout) return;
    if (document.hidden) {
      if (settings.autoPause && workout.status === 'running') {
        cancelHold();
        workout.pause(performance.now());
        autoPaused = true;
        Voice.stopSpeaking();
      }
    } else {
      if (WakeLock.wanted && workout.status === 'running') WakeLock.request().then(renderWakeState);
      if (workout.status === 'running') tick();
      render();
    }
  });

  /* ---------- 事件绑定 ---------- */
  $('ring').addEventListener('click', togglePause);
  $('btn-pause').addEventListener('click', togglePause);
  $('btn-skip').addEventListener('click', function () { seek(1); });
  $('btn-back').addEventListener('click', function () { seek(-1); });
  $('btn-stop').addEventListener('click', stopWorkout);
  $('btn-again').addEventListener('click', startWorkout);
  $('btn-home').addEventListener('click', function () { workout = null; show('screen-setup'); });

  initSetup();

  /* ---------- 离线缓存 ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('service-worker.js').catch(function () { /* 不支持时照常运行，只是不能离线 */ });
    });
    // 新版本接管后自动刷新一次，不用手动关掉重开；训练中不刷新
    var hadController = !!navigator.serviceWorker.controller;
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController || reloaded) return;
      if (workout && (workout.status === 'running' || workout.status === 'paused')) return;
      reloaded = true;
      location.reload();
    });
  }

  // 供测试和调试使用
  self.App = {
    renderWakeState: renderWakeState,
    switchLang: switchLang,
    fmtBuildTime: fmtBuildTime,
    debug: function () {
      var st = workout ? workout.state(performance.now()) : null;
      return {
        screen: (document.querySelector('.screen.active') || {}).id,
        status: workout ? workout.status : 'none',
        segType: st && st.segment ? st.segment.type : null,
        segIndex: st && st.segment ? st.segment.index : null,
        remainingSec: st ? st.remainingSec : null,
        lastSpoken: Voice.lastSpoken
      };
    }
  };
})();
