"""从已列明的仓库提交生成可直接用浏览器打开的静态作品集。Python 3.9+。"""

from concurrent.futures import ThreadPoolExecutor
from fnmatch import fnmatchcase
from html import escape as e
from pathlib import Path, PurePosixPath
from time import sleep
from urllib.parse import quote
from urllib.request import Request, urlopen
import argparse
import hashlib
import io
import json
import re
import subprocess
import zipfile

if not __debug__:
    raise SystemExit("请勿禁用断言，构建需要核对模板和图片。")

HERE = Path(__file__).resolve().parent
who = "Damocles1-study"
site = "https://damocles1-study.github.io/"
gh = "https://github.com/" + who + "/"
ROOT = "作品集"
outname = "Portfolio-Offline-2026.12.zip"


def options():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument(
        "--repos", type=Path, help="已克隆 25 个仓库的共同上层目录，仓库目录名须与 GitHub 一致"
    )
    group.add_argument(
        "--fetch", action="store_true", help="从 GitHub 拉取清单中的 184 个文件，约 51 MB"
    )
    parser.add_argument(
        "--out", type=Path, default=Path(outname), help="新的 ZIP 路径，不覆盖已有文件"
    )
    args = parser.parse_args()
    if args.out.exists():
        parser.error("目标文件已存在，请用 --out 指定新文件。")
    return args


def validate_path(rel):
    parts = PurePosixPath(rel)
    if (
        not rel
        or parts.is_absolute()
        or rel != str(parts)
        or ".." in parts.parts
        or "\\" in rel
        or ":" in rel
    ):
        raise ValueError("路径无效 " + rel)


def fetch(repo, sha, rel, limit):
    link = "https://raw.githubusercontent.com/" + who + "/" + repo + "/" + sha + "/" + quote(rel)
    req = Request(link, headers={"User-Agent": "OfflinePortfolio-Builder/1"})
    for attempt in range(3):
        try:
            with urlopen(req, timeout=40) as response:
                if response.status != 200 or not response.url.startswith(
                    "https://raw.githubusercontent.com/"
                ):
                    raise ValueError("无法核实来源 " + link)
                return response.read(limit + 1)
        except OSError:
            if attempt == 2:
                raise
            sleep(attempt + 1)


def read_input(pair):
    n, rel = pair
    validate_path(rel)
    h = meta[n]["remote"]
    size, digest = meta[n]["sources"][rel]
    if not re.fullmatch("[a-zA-Z0-9][a-zA-Z0-9._-]*", n) or not re.fullmatch("[0-9a-f]{40}", h):
        raise ValueError("仓库或提交标识无效")
    if not 0 < size <= 10_000_000:
        raise ValueError("文件大小超出这版预期")
    if args.repos:
        raw = subprocess.check_output(
            ["git", "--no-pager", "-C", str(args.repos / n), "cat-file", "blob", h + ":" + rel]
        )
    else:
        raw = fetch(n, h, rel, size)
    if len(raw) != size or hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError("文件内容不符 " + n + "/" + rel)
    return pair, raw


args = options()
snapshot = json.loads((HERE / "snapshot.json").read_text(encoding="utf-8"))
projects = snapshot["projects"]
meta = snapshot["sources"]
snaps = snapshot["screenshots"]
jobs = [(n, r) for n, info in meta.items() for r in info["sources"]]
assert len(projects) == 24 and len(meta) == 25 and len(jobs) == 184
print("按提交读取并核对", len(jobs), "个文件", flush=True)
with ThreadPoolExecutor(max_workers=4) as pool:
    inputs = dict(pool.map(read_input, jobs))


def file(n, rel):
    inspected.add(n)
    return inputs[(n, rel)]


