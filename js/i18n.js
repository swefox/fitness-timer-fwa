/*
 * 界面语言（中文 / English）。选择保存在本机，下次打开沿用。
 * HTML 里用 data-i18n（文字）、data-i18n-aria（无障碍标签）、data-i18n-ph（占位文字）标出要翻译的地方。
 */
(function (root) {
  'use strict';

  var STORE_KEY = 'fitness-timer.lang';

  var S = {
    zh: {
      'app.title': '健身计时',
      'total': '总时长 {time} · 共 {n} 个动作',
      'profile.current': '当前配置',
      'profile.unsaved': '未保存',
      'profile.mine': '我的配置',
      'profile.save': '保存',
      'profile.saveChanges': '保存修改',
      'profile.saveAs': '另存为',
      'row.workSec': '每个动作', 'row.workSec.unit': '秒',
      'row.exerciseCount': '动作个数', 'row.exerciseCount.unit': '个',
      'row.restSec': '动作间休息', 'row.restSec.unit': '秒，0 为不休息',
      'row.rounds': '轮数', 'row.rounds.unit': '轮',
      'row.roundRestSec': '轮间休息', 'row.roundRestSec.unit': '秒',
      'row.prepSec': '开始前准备', 'row.prepSec.unit': '秒',
      'aria.minus': '减少', 'aria.plus': '增加',
      'opt.speech': '语音提示',
      'opt.tick': '动作中每秒滴声',
      'opt.beep': '提示音', 'opt.beep.note': '关掉语音时用来代替语音',
      'opt.autopause': '离开页面时自动暂停',
      'btn.testVoice': '试听语音',
      'names.summary': '动作名称（可选）',
      'names.hint': '一行一个，按顺序对应第 1、2、3…个动作。填了会念出来，不填只念序号。',
      'names.placeholder': '深蹲\n俯卧撑\n平板支撑',
      'btn.start': '开始',
      'aria.setup': '设置', 'aria.run': '计时', 'aria.done': '完成',
      'aria.ring': '点按暂停或继续',
      'run.pausedTag': '已暂停 · 点按继续',
      'aria.back': '上一段', 'aria.skip': '下一段',
      'btn.pause': '暂停', 'btn.resume': '继续',
      'btn.stop': '结束训练',
      'done.title': '训练完成',
      'btn.again': '再来一次',
      'btn.home': '返回设置',
      'sheet.close': '完成',
      'sheet.empty': '还没有保存的配置。在设置页调好参数后，点“另存为”起个名字就行。',
      'sheet.import': '从文件导入',
      'sheet.exportAll': '全部导出到文件',
      'sheet.hint': '导出的是 .json 文件，可以存到“文件”App 或 iCloud 云盘，换手机或重装后再导入。',
      'p.defaultName': '{w}秒 × {n}个',
      'p.nameEmpty': '名字不能为空',
      'p.askName': '给这份配置起个名字',
      'p.newName': '新名字',
      'p.savedAs': '已保存为「{name}」',
      'p.savedTo': '已保存到「{name}」',
      'p.confirmLoad': '「{name}」的修改还没保存，加载后这些修改会丢掉。继续？',
      'p.loaded': '已加载「{name}」',
      'p.renamed': '已改名为「{name}」',
      'p.renamedDup': '名字重复，已改为「{name}」',
      'p.confirmDelete': '删除「{name}」？删除后不能恢复，除非你导出过文件。',
      'p.deleted': '已删除「{name}」',
      'p.exported': '已导出 {file}',
      'p.nothingToExport': '还没有可导出的配置',
      'p.filePrefix': '健身计时-',
      'p.fileAll': '健身计时-全部配置',
      'p.importFailed': '导入失败：{msg}',
      'p.importBadFormat': '文件格式不对',
      'p.importUnreadable': '导入失败：读不到这个文件',
      'p.importedOne': '已导入「{name}」，点“加载”即可使用',
      'p.importedMany': '已导入 {n} 份配置',
      'p.load': '加载', 'p.rename': '重命名', 'p.export': '导出', 'p.delete': '删除',
      'build': '版本 {v}', 'build.time': ' · {t} 发布',
      'env.noSpeech': '这个浏览器不支持语音，只有提示音',
      'env.voice': '语音：{name}',
      'env.noWake': '不支持自动常亮，请把“自动锁定”调长',
      'env.addHome': '用 Safari 分享 → 添加到主屏幕后可离线使用',
      'voice.default': '系统默认', 'voice.none': '不支持',
      'confirm.stop': '结束这次训练？',
      'done.summary': '用时 {time} · {r} 轮 × {n} 个动作',
      'phase.prep': '准备', 'phase.work': '动作', 'phase.rest': '休息', 'phase.roundRest': '轮间休息',
      'run.round': '第 {r} / {total} 轮',
      'run.exercise': '第 {e} / {n} 个动作',
      'run.next': '下一个：第 {e} 个',
      'run.nextAfterRest': '下一个：第 {e} 个动作',
      'run.last': '最后一个，坚持住',
      'run.prepTitle': '准备开始',
      'run.roundDone': '第 {r} 轮完成',
      'run.restTitle': '休息一下',
      'run.left': '剩余 {time}',
      'wake.on': '屏幕常亮中',
      'wake.off': '请关闭自动锁定'
    },
    en: {
      'app.title': 'Workout Timer',
      'total': 'Total {time} · {n} exercises',
      'total_one': 'Total {time} · 1 exercise',
      'profile.current': 'Current preset',
      'profile.unsaved': 'Not saved',
      'profile.mine': 'My presets',
      'profile.save': 'Save',
      'profile.saveChanges': 'Save changes',
      'profile.saveAs': 'Save as',
      'row.workSec': 'Each exercise', 'row.workSec.unit': 'seconds',
      'row.exerciseCount': 'Exercises', 'row.exerciseCount.unit': 'how many',
      'row.restSec': 'Rest between exercises', 'row.restSec.unit': 'seconds, 0 for no rest',
      'row.rounds': 'Rounds', 'row.rounds.unit': 'how many',
      'row.roundRestSec': 'Rest between rounds', 'row.roundRestSec.unit': 'seconds',
      'row.prepSec': 'Get-ready countdown', 'row.prepSec.unit': 'seconds',
      'aria.minus': 'Decrease', 'aria.plus': 'Increase',
      'opt.speech': 'Voice prompts',
      'opt.tick': 'Tick every second during exercise',
      'opt.beep': 'Beeps', 'opt.beep.note': 'Used instead of voice when voice is off',
      'opt.autopause': 'Pause when leaving the app',
      'btn.testVoice': 'Test voice',
      'names.summary': 'Exercise names (optional)',
      'names.hint': 'One per line, in order for exercise 1, 2, 3… Names are read aloud; if empty, only the number is read.',
      'names.placeholder': 'Squats\nPush-ups\nPlank',
      'btn.start': 'Start',
      'aria.setup': 'Settings', 'aria.run': 'Timer', 'aria.done': 'Done',
      'aria.ring': 'Tap to pause or resume',
      'run.pausedTag': 'Paused · tap to resume',
      'aria.back': 'Previous', 'aria.skip': 'Next',
      'btn.pause': 'Pause', 'btn.resume': 'Resume',
      'btn.stop': 'End workout',
      'done.title': 'Workout complete',
      'btn.again': 'Go again',
      'btn.home': 'Back to settings',
      'sheet.close': 'Done',
      'sheet.empty': 'No saved presets yet. Set things up on the settings screen, then tap "Save as" and give it a name.',
      'sheet.import': 'Import from file',
      'sheet.exportAll': 'Export all to file',
      'sheet.hint': 'Exports a .json file you can keep in the Files app or iCloud Drive, then import on a new phone or after reinstalling.',
      'p.defaultName': '{w}s × {n}',
      'p.nameEmpty': 'Name can\'t be empty',
      'p.askName': 'Name this preset',
      'p.newName': 'New name',
      'p.savedAs': 'Saved as "{name}"',
      'p.savedTo': 'Saved to "{name}"',
      'p.confirmLoad': 'Unsaved changes to "{name}" will be lost if you load this. Continue?',
      'p.loaded': 'Loaded "{name}"',
      'p.renamed': 'Renamed to "{name}"',
      'p.renamedDup': 'That name is taken, renamed to "{name}"',
      'p.confirmDelete': 'Delete "{name}"? This can\'t be undone unless you exported it.',
      'p.deleted': 'Deleted "{name}"',
      'p.exported': 'Exported {file}',
      'p.nothingToExport': 'No presets to export yet',
      'p.filePrefix': 'Workout Timer-',
      'p.fileAll': 'Workout Timer-all presets',
      'p.importFailed': 'Import failed: {msg}',
      'p.importBadFormat': 'wrong file format',
      'p.importUnreadable': 'Import failed: couldn\'t read this file',
      'p.importedOne': 'Imported "{name}". Tap Load to use it.',
      'p.importedMany': 'Imported {n} presets',
      'p.load': 'Load', 'p.rename': 'Rename', 'p.export': 'Export', 'p.delete': 'Delete',
      'build': 'Version {v}', 'build.time': ' · released {t}',
      'env.noSpeech': 'This browser has no speech, beeps only',
      'env.voice': 'Voice: {name}',
      'env.noWake': 'Can\'t keep the screen on, so set Auto-Lock longer',
      'env.addHome': 'In Safari, tap Share → Add to Home Screen to use offline',
      'voice.default': 'System default', 'voice.none': 'Not supported',
      'confirm.stop': 'End this workout?',
      'done.summary': 'Time {time} · {r} rounds × {n} exercises',
      'phase.prep': 'Get ready', 'phase.work': 'Work', 'phase.rest': 'Rest', 'phase.roundRest': 'Round rest',
      'run.round': 'Round {r} / {total}',
      'run.exercise': 'Exercise {e} / {n}',
      'run.next': 'Next: exercise {e}',
      'run.nextAfterRest': 'Next: exercise {e}',
      'run.last': 'Last one, keep going',
      'run.prepTitle': 'Get ready',
      'run.roundDone': 'Round {r} complete',
      'run.restTitle': 'Take a break',
      'run.left': '{time} left',
      'wake.on': 'Screen stays on',
      'wake.off': 'Turn off Auto-Lock'
    }
  };

  var lang = 'zh';

  function fmt(s, vars) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m;
    });
  }

  /** 取当前语言的文字；英文缺的退回中文。vars.n === 1 时优先用 key_one（英文单数） */
  function t(key, vars) {
    var table = S[lang] || S.zh;
    var s;
    if (vars && vars.n === 1 && table[key + '_one'] != null) s = table[key + '_one'];
    else s = table[key] != null ? table[key] : S.zh[key];
    return s == null ? key : fmt(s, vars);
  }

  function getLang() { return lang; }

  function load(storage) {
    try {
      var l = storage && storage.getItem(STORE_KEY);
      if (l && S[l]) lang = l;
    } catch (e) { /* 存储不可用时用默认中文 */ }
    return lang;
  }

  function setLang(l, storage) {
    if (!S[l]) return lang;
    lang = l;
    try { if (storage) storage.setItem(STORE_KEY, l); } catch (e) { /* 忽略 */ }
    return lang;
  }

  /** 把页面上标了 data-i18n 的地方换成当前语言 */
  function apply(doc) {
    doc = doc || root.document;
    if (!doc) return;
    var each = function (sel, fn) { Array.prototype.forEach.call(doc.querySelectorAll(sel), fn); };
    each('[data-i18n]', function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    each('[data-i18n-aria]', function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
    each('[data-i18n-ph]', function (el) { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph'))); });
    if (doc.documentElement) doc.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    doc.title = t('app.title');
  }

  var api = { STORE_KEY: STORE_KEY, STRINGS: S, t: t, lang: getLang, load: load, setLang: setLang, apply: apply };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.I18n = api;
})(typeof self !== 'undefined' ? self : this);
