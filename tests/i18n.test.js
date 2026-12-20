// 中英文文字表自测：node tests/i18n.test.js
const assert = require('assert');
const I = require(require('path').join(__dirname, '..', 'js', 'i18n.js'));
const zh = Object.keys(I.STRINGS.zh), en = Object.keys(I.STRINGS.en);
zh.forEach(k => assert.ok(en.includes(k), '英文缺少 ' + k));
en.forEach(k => assert.ok(zh.includes(k) || k.endsWith('_one'), '中文缺少 ' + k));
en.forEach(k => assert.ok(!/[\u4e00-\u9fff]/.test(I.STRINGS.en[k]), '英文里有中文 ' + k));
const mem = {}; const st = { getItem: k => mem[k] || null, setItem: (k, v) => { mem[k] = v; } };
assert.strictEqual(I.load(st), 'zh');
assert.strictEqual(I.t('total', { time: '1:00', n: 3 }), '总时长 1:00 · 共 3 个动作');
I.setLang('en', st);
assert.strictEqual(mem[I.STORE_KEY], 'en');
assert.strictEqual(I.t('total', { time: '1:00', n: 1 }), 'Total 1:00 · 1 exercise');
assert.strictEqual(I.t('total', { time: '1:00', n: 3 }), 'Total 1:00 · 3 exercises');
I.setLang('fr', st); assert.strictEqual(I.lang(), 'en');
console.log('ALL I18N TESTS PASSED');