demos = {
    "pcb-microvia": (
        "index.html#angle",
        "index.html scope-engine.js scope.css scope.js trials.js threshold/all.csv threshold/index.html",
    ),
    "microsight": (
        "index.html#shift",
        "index.html demo/cases.js demo/replay.js demo/scores.csv second-light/index.html",
    ),
    "qujing-vision": (
        "index.html#104",
        "index.html *.js *.css examples/frame-*.png examples/results.js road.html transfer/model.html transfer/air/*.csv transfer/air/*.py",
    ),
    "qishan": (
        "index.html#room",
        "docs/index.html docs/reader.js docs/style.css docs/terminal.js docs/见微.html docs/icon.png docs/mountains.png",
    ),
    "frame-queue-lab": ("index.html#tie", "index.html"),
    "studymate-search": (
        "index.html#serial",
        "index.html web/app.js web/engine.js web/style.css web/sample.js",
    ),
    "shouqi": ("index.html#sample", "index.html"),
    "stopline-junction": (
        "index.html",
        "index.html vendor/THREE-LICENSE.txt vendor/three.min.js simulation.js observation.js review.js scene.js map.js metrics.js",
    ),
    "hinge-lab": ("index.html", "index.html"),
    "kaoyan-408": ("index.html", "模拟器_循环队列.html"),
}
additional = {
    "pcb-microvia": ("三帧补查", "threshold/index.html#sample=2&limit=25"),
    "microsight": ("第二束光", "second-light/index.html#board-07"),
    "qujing-vision": ("导出误差", "transfer/model.html#transfer"),
    "qishan": ("见微读本", "见微.html"),
}
zfiles = {}
origin = {}
photo_data = {}
inspected = set()


def add(dest, data, source=""):
    validate_path(dest)
    assert dest not in zfiles
    zfiles[dest] = data if isinstance(data, bytes) else data.encode()
    origin[dest] = source


def link(n):
    return "apps/" + n + "/" + demos[n][0]


def another(n):
    return "apps/" + n + "/" + additional[n][1]


def sc(n, rel):
    return gh + n + "/blob/" + meta[n]["remote"] + "/" + quote(rel)


def st(data, old, new, count=1):
    assert data.count(old) == count, (old, data.count(old), count)
    return data.replace(old, new)


def localcsp(text):
    # Offline-only policy. No inline-script exception is introduced.
    def adjust(match):
        meta = match[0]
        for typ in ["img-src", "script-src", "style-src", "media-src"]:
            meta = (
                meta.replace(typ + " 'self';", typ + " 'self' file:;")
                .replace(typ + " 'self' data:", typ + " 'self' file: data:")
                .replace(typ + " 'self' blob:", typ + " 'self' file: blob:")
            )
        return meta

    return re.sub('<meta http-equiv="Content-Security-Policy" [^>]+>', adjust, text)


for n, (entry, paths) in demos.items():
    for glob in paths.split():
        found = sorted(
            name
            for name in meta[n]["sources"]
            if fnmatchcase(name, glob) and name.count("/") == glob.count("/")
        )
        assert found, (n, glob)
        for f in found:
            b = file(n, f)
            relative = f
            if n == "qishan":
                relative = f.removeprefix("docs/")
                if f.endswith(".js"):
                    # Do not read the file:// storage of any copy of the original software.
                    s = b.decode()
                    s, k = re.subn(
                        r"const qishanDemo=typeof location[^\n]+\n [^\n]+",
                        "const qishanDemo=true // Exhibition mode uses an in-memory store, including on file URLs.",
                        s,
                    )
                    assert k == 1
                    s = s.replace("在线手记仅在本页暂存", "演示手记仅在本页暂存").replace(
                        "在线试用", "离线演示"
                    )
                    b = s.encode()
            if n == "kaoyan-408":
                relative = "index.html"
                s = b.decode().replace(
                    'href="index.html">← 返回 408 复盘中心',
                    'href="../../打开作品集.html#catalog">← 返回作品集',
                )
                s = s.replace("配套复习：", "联网查看　").replace(
                    'href="练习系统/',
                    'target="_blank" rel="noopener noreferrer" href="'
                    + site
                    + "kaoyan-408/练习系统/",
                )
                assert 'href="练习系统/' not in s
                b = s.encode()
            if f.endswith(".html"):
                b = localcsp(b.decode()).encode()
            add("apps/" + n + "/" + relative, b, sc(n, f))
for n, t in projects.items():
    pics = snaps[n]["images"]
    assert all(img["alt"] for img in pics)
    ordered = sorted(pics, key=lambda a: a["path"] != t["source"])
    assert ordered[0]["sha256"] == t["sha"]
    photo_data[n] = {"title": t["name"], "images": []}
    for i, img in enumerate(ordered):
        rel = img["path"]
        data = file(n, rel)
        assert hashlib.sha256(data).hexdigest() == img["sha256"]
        dest = (
            "site/" + t["src"]
            if not i
            else "site/stills/" + n + f"-{i+1:02}" + Path(rel).suffix.lower()
        )
        add(dest, data, sc(n, rel))
        photo_data[n]["images"].append(
            {"src": dest, "alt": img["alt"], "w": img["natural"][0], "h": img["natural"][1]}
        )
