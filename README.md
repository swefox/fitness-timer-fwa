# 健身计时（离线 PWA）

一个装在 iPhone 主屏幕上的健身间歇计时器：动作时长、动作个数可设置，全程中文语音提示，装好后不联网也能用。

**为什么用 PWA：** 不需要 Apple 开发者账号，不用交钱，也没有免费签名的 7 天过期问题。它本质是一个被完整缓存到手机里的网页，从主屏幕打开时全屏运行，看起来和普通 App 一样。

---

## 1. 功能

- **可设置：** 每个动作秒数、动作个数、动作间休息、轮数、轮间休息、开始前准备秒数
- **语音提示（中文）：** “准备”“第 N 个动作，开始”“休息 10 秒，下一个…”“还剩 10 秒”“三、二、一”“第 N 轮完成”“训练完成”
- **提示音：** 倒数短音、开始长音、完成双音，可单独关掉
- **动作名称（可选）：** 一行一个，填了会念出来，例如“第 2 个动作，俯卧撑，开始”
- **训练中操作：** 点大圆环或“暂停”暂停/继续；⏮ 回到本段开头（刚开始 2 秒内回上一段）；⏭ 跳到下一段；“结束训练”
- **屏幕常亮：** 训练中自动申请常亮，计时页右下角显示“屏幕常亮中”
- **离开页面时自动暂停（默认开）：** 不小心锁屏或切走 App，回来时停在原处，不会漏掉动作
- 设置自动保存在手机本地，下次打开还在
- **多份配置：** 把常用的训练方案存成多份命名配置，随时加载、修改后保存、重命名、删除；还能导出成 `.json` 文件存到“文件”App，以后再导入（见第 5 节）
- 计时按时间戳计算，页面卡顿也不会走慢

## 2. 文件结构

```
fitness-timer-pwa/
├── index.html              页面
├── css/app.css             样式（深色，大字）
├── js/engine.js            计时引擎（纯逻辑，可单独测试）
├── js/profiles.js          多份配置的保存、导出和导入（纯逻辑，可单独测试）
├── js/voice.js             语音、提示音、屏幕常亮
├── js/app.js               界面和流程
├── manifest.webmanifest    主屏幕 App 信息（名字、图标、全屏）
├── service-worker.js       离线缓存
├── icons/                  图标（含 iPhone 用的 180×180）
├── tests/engine.test.js    引擎自测：node tests/engine.test.js
└── tests/profiles.test.js  配置管理自测：node tests/profiles.test.js
```

## 3. 装到 iPhone 上

### 先说一个前提：必须通过 HTTPS 打开一次

离线能力靠 Service Worker，而 iOS 只允许在 **HTTPS** 页面里启用它（`localhost` 例外，但手机访问电脑时不算 localhost）。所以：

- 用 `http://电脑IP:端口` 打开：能看到页面，但**不能离线**，加到主屏幕后断网就打不开
- 直接在手机上打开 `index.html` 文件：iOS 的文件预览不能运行这类网页 App，也不能加到主屏幕

只需要在**第一次安装时**通过 HTTPS 打开一次。装好以后断网、关掉服务器都不影响使用。下面两种方式选一种。

### 方式 A：免费静态托管（最省事，推荐）

以 GitHub Pages 为例：

1. 在 GitHub 新建一个仓库（免费账号需要设为 Public；代码里没有任何个人信息）
2. 把 `fitness-timer-pwa` 文件夹**里面的所有文件**上传到仓库根目录（`index.html` 要在最外层）
3. 仓库 Settings → Pages → Source 选 “Deploy from a branch”，分支选 `main`，目录选 `/ (root)`，保存
4. 等一两分钟，得到地址 `https://你的用户名.github.io/仓库名/`

Cloudflare Pages、Netlify 也可以，拖拽上传文件夹即可，同样免费、自带 HTTPS。

### 方式 B：在自己的 Mac 上起一个本地 HTTPS 服务

适合不想把文件放到网上的情况。需要手机和 Mac 在同一个 Wi‑Fi。

