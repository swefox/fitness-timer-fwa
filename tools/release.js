// 发布前运行：node tools/release.js
// 把版本号加 1，记下发布时间，同时更新 js/version.js 和 service-worker.js 里的 VERSION。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const verFile = path.join(root, 'js', 'version.js');
const swFile = path.join(root, 'service-worker.js');

const sw = fs.readFileSync(swFile, 'utf8');
const m = sw.match(/const VERSION = 'v(\d+)';/);
if (!m) throw new Error('service-worker.js 里找不到 VERSION');
const next = 'v' + (Number(m[1]) + 1);
const builtAt = new Date().toISOString().replace(/\.\d+Z$/, 'Z');

fs.writeFileSync(swFile, sw.replace(m[0], `const VERSION = '${next}';`));
fs.writeFileSync(verFile,
`/* 版本号和发布时间：由 tools/release.js 生成，发布前运行它，不要手改 */
self.APP_BUILD = { version: '${next}', builtAt: '${builtAt}' };
`);
console.log(`已更新到 ${next}，发布时间 ${builtAt}`);