assert sum(len(r["images"]) for r in photo_data.values()) == 111
assert (
    len(
        {
            hashlib.sha256(zfiles[v["src"]]).digest()
            for t in photo_data.values()
            for v in t["images"]
        }
    )
    == 111
)
add("site/portfolio.css", file(who, "docs/portfolio.css"), sc(who, "docs/portfolio.css"))
add("site/cinema.css", file(who, "docs/cinema.css"), sc(who, "docs/cinema.css"))
js = file(who, "docs/portfolio.js").decode()
js = st(
    js,
    "active === 'all' || card.dataset.kind === active",
    "active === 'all' || card.dataset.kind === active || (active === 'offline' && card.dataset.local === '1')",
)
add("site/portfolio.js", js, sc(who, "docs/portfolio.js"))
add("site/offline.css", (HERE / "gallery.css").read_bytes())
add(
    "site/offline.js",
    "'use strict';\nconst records="
    + json.dumps(photo_data, ensure_ascii=False, separators=(",", ":"))
    + ";\n"
    + (HERE / "gallery.js").read_text(encoding="utf-8"),
)


def anchor(href, label, cls="", key="", blank=False):
    attrs = ' target="_blank" rel="noreferrer noopener"' if blank else ""
    if key:
        attrs += f' data-open="{key}" aria-haspopup="dialog"'
    return f'<a href="{e(href)}" class="{cls}"{attrs}>{label}</a>'


t = localcsp(file(who, "docs/index.html").decode())
t = (
    t.replace('href="portfolio.css"', 'href="site/portfolio.css"')
    .replace('src="portfolio.js"', 'src="site/portfolio.js"')
    .replace('src="screenshots/', 'src="site/screenshots/')
    .replace('href="in-action.html', 'href="site/in-action.html')
)
t = st(
    t,
    "</head>",
    '<link rel="stylesheet" href="site/offline.css">\n<script src="site/offline.js" defer></script>\n</head>',
)
t = st(t, "<span>个人作品集</span>", "<span>离线作品集</span>")
t = st(
    t, "<title>Damocles1-study · 个人作品集</title>", "<title>离线作品集 · Damocles1-study</title>"
)
t = st(
    t,
    "<main>",
    """<main>
<div class="wrap tour"><button type="button" id="onlyLocal">10 项可离线操作</button>
<a href="site/in-action.html#vision">视觉实录</a>
<a href="site/in-action.html#review">四科复盘</a>
<a href="site/in-action.html#drive">止线试驾录像</a>
<span>点图翻看 111 张运行截图　↗ 需联网</span></div>""",
)
t = st(
    t,
    '<button data-kind="vision"',
    '<button data-kind="offline" aria-pressed="false">可离线操作</button><button data-kind="vision"',
)
t = localcsp(file(who, "docs/index.html").decode())
t = (
    t.replace('href="portfolio.css"', 'href="site/portfolio.css"')
    .replace('src="portfolio.js"', 'src="site/portfolio.js"')
    .replace('src="screenshots/', 'src="site/screenshots/')
    .replace('href="in-action.html', 'href="site/in-action.html')
)
t = st(
    t,
    "</head>",
    '<link rel="stylesheet" href="site/offline.css">\n<script src="site/offline.js" defer></script>\n</head>',
)
t = st(t, "<span>个人作品集</span>", "<span>离线作品集</span>")
t = st(
    t, "<title>Damocles1-study · 个人作品集</title>", "<title>离线作品集 · Damocles1-study</title>"
)
t = st(
    t,
    "<main>",
    """<main>
<div class="wrap tour"><button type="button" id="onlyLocal">10 项可离线操作</button>
<a href="site/in-action.html#vision">视觉实录</a>
<a href="site/in-action.html#review">四科复盘</a>
<a href="site/in-action.html#drive">止线试驾录像</a>
<span>点图翻看 111 张运行截图　↗ 需联网</span></div>""",
)
t = st(
    t,
    '<button data-kind="vision"',
    '<button data-kind="offline" aria-pressed="false">可离线操作</button><button data-kind="vision"',
)


