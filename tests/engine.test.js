// 计时引擎自测：在工程目录运行 node tests/engine.test.js
const assert = require('assert');
const E = require(process.argv[2] || require('path').join(__dirname, '..', 'js', 'engine.js'));
// 计划结构
let p = E.buildPlan({prepSec:3, workSec:5, exerciseCount:3, restSec:2, rounds:2, roundRestSec:4});
const types = p.segments.map(s=>s.type==='roundRest'?'R':s.type[0]).join('');
assert.strictEqual(types, 'pwrwrwRwrwrw'.replace(/R/,'R'), types);
assert.strictEqual(p.totalMs, (3 + 5*6 + 2*4 + 4)*1000);
// roundRest=0 时轮间用普通休息
let p2 = E.buildPlan({prepSec:0, workSec:5, exerciseCount:2, restSec:3, rounds:2, roundRestSec:0});
assert.strictEqual(p2.segments.map(s=>s.type[0]).join(''), 'wrwrwrw');
// restSec=0
assert.strictEqual(E.buildPlan({prepSec:0, workSec:5, exerciseCount:3, restSec:0, rounds:1}).segments.length, 3);
// 非法输入被纠正
let c = E.normalizeConfig({workSec:'abc', exerciseCount:-5, rounds:999});
assert.deepStrictEqual([c.workSec,c.exerciseCount,c.rounds],[30,1,20]);

// 模拟运行，每 100ms 采样一次
function simulate(plan, opts={}) {
  const w = new E.Workout(plan), t = new E.CueTracker(); const log=[];
  let now = 1000; w.start(now);
  for (let i=0;i<10000;i++) {
    if (opts.pauseAt && now===1000+opts.pauseAt) { w.pause(now); }
    if (opts.pauseAt && now===1000+opts.pauseAt+opts.pauseFor) { w.resume(now); }
    const st = w.state(now);
    for (const cue of t.update(st)) log.push([now-1000, E.cueText(cue, plan)]);
    if (st.status==='done') return {log, end: now-1000, w};
    now += 100;
  }
  throw new Error('never finished');
}
p = E.buildPlan({prepSec:3, workSec:5, exerciseCount:2, restSec:4, rounds:1, names:['深蹲','']});
let r = simulate(p);
console.log(r.log.map(x=>x.join(' ')).join('\n'));
assert.strictEqual(r.end, (3+5+4+5)*1000);
const texts = r.log.map(x=>x[1]);
assert.deepStrictEqual(texts, ['准备','第1个动作，深蹲，开始','三','二','一','休息','三','二','一','第2个动作，开始','三','二','一','训练完成，辛苦了']);
// “开始”在 3000ms 准时
assert.deepStrictEqual(r.log[1], [3000,'第1个动作，深蹲，开始']);
assert.deepStrictEqual(r.log[2], [5000,'三']); // 正好剩 3 秒
// 暂停 5 秒，总时长相应顺延
r = simulate(p, {pauseAt: 4000, pauseFor: 5000});
assert.strictEqual(r.end, 17000 + 5000);
// 还剩10秒 / 一半
p = E.buildPlan({prepSec:0, workSec:60, exerciseCount:1, rounds:1});
r = simulate(p);
assert.deepStrictEqual(r.log.map(x=>x[1]), ['第1个动作，开始','已过一半','还剩10秒','三','二','一','训练完成，辛苦了']);
// 多轮播报
p = E.buildPlan({prepSec:0, workSec:4, exerciseCount:1, restSec:0, rounds:2, roundRestSec:5});
r = simulate(p);
assert.ok(r.log.map(x=>x[1]).includes('第1轮完成，休息5秒'));
assert.ok(r.log.map(x=>x[1]).includes('第2轮，第1个动作，开始'));
p = E.buildPlan({prepSec:5, workSec:20, exerciseCount:2, restSec:10, names:['深蹲','俯卧撑']});
r = simulate(p); console.log(r.log.map(x=>x.join(' ')).join(' | '));
assert.ok(r.log.map(x=>x[1]).includes('休息10秒，下一个，第2个动作，俯卧撑'));
assert.strictEqual(r.log[0][1], '准备，5秒后开始');
// 跳过与后退
p = E.buildPlan({prepSec:3, workSec:10, exerciseCount:2, restSec:5});
let w = new E.Workout(p); w.start(0);
w.skip(1000); assert.strictEqual(w.state(1000).segment.type,'work');
w.skip(1500); assert.strictEqual(w.state(1500).segment.type,'rest');
w.back(2000); assert.strictEqual(w.state(2000).segment.type,'work'); // 刚进入 <2s → 回上一段
w.back(5000); assert.strictEqual(w.state(5000).segment.elapsedInSegMs===undefined, true);
assert.strictEqual(w.state(5000).elapsedInSegMs, 0);
// 后台跳过多段：只播当前段
p = E.buildPlan({prepSec:2, workSec:5, exerciseCount:3, restSec:2});
w = new E.Workout(p); const t = new E.CueTracker(); w.start(0);
t.update(w.state(0));
const jump = t.update(w.state(12500)).map(c=>E.cueText(c,p));
assert.strictEqual(jump.length, 1); console.log('jump ->', jump);
console.log('ALL ENGINE TESTS PASSED');
