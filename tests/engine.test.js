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
  const w = new E.Workout(plan), t = new E.CueTracker(); const log=[]; const ticks=[];
  let now = 1000; w.start(now);
  for (let i=0;i<10000;i++) {
    if (opts.pauseAt && now===1000+opts.pauseAt) { w.pause(now); }
    if (opts.pauseAt && now===1000+opts.pauseAt+opts.pauseFor) { w.resume(now); }
    const st = w.state(now);
    for (const cue of t.update(st)) { if (cue.kind === 'tick') ticks.push([now-1000, cue.n]); else log.push([now-1000, E.cueText(cue, plan)]); }
    if (st.status==='done') return {log, ticks, end: now-1000, w};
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
assert.deepStrictEqual(r.log.map(x=>x[1]), ['第1个动作，开始','已过一半','还剩10秒','五','四','三','二','一','训练完成，辛苦了']);
// 动作中每秒一声滴，语音倒数、还剩10秒、一半那几秒不滴
assert.strictEqual(r.ticks.length, 59 - 5 - 2);
assert.ok(!r.ticks.some(x => x[1] <= 5 || x[1] === 10 || x[1] === 30));
assert.deepStrictEqual(r.log.slice(3, 8).map(x=>x[0]), [55000, 56000, 57000, 58000, 59000]);
// 用户的例子：动作 30 秒、休息 10 秒
p = E.buildPlan({prepSec:0, workSec:30, exerciseCount:3, restSec:10, names:['深蹲','俯卧撑','']});
r = simulate(p);
console.log(r.log.map(x=>x.join(' ')).join(' | '));
assert.deepStrictEqual(r.log.map(x=>x[1]).filter(t => t.includes('动作')), ['第1个动作，深蹲，开始','休息10秒，下一个，第2个动作，俯卧撑','第2个动作，俯卧撑，开始','休息10秒，下一个，第3个动作','第3个动作，开始']);
assert.strictEqual(r.ticks.length, 3 * (29 - 5 - 1));
// 休息只在最后 3 秒倒数，不滴
const restCounts = r.log.filter(x => x[0] >= 30000 && x[0] < 40000).map(x => x[1]);
assert.deepStrictEqual(restCounts, ['休息10秒，下一个，第2个动作，俯卧撑','三','二','一']);
assert.ok(!r.ticks.some(x => x[0] >= 30000 && x[0] < 40000));
// 默认休息 10 秒
assert.strictEqual(E.normalizeConfig({}).restSec, 10);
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
// 英文语音
p = E.buildPlan({prepSec:5, workSec:20, exerciseCount:2, restSec:10, rounds:2, roundRestSec:60, names:['Squats']});
const en = []; { const w2 = new E.Workout(p), t2 = new E.CueTracker(); w2.start(0);
  for (let ms = 0; ms <= p.totalMs + 500; ms += 250) t2.update(w2.state(ms)).forEach(c => { const s = E.cueText(c, p, 'en'); if (s) en.push(s); }); }
console.log('EN:', en.join(' | '));
assert.strictEqual(en[0], 'Get ready. Starting in 5 seconds');
assert.ok(en.includes('Round 1. Exercise 1, Squats. Go!'));
assert.ok(en.includes('Rest 10 seconds. Next up, exercise 2'));
assert.ok(en.includes('Round 1 complete. Rest 1 minute'));
assert.ok(en.includes('five') && en.includes('one') && en.includes('10 seconds left'));
assert.strictEqual(en[en.length - 1], 'Workout complete. Great job!');
assert.ok(!en.some(s => /[\u4e00-\u9fff]/.test(s.replace('Squats',''))));
assert.strictEqual(E.cueText({kind:'count', n:3}, p), '三');   // 不传语言仍是中文
console.log('ALL ENGINE TESTS PASSED (EN)');
// 等语音念完再计时：hold 期间时间不走，release 后从满格开始
{
  const p3 = E.buildPlan({prepSec:0, workSec:10, exerciseCount:2, restSec:5});
  const w3 = new E.Workout(p3); w3.start(0);
  w3.hold(150, 0);                       // 第一个动作开头停住（采样晚了 150ms，也放回开头）
  assert.strictEqual(w3.state(150).remainingMs, 10000);
  assert.strictEqual(w3.state(2500).remainingMs, 10000);   // 念了 2.5 秒，时间没走
  assert.strictEqual(w3.state(2500).status, 'running');    // 不算暂停
  w3.release(2500);
  assert.strictEqual(w3.state(3500).remainingMs, 9000);
  assert.strictEqual(w3.state(12500).segment.type, 'rest'); // 念完后满 10 秒才进休息
  w3.hold(12600, 10000);
  assert.strictEqual(w3.state(15000).remainingSec, 5);
  w3.release(15000);
  assert.strictEqual(w3.state(19999).segment.type, 'rest');
  assert.strictEqual(w3.state(20000).segment.type, 'work');
  // 停住时按暂停：暂停后不再停住，继续就接着走
  w3.hold(20100, 15000); w3.pause(21000); assert.strictEqual(w3.holding, false);
  w3.resume(30000); assert.strictEqual(w3.state(31000).elapsedMs, 16000);
  // release 只在停住时生效
  w3.release(40000); assert.strictEqual(w3.state(41000).elapsedMs, 26000 > p3.totalMs ? p3.totalMs : 26000);
  // 跳转会解除停住
  const w4 = new E.Workout(p3); w4.start(0); w4.hold(0, 0); w4.skip(1000);
  assert.strictEqual(w4.holding, false); assert.strictEqual(w4.state(2000).segment.type, 'rest');
  console.log('ALL ENGINE TESTS PASSED (HOLD)');
}