def picture(n, el):
    d = photo_data[n]
    return anchor(d["images"][0]["src"], el.strip(), "frame", n)


def product_page(n, chunk, hero):
    info = projects[n]
    photos = photo_data[n]
    main = photos["images"][0]["src"]

    def image_link(m):
        return anchor(main, m["img"], "" if hero else "frame", n)

    chunk, k = re.subn(r"<a [^>]+>(?P<img><img [^>]+>)</a>", image_link, chunk)
    assert k == 1, n
    if not hero:
        chunk, k = re.subn(r"<h3>.*?</h3>", "<h3>" + e(info["name"]) + "</h3>", chunk)
        assert k == 1, n
        chunk = chunk.replace(
            'data-slug="' + n + '"',
            'data-slug="' + n + '" data-local="' + str(int(n in demos)) + '"',
        )
    links = []
    cls = "primary" if hero else "trial"
    if n in demos:
        label = "离线 · " + info["act"] if hero else "离线体验"
        if n == "kaoyan-408":
            label = "离线队列"
        links.append(anchor(link(n), e(label), cls, blank=True))
        if hero and n in additional:
            links.append(anchor(another(n), e(additional[n][0]), blank=True))
    if n == "drive-demo":
        links.append(anchor("site/in-action.html#drive", "看试驾实录" if hero else "试驾实录", cls))
    links.append(anchor(main, str(len(photos["images"])) + " 张实图", cls if not links else "", n))
    if n not in demos and info["live"].startswith(site):
        links.append(anchor(info["live"], "在线体验 ↗", blank=True))
    elif n == "moshi-ocr":
        links.append(anchor(info["file"], "Mac 下载 ↗", blank=True))
    elif n == "aftertide":
        links.append(anchor(info["file"], "Mac 预览 ↗", blank=True))
    if n == "stopline-junction":
        links[0] = links[0].replace("离线体验", "离线体验 · WebGL")
    if hero:
        if n == "moshi-ocr":
            links[0] = links[0].replace("4 张实图", "看 4 张复核实图")
    else:
        links.append(anchor(info["gh"], "源码 ↗", blank=True))
    chunk, k = re.subn(
        r'<div class="actions">.*?</div>',
        '<div class="actions">' + "\n".join(links) + "</div>",
        chunk,
        flags=re.S,
    )
    assert k == 1, n
    return chunk


def heroedit(match):
    return product_page(list(projects)[int(match[1])], match[0], True)


t, k = re.subn(
    r'<section class="slide" id="selected-(\d+)"[^>]*>.*?</section>', heroedit, t, flags=re.S
)
assert k == 6


def editor(match):
    return product_page(match[1], match[0], False)


t, k = re.subn(
    r'<article class="card" [^>]*data-slug="([^"]+)"[^>]*>.*?</article>', editor, t, flags=re.S
)
assert k == 24
for n, x in projects.items():
    assert t.count('data-open="' + n + '"') == (4 if n in list(projects)[:6] else 2), n
t = (
    t.replace("馆藏索引</a>", "馆藏索引 ↗</a>")
    .replace("GitHub 主页</a>", "GitHub 主页 ↗</a>")
    .replace("作品集源码</a>", "作品集源码 ↗</a>")
)
t = st(
    t,
    "</body>",
    """<dialog id="photos" aria-labelledby="detailName" aria-describedby="caption">
<header><div class="pick"><strong id="detailName"></strong><span id="nowAt" aria-live="polite"></span></div><button type="button" id="dismiss" autofocus>关闭</button></header>
<img id="currentPhoto" alt="作品运行截图">
<div id="caption" aria-live="polite"></div>
<div class="foot"><div class="pager"><button type="button" id="previous">上一张</button><button type="button" id="next">下一张</button></div>
<div id="dots" aria-label="选择截图"></div>
<a id="raw" target="_blank" rel="noopener noreferrer">查看原图</a></div>
</dialog></body>""",
)
add("打开作品集.html", t, sc(who, "docs/index.html"))
clip = localcsp(file(who, "docs/in-action.html").decode())
clip = clip.replace('href="./', 'href="../打开作品集.html').replace(
    'href="https://', 'target="_blank" rel="noreferrer noopener" href="https://'
)
clip = st(clip, "</nav>", '<a href="#drive">止线</a></nav>')
fulls = {
    site + "pcb-microvia/#angle": "pcb-microvia",
    site + "pcb-microvia/threshold/index.html#sample=2&limit=25": "limit",
    site + "microsight/#shift": "microsight",
    site + "qujing-vision/#104": "qujing-vision",
    projects["kaoyan-408"]["live"]: "kaoyan-408",
}
for url, n in fulls.items():
    local = link(n) if n != "limit" else another("pcb-microvia")
    clip = st(clip, 'href="' + e(url) + '"', 'href="../' + e(local) + '"')
