# 在本机打开作品集

`docs/` 中的静态页面直接使用各项目仓库里的真实截图，无需后端、外部字体或构建工具。

```sh
git clone https://github.com/Damocles1-study/Damocles1-study.git
cd Damocles1-study
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

在浏览器访问 `http://127.0.0.1:8000/`。页面不保存搜索内容。即使关闭 JavaScript，全部项目及外链仍可浏览。

## 浏览器回归

测试用 Node.js、Playwright 和本机 Chrome。另开终端，在仓库根目录把依赖装在临时目录。

```sh
tooling=$(mktemp -d)
npm install --prefix "$tooling" --no-save --ignore-scripts playwright@1.62.1
NODE_PATH="$tooling/node_modules" node tests/browser.cjs
```

测试依次检查 1440、390、820、320、1050 像素宽度，比较全图加载、六项切换、筛选、搜索重置、刷新和不启用脚本时的列表。访问外部项目、原生应用和下载文件要另外核对。

寄景中的馆藏作品及字体来源见[寄景馆藏索引](https://github.com/Damocles1-study/fieldpost/blob/main/docs/credits.md)。其他应用的运行环境、第三方组件和已知限制分别见各自仓库。

## 录制两段操作

[录屏脚本](tools/record-shows.cjs)沿用早期学习站演示工程的做法，用 Playwright 建临时会话，分别操作四个页面。视觉实验用程序生成的灰度孔、合成板和车流。复盘部分使用循环队列、极限实验和两篇原创样例。录制时请使用公开入口，避免个人历史或自备课件入镜。

先按上节装好 Playwright。录制需要本机有 Chrome、FFmpeg 和 FFprobe，浏览器测试还会用到 Playwright 的录屏组件。若缺少该组件，可在同一终端执行下方第一行。只查看网页无需这些依赖。

```sh
"$tooling/node_modules/.bin/playwright" install ffmpeg
NODE_PATH="$tooling/node_modules" node tools/record-shows.cjs
NODE_PATH="$tooling/node_modules" node tests/recordings.cjs
```

不带参数录制两组。附加 `vision` 或 `review` 只录一组。脚本需要访问对应的 GitHub Pages，输出在新建的 `replays-…` 目录，不覆盖现有影片。键盘和鼠标操作按原速保留。每组按 8、7、7、8 秒拼接四段，去掉加载和关闭窗口的等待。输出为无声 H.264 MP4，每段 30 秒，1280 × 900，25 帧每秒。

先逐段核对内容，再考虑更新 `docs/clips/`。字幕为可选 WebVTT，随镜头内容单独校对。浏览器测试覆盖首次跳转、分段选择、两段片子的互斥播放和字幕。网站在点播前不请求视频。点某个时间后，若播放器还不能定位到该处，会在浏览器内暂存同站短片供跳转，关闭页面即释放。

## 离线合集

下载发行页中的 `Portfolio-Offline-2026.12.2.zip`，完整解压，在“作品集”目录双击 `打开作品集.html`。可以先断网，试一下“微孔复判 → 三帧补查”，再点“操作实录”。带 ↗ 的网页、源码与发行入口需要联网。

这是 2026 年 12 月的固定版本。合集可浏览 25 个项目的 116 张运行截图，包含两段带中文字幕的操作实录和约 15 秒的驾驶台实录。点图进入多图浏览，方向键或触控滑动翻页，Esc 关闭。画面和输入来源列在包内的 `site/sources.txt`。

以下 11 项可以离线操作。

- 微孔复判、微鉴、取景。可调测量方向、补查门槛、检测框分数与导出验收上限。微鉴展示本机计算后的对照，取景保留合成演示和历史匿名计数。浏览器无需加载模型。
- 栖山、StudyMate、收齐。使用模拟命令、示例笔记与合成名单。栖山在这个合集中只用内存，刷新会丢弃本次演示进度。需要长期练习可另取栖山自己的离线版。
- 月湾路口、第 28 毫秒、合页、408 循环队列。月湾路口需要 WebGL。408 只含模拟器，其他学习内容按原站点链接访问。
- 过堂风和配册顺路。搜“美学前端视觉研究”，从过堂风进入晨暮对照。切换中英文，点「全册」进入配册。两册的绘画底图由 AI 生成。

对应源码、完整工作台与原生应用请从各自仓库获取。合集没有加入训练权重、真实车辆照片、个人记录或教材题库。随月湾路口分发的 Three.js 保留原 MIT 许可，见 `apps/stopline-junction/vendor/THREE-LICENSE.txt`。画作来源见[寄景馆藏索引](https://github.com/Damocles1-study/fieldpost/blob/main/docs/credits.md)。

### 从指定版本重建

在仓库根目录，用 Python 3.9 或更新版本运行。无需第三方 Python 包。

```sh
python3 tools/offline/build.py --fetch
```

构建器只取[清单](tools/offline/snapshot.json)列出的公开文件，按提交锁定 26 个来源仓库。首次拉取 214 份文件，约 59 MB。文件逐件比对长度和 SHA-256，不执行下载的代码。有些源文件要调整导航、字幕加载或演示存储。截图原样打包，压缩后逐件核对。默认输出到当前目录，已存在时停止，`--out` 可指定另一个文件名。构建时会移除网页上的旧版下载入口，避免在离线包内重复下载合集。

也可以完全断网构建。把包含指定提交的 Git 克隆放在同一目录下，子目录名称与 GitHub 仓库同名。以这个上层目录的路径替换下面的 `./sources`。

```sh
python3 tools/offline/build.py --repos ./sources --out local-demo.zip
```

比较下载版时，可在 ZIP 和校验值所在目录执行 `shasum -a 256 -c SHA256SUMS.txt`。自己构建时，不同系统的压缩库可能产生不同压缩流。要比较内容，请在解压后的“作品集”目录对照包内的 `SHA256SUMS.txt`。

### 在断网条件下检查交互

沿用上文的测试依赖，将 `./作品集` 换成解压后目录的实际位置。

```sh
NODE_PATH="$tooling/node_modules" node tests/offline.cjs ./作品集
```

用新的浏览器上下文直接访问本地文件，拒绝 HTTP 和 HTTPS 请求。在 1320 和 390 像素宽度下核对分类、搜索、截图顺序和解码尺寸、视频分段和字幕。再操作十一件作品，检查 0.25 与 0.40 的误放数、取景分数重置、队列回绕、模拟机房端口与双语画册的跨页、长图和返回。测试通过只代表这些场景和浏览器环境。有对应的 Playwright WebKit 时可追加 `--webkit`。