```bash
# 1. 安装本地证书工具（需要 Homebrew）
brew install mkcert
mkcert -install

# 2. 查 Mac 的局域网 IP，例如 192.168.1.20
ipconfig getifaddr en0

# 3. 在工程目录生成证书并启动 HTTPS 服务
cd fitness-timer-pwa
mkcert 192.168.1.20 localhost
npx http-server -S -C 192.168.1.20+1.pem -K 192.168.1.20+1-key.pem -p 8443
```

4. 让 iPhone 信任这个本地证书（只做一次）：
   - 在 Mac 上运行 `open "$(mkcert -CAROOT)"`，把里面的 `rootCA.pem` 用隔空投送发到 iPhone
   - iPhone：设置 → 通用 → VPN与设备管理 → 安装这个描述文件
   - iPhone：设置 → 通用 → 关于本机 → 证书信任设置 → 打开对这个证书的“完全信任”
5. iPhone 的 Safari 打开 `https://192.168.1.20:8443`

> 提醒：这个根证书能让你的 iPhone 信任这台 Mac 签发的任何证书，只用于自己的设备，`rootCA-key.pem` 不要外传。用完可以在“VPN与设备管理”里删掉描述文件，已装好的 App 不受影响。

### 添加到主屏幕

1. 用 **Safari** 打开上面的 HTTPS 地址（其他浏览器在 iOS 上也可以，但 Safari 最稳）
2. 点底部的“分享”按钮 → “添加到主屏幕”
3. 如果有“作为网页 App 打开”之类的开关，保持打开
4. 点“添加”，主屏幕上会出现“健身计时”图标

### 确认已经能离线

1. 从主屏幕图标打开一次，等页面完全显示
2. 打开飞行模式
3. 彻底关掉这个 App（上滑关闭），再从主屏幕打开
4. 能正常显示设置页、能开始计时，就说明离线安装成功

## 4. 第一次使用前

- **先点一下“试听语音”。** iOS 规定网页里的声音必须由一次点按触发，点“开始”时也会自动做这一步。
- **听不到声音时：** 检查音量和侧边静音键。提示音走的是网页音频，开了静音模式可能听不到；语音一般仍会播放。
- **想要更自然的中文语音：** iPhone 设置 → 辅助功能 → 朗读内容 → 声音 → 中文，下载一个“增强”或“高级”版本的声音。设置页底部会显示当前用的是哪个声音。

## 5. 多份配置

设置页最上面是“当前配置”。

- **另存为：** 调好参数后点“另存为”，起个名字（例如“腿部日”“HIIT 20 分钟”），就存成一份新配置，并成为当前配置。
- **修改后保存：** 当前配置的参数被改过时，名字后面会显示“（已修改）”，按钮变成“保存修改”，点一下覆盖保存。
- **我的配置：** 打开配置列表，每份配置可以：
  - **加载**：把参数填回设置页。如果当前配置有没保存的修改，会先问你
  - **重命名**：改名字；和已有名字重复时自动加 (2)
  - **导出**：生成一个 `.json` 文件，弹出分享面板，选“存储到文件”就能存到 iPhone 或 iCloud 云盘
  - **删除**：会先确认，删了不能恢复
- **全部导出到文件 / 从文件导入：** 一次导出所有配置；导入时在“文件”App 里选一个之前导出的 `.json` 文件。名字重复的会自动改名，格式不对会提示原因，不会覆盖已有配置。

配置平时存在 App 自己的本机存储里，不需要文件也能用。导出文件是备份用的：换手机、删了主屏幕图标或清除了网站数据之后，导入就能恢复。“语音提示”“提示音”“自动暂停”这几个开关是全局设置，不跟着配置走。

> 为什么不能直接读写“文件”App 里的配置：网页 App 不能自己去读手机里的任意文件，每次读取都要你在文件选择器里点一下，所以日常使用靠 App 内部存储，文件只用来备份和迁移。

配置文件格式（可以在电脑上用文本编辑器改好再导入）：