clip = re.sub(r'(<a [^>]*href="\.\./apps/[^"]+">[^<]+) ↗</a>', r"\1 · 离线</a>", clip)
clip = st(
    clip,
    '<main class="wrap">',
    '<main class="wrap"><p class="type">时间按钮可直接跳转。名称后带 ↗ 的完整页面需要联网。</p>',
)
clip = st(
    clip,
    "</main>",
    """<section id="drive" aria-labelledby="h-drive">
<div class="head"><div><span class="type">03　止线　/　约 15 秒</span><h2 id="h-drive">驾驶席和车机各留多少空间</h2></div><p>网页仿真操作。拖动预览条切换视角，在双屏下拖动中间的把手，改变画面比例。</p></div>
<div class="piece"><figure><video controls muted playsinline preload="none" poster="screenshots/drive-demo.png" aria-label="止线驾驶视角操作实录" src="clips/motion.mp4" width="1180" height="800"></video>
<figcaption>止线驾驶台 · 无声<a href="clips/motion.mp4" download>下载实录</a></figcaption></figure>
<div><p>需要可操作的车流实验时，可在同一份离线包里试试月湾路口，比较信号配时和车辆通过情况。</p><div class="actions"><a class="trial" href="../apps/stopline-junction/index.html" target="_blank" rel="noopener">离线操作月湾路口</a><a href="https://damocles1-study.github.io/drive-demo/?demo=1" target="_blank" rel="noopener noreferrer">完整驾驶台 ↗</a></div></div></div></section>
</main>""",
)
clip = clip.replace("录制说明", "实录来源").replace(
    "用 Playwright 在新的 Chrome 会话里实际操作，按原速截取每段并拼接。",
    "前两段用 Playwright 在新的 Chrome 会话里实际操作，按原速截取每段并拼接。第三段来自止线公开仓库。",
)
clip = clip.replace("录制脚本</a>", "录制脚本 ↗</a>")
clip, k = re.subn(r"<track [^>]+>", "", clip)
assert k == 2
add("site/in-action.html", clip, sc(who, "docs/in-action.html"))
add(
    "site/clips/motion.mp4",
    file("drive-demo", "docs/images/motion.mp4"),
    sc("drive-demo", "docs/images/motion.mp4"),
)
captions = {}
for name in ["vision", "review"]:
    src = "docs/clips/" + name
    for suff in [".zh.vtt", ".mp4"]:
        add("site/clips/" + name + suff, file(who, src + suff), sc(who, src + suff))
    vtt = zfiles["site/clips/" + name + ".zh.vtt"].decode().strip().split("\n\n")
    assert vtt[0] == "WEBVTT"

    def sec(ts):
        h, m, s = ts.split(":")
        return 3600 * int(h) + 60 * int(m) + float(s)

    captions[name] = []
    for entry in vtt[1:]:
        a, subtitle = entry.split("\n", 1)
        captions[name].append([*map(sec, a.split(" --> ")), subtitle])
cinema = file(who, "docs/cinema.js").decode()
cinema += (
    """
const captions="""
    + json.dumps(captions, ensure_ascii=False)
    + """;
if(window.VTTCue)for(const [id,cues] of Object.entries(captions)){
 const vid=document.querySelector('#'+id+' video')
 const track=vid.addTextTrack('captions','中文解说','zh')
 for(const [start,end,words]of cues)track.addCue(new VTTCue(start,end,words))
 track.mode='showing'
}
"""
)
add("site/cinema.js", cinema, sc(who, "docs/cinema.js"))


