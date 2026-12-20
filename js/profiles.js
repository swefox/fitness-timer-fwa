/*
 * 多份训练配置：保存在本机 localStorage，可导出成 JSON 文件、再从文件导入。
 * 纯逻辑，不依赖 DOM；storage 由外部传入，方便在 Node 里测试。
 */
(function (root) {
  'use strict';

  var E = root.TimerEngine || (typeof require === 'function' ? require('./engine.js') : null);

  /** 界面是英文时返回英文，否则中文（Node 测试里没有 I18n，默认中文） */
  function L(zh, en) { return root.I18n && root.I18n.lang() === 'en' ? en : zh; }

  var STORE_KEY = 'fitness-timer.profiles.v1';
  var FILE_APP = 'fitness-timer';
  var FILE_VERSION = 1;
  var NAME_MAX = 30;
  var MAX_IMPORT_BYTES = 200 * 1024;
  var CONFIG_KEYS = ['prepSec', 'workSec', 'exerciseCount', 'restSec', 'rounds', 'roundRestSec', 'names'];

  /** 只取训练参数（语音、提示音等开关属于全局偏好，不放进配置） */
  function pickConfig(src) {
    var c = E.normalizeConfig(src || {});
    // 去掉末尾空行
    var names = c.names.slice();
    while (names.length && !names[names.length - 1]) names.pop();
    return {
      prepSec: c.prepSec, workSec: c.workSec, exerciseCount: c.exerciseCount,
      restSec: c.restSec, rounds: c.rounds, roundRestSec: c.roundRestSec, names: names
    };
  }

  function sameConfig(a, b) {
    return JSON.stringify(pickConfig(a)) === JSON.stringify(pickConfig(b));
  }

  function cleanName(name, fallback) {
    var s = String(name == null ? '' : name).replace(/[\u0000-\u001f]/g, '').trim();
    if (s.length > NAME_MAX) s = s.slice(0, NAME_MAX);
    return s || fallback || L('未命名配置', 'Untitled preset');
  }

  /** 名字重复时自动加 (2)、(3)… */
  function uniqueName(name, existing, ignoreId) {
    var taken = {};
    existing.forEach(function (p) { if (p.id !== ignoreId) taken[p.name] = true; });
    if (!taken[name]) return name;
    for (var i = 2; i < 1000; i++) {
      var n = name + ' (' + i + ')';
      if (!taken[n]) return n;
    }
    return name + ' (' + Date.now() + ')';
  }

  function newId() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /** 一句话概括配置，用于列表显示 */
  function summary(cfg) {
    var c = pickConfig(cfg);
    var plan = E.buildPlan(c);
    var s = Math.round(plan.totalMs / 1000);
    var t = Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
    var parts = [L(c.workSec + '秒 × ' + c.exerciseCount + '个', c.workSec + 's × ' + c.exerciseCount)];
    if (c.restSec) parts.push(L('休息' + c.restSec + '秒', 'rest ' + c.restSec + 's'));
    if (c.rounds > 1) parts.push(L(c.rounds + '轮', c.rounds + ' rounds'));
    parts.push(L('共 ', 'total ') + t);
    return parts.join(' · ');
  }

  /* ---------- 本机存储 ---------- */
  function Store(storage) {
    this.storage = storage;
    this.data = { profiles: [], activeId: null };
    this.load();
  }

  Store.prototype.load = function () {
    var raw = null;
    try { raw = JSON.parse(this.storage.getItem(STORE_KEY) || 'null'); } catch (e) { raw = null; }
    var list = raw && Array.isArray(raw.profiles) ? raw.profiles : [];
    var seen = [];
    this.data.profiles = list.filter(function (p) { return p && typeof p === 'object'; }).map(function (p) {
      var item = {
        id: typeof p.id === 'string' && p.id ? p.id : newId(),
        name: cleanName(p.name),
        config: pickConfig(p.config),
        updatedAt: p.updatedAt || null
      };
      item.name = uniqueName(item.name, seen);
      seen.push(item);
      return item;
    });
    this.data.activeId = raw && this.get(raw.activeId) ? raw.activeId : null;
    return this;
  };

  Store.prototype.persist = function () {
    try { this.storage.setItem(STORE_KEY, JSON.stringify(this.data)); return true; } catch (e) { return false; }
  };

  Store.prototype.list = function () { return this.data.profiles.slice(); };

  Store.prototype.get = function (id) {
    for (var i = 0; i < this.data.profiles.length; i++) if (this.data.profiles[i].id === id) return this.data.profiles[i];
    return null;
  };

  Store.prototype.active = function () { return this.get(this.data.activeId); };

  Store.prototype.setActive = function (id) {
    this.data.activeId = this.get(id) ? id : null;
    this.persist();
  };

  /** 新建一份配置（另存为），返回新配置 */
  Store.prototype.create = function (name, config) {
    var p = {
      id: newId(),
      name: uniqueName(cleanName(name), this.data.profiles),
      config: pickConfig(config),
      updatedAt: new Date().toISOString()
    };
    this.data.profiles.push(p);
    this.data.activeId = p.id;
    this.persist();
    return p;
  };

  /** 用当前设置覆盖一份已有配置 */
  Store.prototype.update = function (id, config) {
    var p = this.get(id);
    if (!p) return null;
    p.config = pickConfig(config);
    p.updatedAt = new Date().toISOString();
    this.persist();
    return p;
  };

  Store.prototype.rename = function (id, name) {
    var p = this.get(id);
    if (!p) return null;
    p.name = uniqueName(cleanName(name, p.name), this.data.profiles, id);
    p.updatedAt = new Date().toISOString();
    this.persist();
    return p;
  };

  Store.prototype.remove = function (id) {
    var before = this.data.profiles.length;
    this.data.profiles = this.data.profiles.filter(function (p) { return p.id !== id; });
    if (this.data.activeId === id) this.data.activeId = null;
    this.persist();
    return this.data.profiles.length < before;
  };

  /** 导入解析好的配置，名字重复时自动改名；返回新加的配置 */
  Store.prototype.addImported = function (items) {
    var self = this;
    var added = items.map(function (it) {
      var p = { id: newId(), name: uniqueName(cleanName(it.name), self.data.profiles), config: pickConfig(it.config), updatedAt: new Date().toISOString() };
      self.data.profiles.push(p);
      return p;
    });
    this.persist();
    return added;
  };

  /* ---------- 文件导出与导入 ---------- */
  function exportText(profiles) {
    return JSON.stringify({
      app: FILE_APP,
      version: FILE_VERSION,
      exportedAt: new Date().toISOString(),
      profiles: profiles.map(function (p) { return { name: p.name, config: pickConfig(p.config) }; })
    }, null, 2);
  }

  function safeFileName(name) {
    var s = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();
    return (s || L('配置', 'preset')) + '.json';
  }

  function ImportError(msg) { this.name = 'ImportError'; this.message = msg; }
  ImportError.prototype = Object.create(Error.prototype);

  function looksLikeConfig(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
    return CONFIG_KEYS.some(function (k) { return k in o; });
  }

  function checkNumbers(cfg, label) {
    ['prepSec', 'workSec', 'exerciseCount', 'restSec', 'rounds', 'roundRestSec'].forEach(function (k) {
      if (k in cfg) {
        var v = cfg[k];
        var ok = (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && /^\s*\d+\s*$/.test(v));
        if (!ok) throw new ImportError(L(label + '的“' + k + '”不是数字', label + ': "' + k + '" is not a number'));
      }
    });
    if ('names' in cfg && !Array.isArray(cfg.names)) throw new ImportError(L(label + '的动作名称格式不对', label + ': exercise names are in the wrong format'));
  }

  /**
   * 解析导入的文件内容。支持：
   *  1. 本应用导出的文件 { app, version, profiles: [{ name, config }] }
   *  2. 单份配置 { name, config }
   *  3. 只有参数的对象 { workSec, exerciseCount, ... }
   * 返回 [{ name, config }]，格式不对时抛出带中文说明的错误。
   */
  function parseImport(text, fallbackName) {
    if (typeof text !== 'string') throw new ImportError(L('读不到文件内容', 'couldn\'t read the file'));
    if (text.length > MAX_IMPORT_BYTES) throw new ImportError(L('文件太大，不像是配置文件', 'file is too large to be a preset file'));
    var data;
    try { data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { throw new ImportError(L('不是有效的 JSON 文件', 'not a valid JSON file')); }
    if (!data || typeof data !== 'object') throw new ImportError(L('文件里没有配置', 'no presets in the file'));
    if (data.app && data.app !== FILE_APP) throw new ImportError(L('这不是健身计时的配置文件', 'this isn\'t a Workout Timer preset file'));
    if (typeof data.version === 'number' && data.version > FILE_VERSION) throw new ImportError(L('配置文件来自更新的版本，请先更新 App', 'the file comes from a newer version, please update the app first'));

    var raw;
    if (Array.isArray(data.profiles)) raw = data.profiles;
    else if (data.config) raw = [data];
    else if (looksLikeConfig(data)) raw = [{ name: data.name, config: data }];
    else throw new ImportError(L('文件里没有找到训练配置', 'no workout settings found in the file'));

    if (!raw.length) throw new ImportError(L('文件里没有配置', 'no presets in the file'));
    if (raw.length > 200) throw new ImportError(L('配置太多（超过 200 份）', 'too many presets (over 200)'));

    return raw.map(function (item, i) {
      var label = raw.length > 1 ? L('第 ' + (i + 1) + ' 份配置', 'Preset ' + (i + 1)) : L('配置', 'Preset');
      if (!item || typeof item !== 'object' || !looksLikeConfig(item.config)) throw new ImportError(L(label + '缺少训练参数', label + ' is missing workout settings'));
      checkNumbers(item.config, label);
      return { name: cleanName(item.name, fallbackName || L('导入的配置', 'Imported preset')), config: pickConfig(item.config) };
    });
  }

  var api = {
    STORE_KEY: STORE_KEY,
    Store: Store,
    pickConfig: pickConfig,
    sameConfig: sameConfig,
    summary: summary,
    cleanName: cleanName,
    uniqueName: uniqueName,
    exportText: exportText,
    safeFileName: safeFileName,
    parseImport: parseImport,
    ImportError: ImportError
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Profiles = api;
})(typeof self !== 'undefined' ? self : this);
