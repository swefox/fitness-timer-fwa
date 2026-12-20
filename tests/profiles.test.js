// 多份配置自测：在工程目录运行 node tests/profiles.test.js
const assert = require('assert');
const path = require('path');
const P = require(path.join(__dirname, '..', 'js', 'profiles.js'));

function memStorage() { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, _m: m }; }

// 新建、覆盖保存、重命名、删除
const st = memStorage();
let s = new P.Store(st);
const a = s.create('腿部日', { workSec: 40, exerciseCount: 6, restSec: 15, names: ['深蹲', '弓步', ''], speech: false });
assert.strictEqual(s.active().id, a.id);
assert.deepStrictEqual(a.config.names, ['深蹲', '弓步']);          // 末尾空行去掉
assert.ok(!('speech' in a.config));                                // 开关不放进配置
const b = s.create('腿部日', { workSec: 20 });
assert.strictEqual(b.name, '腿部日 (2)');                          // 重名自动加序号
s.update(a.id, { workSec: 45, exerciseCount: 6, restSec: 15 });
assert.strictEqual(s.get(a.id).config.workSec, 45);
assert.strictEqual(s.rename(b.id, '腿部日').name, '腿部日 (2)');   // 改成已存在的名字
assert.strictEqual(s.rename(b.id, '  上肢  ').name, '上肢');
assert.strictEqual(s.rename(b.id, '').name, '上肢');                // 空名字保持原名
assert.strictEqual(P.cleanName('x'.repeat(50)).length, 30);
// 重新读取（模拟重开 App）
s = new P.Store(st);
assert.deepStrictEqual(s.list().map(p => p.name), ['腿部日', '上肢']);
assert.strictEqual(s.active().name, '上肢');                        // 最后新建的是当前配置
assert.ok(s.remove(b.id));
assert.strictEqual(s.active(), null);
assert.strictEqual(new P.Store(st).list().length, 1);
// 是否已修改
assert.ok(P.sameConfig({ workSec: 45, exerciseCount: 6, restSec: 15 }, s.get(a.id).config));
assert.ok(!P.sameConfig({ workSec: 46, exerciseCount: 6, restSec: 15 }, s.get(a.id).config));
// 存储被写坏也不崩
const bad = memStorage(); bad.setItem(P.STORE_KEY, '{not json');
assert.strictEqual(new P.Store(bad).list().length, 0);

// 导出 → 导入往返
const text = P.exportText(s.list());
const data = JSON.parse(text);
assert.strictEqual(data.app, 'fitness-timer');
const items = P.parseImport(text);
assert.strictEqual(items.length, 1);
assert.strictEqual(items[0].name, '腿部日');
assert.strictEqual(items[0].config.workSec, 45);
const added = s.addImported(items);
assert.strictEqual(added[0].name, '腿部日 (2)');                    // 导入重名自动改名
// 其他可接受的格式
assert.strictEqual(P.parseImport(JSON.stringify({ name: '单份', config: { workSec: '25', exerciseCount: 3 } }))[0].config.workSec, 25);
assert.strictEqual(P.parseImport(JSON.stringify({ workSec: 30, exerciseCount: 5 }), '文件名')[0].name, '文件名');
assert.strictEqual(P.parseImport('\uFEFF' + JSON.stringify({ workSec: 30 }))[0].config.workSec, 30);
// 超范围的数字被收到合理范围
assert.strictEqual(P.parseImport(JSON.stringify({ workSec: 999999, exerciseCount: 0 }))[0].config.exerciseCount, 1);
// 格式不对时给出中文原因
const bads = [
  ['hello', '不是有效的 JSON'],
  ['[]', '没有找到'],
  [JSON.stringify({ app: 'other', profiles: [] }), '不是健身计时'],
  [JSON.stringify({ app: 'fitness-timer', version: 99, profiles: [] }), '更新的版本'],
  [JSON.stringify({ profiles: [] }), '没有配置'],
  [JSON.stringify({ profiles: [{ name: 'x', config: { foo: 1 } }] }), '缺少训练参数'],
  [JSON.stringify({ workSec: 'abc' }), '不是数字'],
  [JSON.stringify({ workSec: 30, names: 'a' }), '动作名称'],
  ['{"workSec":30,"x":"' + 'a'.repeat(300 * 1024) + '"}', '太大']
];
for (const [t, msg] of bads) {
  assert.throws(() => P.parseImport(t), e => e instanceof P.ImportError && e.message.includes(msg), msg);
}
assert.strictEqual(P.safeFileName('a/b:c?'), 'abc.json');
console.log(P.summary(s.get(a.id).config));
console.log('ALL PROFILE TESTS PASSED');

// 版本号：js/version.js 和 service-worker.js 必须一致
{
  const fs = require('fs');
  const ver = fs.readFileSync(path.join(__dirname, '..', 'js', 'version.js'), 'utf8').match(/version: '(v\d+)'/)[1];
  const sw = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8').match(/const VERSION = '(v\d+)'/)[1];
  assert.strictEqual(ver, sw, 'js/version.js 和 service-worker.js 的版本号不一致');
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8').includes("'./js/version.js'"));
  console.log('VERSION OK', ver);
}