read = (
    """Damocles1-study　/　作品集离线演示
2026.12.30

完整解压，双击“打开作品集.html”。浏览器推荐 Chrome。保留两个子目录和目录间的相对位置。
不需要账号、服务器、模型、摄像头或安装程序。无需更改系统安全设置。
打开的演示使用独立标签页。关闭这一页即可回作品集，标签中带 ↗ 的网站、源码和发行页需要联网。

开始试用
  1　选择微孔复判，转动测量方向，试半步补扫。回到作品集点“三帧补查”，比较 0.25 和 0.40。
  2　选微鉴，在平移和旋转间切换，看看复核提示。第二束光使用另外一组补拍实验。
  3　在取景第 04 帧叠加标注，调高保留分数。在“导出误差”中另查历史数表。
  4　点画面打开多图查看器。左右键或触控翻页，Esc 返回，点“原图”在新标签查看原尺寸。
  5　点击“操作实录”看三段无声录像。视觉和四科实录各 30 秒，有分段跳转和解说字幕。
     若浏览器无法直接播放，可用系统播放器打开 site/clips 中的 MP4 文件，字幕另存为同名中文 VTT。

本机可以操作
  微孔复判　微鉴　取景　栖山　StudyMate　帧队列实验　收齐　月湾路口　合页　408 循环队列
  其余项目可以浏览实际运行画面。完整的桌面端、题库、真实车辆照片、训练权重与存档均未打包。
  月湾路口需要浏览器支持 WebGL。收齐可以点选内置的合成名单，无须导入真实文件。
  408 只带模拟器，不附试题。栖山的练习和手记只在当前页面暂存，刷新后清空，不读写个人进度。
  栖山是模拟环境。微孔、微鉴和取景首页使用合成样本。取景的导出与定位页另列已有匿名实验记录。
  微鉴是离线实验回放。网页会根据输入重算部分结果，未在浏览器执行原始训练、读取摄像头或连接设备。
  实际发布版本、硬件条件和数据来源请查各仓库说明。

资料与来源
  页面、实图和视频来自下列仓库的公开版本。离线版调整了导航和字幕加载，另加图片浏览器。
  运行图共 111 张，均保留原图字节。完整截图文件的来源与校验值见 site/sources.txt。
  Three.js 保留所附 MIT 许可，见 apps/stopline-junction/vendor/THREE-LICENSE.txt。
  寄景使用的馆藏来源见 https://github.com/Damocles1-study/fieldpost/blob/main/docs/credits.md
  收录作品与第三方内容各自保留原有权利。此合集中没有为这些项目追加许可。

"""
    + "\n".join(
        "  " + projects[n]["name"] + "　" + gh + n + "/tree/" + meta[n]["remote"] for n in projects
    )
    + "\n  作品集　"
    + gh
    + who
    + "/tree/"
    + meta[who]["remote"]
    + "\n"
)
add("使用说明.txt", read)
add(
    "site/sources.txt",
    "实图与录像的文件名、SHA-256 和公开来源\n\n"
    + "\n".join(
        f"{k}\n{hashlib.sha256(b).hexdigest()}\n{origin[k]}\n"
        for k, b in sorted(zfiles.items())
        if k.startswith("site/") and k.endswith((".png", ".jpg", ".jpeg", ".webp", ".mp4", ".vtt"))
    ),
)
add(
    "SHA256SUMS.txt",
    "".join(hashlib.sha256(b).hexdigest() + "  " + k + "\n" for k, b in sorted(zfiles.items())),
)

if len(inspected) != 25 or len(zfiles) != 189:
    raise ValueError("请复核打包范围")


def assemble(files):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=7) as packed:
        for name, content in files.items():
            entry = zipfile.ZipInfo(ROOT + "/" + name, (2026, 12, 30, 0, 0, 0))
            entry.create_system = 3
            entry.compress_type = (
                zipfile.ZIP_STORED
                if name.endswith((".png", ".jpg", ".mp4"))
                else zipfile.ZIP_DEFLATED
            )
            entry.external_attr = 0o100644 << 16
            packed.writestr(entry, content)
    stream.seek(0)
    with zipfile.ZipFile(stream) as manifest:
        for name, buf in files.items():
            if manifest.read(ROOT + "/" + name) != buf:
                raise ValueError("压缩后校验失败 " + name)
    return stream.getvalue()


blob = assemble(zfiles)
with args.out.open("xb") as handle:
    handle.write(blob)
print("已生成", args.out.name, len(zfiles), "项")
print(hashlib.sha256(blob).hexdigest(), args.out.name)
