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
