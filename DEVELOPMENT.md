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