```json
{
  "app": "fitness-timer",
  "version": 1,
  "profiles": [
    {
      "name": "腿部日",
      "config": {
        "prepSec": 5, "workSec": 40, "exerciseCount": 6,
        "restSec": 15, "rounds": 2, "roundRestSec": 60,
        "names": ["深蹲", "弓步蹲", "臀桥", "侧弓步", "靠墙静蹲", "提踵"]
      }
    }
  ]
}
```

## 6. 限制，请务必了解

- **锁屏或切到后台时，计时和语音都会停。** 这是 iOS 对网页 App 的限制（原生 App 也要专门申请后台权限才能做到）。所以训练时请让屏幕一直亮着：
  - App 会自动申请屏幕常亮，计时页右下角显示“屏幕常亮中”就说明成功了
  - 如果没有显示，请到 设置 → 显示与亮度 → 自动锁定，训练期间改成“永不”
  - 默认开启“离开页面时自动暂停”，万一锁屏，回来点一下继续就行；关掉它的话，回来时会直接跳到“现在本该进行到的位置”
- **数据保存在本机。** 设置和配置存在手机本地。主屏幕上的网页 App 和 Safari 是分开计算使用的，正常使用不会被清掉；但如果在“设置 → Safari → 高级 → 网站数据”里清除，或删除主屏幕图标，设置、配置和离线缓存会一起没了，需要重新联网安装一次。重要的配置建议导出一份文件备份。
- **更新版本：** 改了代码后，把 `service-worker.js` 里的 `VERSION` 加 1（现在是 `v2`），新增文件时也加进它的 `FILES` 列表，重新上传，手机联网打开 App 一次、再关掉重开，就会换成新版本。
- **托管地址建议保留。** 已安装的 App 不依赖它，但以后更新、重装都要用到。

## 7. 在 Mac 上继续开发

不需要任何构建工具，改完直接刷新：

```bash
cd fitness-timer-pwa
python3 -m http.server 8000
# 电脑浏览器打开 http://localhost:8000（localhost 也算安全环境，离线缓存可用）
```

调试离线缓存时，可以在浏览器开发者工具的 Application → Service Workers 里勾选 “Update on reload”，避免被旧缓存干扰。

运行自测：

```bash
node tests/engine.test.js
node tests/profiles.test.js
```

## 8. 以后想做成原生 App（Capacitor + Xcode）

如果以后想要原生能力（例如锁屏后继续计时、更稳定的常亮），可以用 Capacitor 把这套网页直接包进 Xcode 工程，代码基本不用改。

**先说清楚签名：** 用免费 Apple ID 装原生 App，**仍然是 7 天到期**，需要重新从 Xcode 安装；只有付费开发者账号（99 美元/年）才是 1 年。所以只要 PWA 够用，建议一直用 PWA。

步骤（需要先装好 Xcode 和 Node.js）：

```bash
mkdir fitness-timer-ios && cd fitness-timer-ios
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/ios

# 把网页文件放进 www
mkdir www
cp -R ../fitness-timer-pwa/{index.html,css,js,icons,manifest.webmanifest} www/

npx cap init "健身计时" com.yourname.fitnesstimer --web-dir www
npx cap add ios
npx cap open ios
```

在 Xcode 里：

1. 选中工程 → Signing & Capabilities → Team 选你的 Apple ID（Personal Team），Bundle Identifier 改成独一无二的
2. 用数据线连上 iPhone，选中它，点运行
3. 第一次需要在 iPhone 上：设置 → 隐私与安全性 → 打开“开发者模式”；设置 → 通用 → VPN与设备管理 → 信任你的开发者证书

之后每次改了 `www` 里的文件，运行 `npx cap copy ios` 再在 Xcode 里重新运行。

几点说明：

- 原生壳里不使用 Service Worker（文件本来就打包在 App 里），代码已经做了判断，不会报错
- 想在原生 App 里稳定保持常亮，可以加社区插件 `@capacitor-community/keep-awake`
- 想锁屏后继续计时和播报，需要在 Xcode 里开启 Background Modes 的 Audio，并改用原生的语音/音频方案，这部分要额外开发

