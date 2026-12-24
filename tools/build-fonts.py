#!/usr/bin/env python3
"""岁月博客 · 12 文件全量字体补全与词频切片构建脚本（纯 Python，零 Node/npx）

生成 assets/fonts/ 下共 12 个 .woff2 文件并自动重建 assets/fonts/fonts.css：
  1. ma-shan-zheng-400.woff2            (1 片，原封保留)
  2. lxgw-wenkai-400-p1/p2/p3.woff2     (3 片，按字频拆分原 lxgw-wenkai-400.woff2)
  3. noto-serif-sc-400-p1/p2/p3.woff2   (3 片，思源宋体 Regular 400)
  4. noto-serif-sc-700-p1/p2/p3.woff2   (3 片，思源宋体 Bold 700)
  5. noto-serif-sc-900-p1/p2.woff2      (2 片，思源宋体 Black 900)

官方源文件与字频表下载缓存至 /tmp/sy-font-cache/，不污染项目仓库。
依赖：pip install fonttools brotli
"""
import os
import re
import shutil
import sys
import urllib.request
from pathlib import Path

try:
    from fontTools import subset
    from fontTools.ttLib import TTFont
except ImportError as exc:
    sys.exit(f"缺少 fontTools / brotli，请先运行：pip install fonttools brotli ({exc})")

ROOT = Path(__file__).resolve().parent.parent
FONTS_DIR = ROOT / "assets" / "fonts"
CACHE_DIR = Path("/tmp/sy-font-cache")

SOURCES = {
    "NotoSerifSC-Regular.otf": "https://github.com/notofonts/noto-cjk/raw/main/Serif/SubsetOTF/SC/NotoSerifSC-Regular.otf",
    "NotoSerifSC-Bold.otf": "https://github.com/notofonts/noto-cjk/raw/main/Serif/SubsetOTF/SC/NotoSerifSC-Bold.otf",
    "NotoSerifSC-Black.otf": "https://github.com/notofonts/noto-cjk/raw/main/Serif/SubsetOTF/SC/NotoSerifSC-Black.otf",
    "8105.dict.yaml": "https://raw.githubusercontent.com/iDvel/rime-ice/main/cn_dicts/8105.dict.yaml",
}

# 全站必须保证进入 p1（首屏高频切片）的导航词、频道名、年份大写、干支农历、标点与符号
EXPLICIT_UI_TEXT = (
    # 站点与导航模块默认名、副标题、页脚、印章
    "岁月博客首页日志生活相册个人网盘常用导航文章归档访客留言我的待办"
    "三十而立记录沉淀回忆朝花夕拾静好"
    # 年份大写 / 数字 / 卷号 / 页码 / 日期
    "零一二三四五六七八九十百千万亿壹贰叁肆伍陆柒捌玖拾廿卅初正冬腊"
    "年月日时辰周星期号卷页第前尘后记"
    # 十天干 / 十二地支 / 四季时令
    "甲乙丙丁戊己庚辛壬癸"
    "子丑寅卯辰巳午未申酉戌亥"
    "孟仲季春夏秋冬农历闰"
    # 常用 UI、文章详情、表单、后台标题、状态文案
    "返回编辑书后留笺输入口令此篇已封缄需凭启阅加密仅自己可见草稿预览"
    "未分类置顶共张阅约阅读分钟天气心情文章标签上一篇下一篇全部更多"
    "检索搜索筛选时间轴目录章节目次加载中确定取消关闭删除保存提交"
    "仪表盘后台管理退出登录系统设置备份恢复存储安全音乐视频文档图片"
    "字号减小增大默认大小敬上博主先生女士感言挥毫悄悄话审核通过待办事项"
    "四象限番茄钟已完成未完成进行中"
    # 标点与常用排版符号
    " 、。，．：；？！～·—–－…‘’“”＂＇（）［］｛｝【】《》「」『』〔〕〈〉"
    "©®™°±×÷•※℃￥¥§¶†‡←↑→↓↔⇄≤≥≠≈✓✗❝❞▪▫✎"
)


def ensure_download(filename: str, url: str) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    dest = CACHE_DIR / filename
    if dest.exists() and dest.stat().st_size > 1024:
        return dest
    print(f"[DL] {filename} <- {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "sy-blog-font-builder/1.0"})
    with urllib.request.urlopen(req, timeout=180) as resp, open(dest, "wb") as out:
        shutil.copyfileobj(resp, out)
    print(f"[DL] {filename} ({dest.stat().st_size / 1024 / 1024:.2f} MB)")
    return dest


def load_freq_ranking(dict_path: Path) -> list:
    """读取《通用规范汉字表》8105 字与 25 亿字语料字频，返回按字频降序的汉字列表"""
    scores = {}
    in_body = False
    with open(dict_path, "r", encoding="utf-8") as f:
        for raw in f:
            line = raw.strip()
            if not line:
                continue
            if line == "...":
                in_body = True
                continue
            if not in_body or line.startswith("#"):
                continue
            parts = line.split("\t")
            if len(parts) < 2:
                continue
            ch = parts[0]
            if len(ch) != 1:
                continue
            cp = ord(ch)
            if not (0x3400 <= cp <= 0x9FFF):
                continue
            try:
                w = int(parts[2]) if len(parts) >= 3 else 0
            except ValueError:
                w = 0
            if ch not in scores or w > scores[ch]:
                scores[ch] = w
    # 按权重降序、码位升序保证完全确定性
    return [ch for ch, _ in sorted(scores.items(), key=lambda kv: (-kv[1], ord(kv[0])))]


def collect_project_chars() -> set:
    """扫描项目视图/控制器/配置中的中文与标点字符（确保全站导航/文案无缺字）"""
    chars = set(EXPLICIT_UI_TEXT)
    chars.update(chr(cp) for cp in range(0x20, 0x7F))
    scan_dirs = [ROOT / "app" / "views", ROOT / "core", ROOT / "assets" / "js"]
    scan_files = [ROOT / "index.php", ROOT / "admin.php", ROOT / "install.php", ROOT / "config.sample.php"]
    exts = {".php", ".js"}

    def ingest_file(path: Path) -> None:
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            return
        for ch in text:
            cp = ord(ch)
            if 0x20 <= cp <= 0x7E or cp in (0x00A9, 0x00B7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026) or 0x3000 <= cp <= 0x303F or 0xFF00 <= cp <= 0xFFEF:
                chars.add(ch)

    for d in scan_dirs:
        if not d.exists():
            continue
        for p in d.rglob("*"):
            if p.is_file() and p.suffix in exts:
                ingest_file(p)
    for f in scan_files:
        if f.is_file():
            ingest_file(f)

    # 仅保留非注释的导航/频道/核心文案中高频出现的汉字，这里从 EXPLICIT_UI_TEXT + 特定文件提取
    key_php_files = [
        ROOT / "core" / "Settings.php",
        ROOT / "core" / "CnDate.php",
        ROOT / "core" / "Lunar.php",
        ROOT / "core" / "Time.php",
        ROOT / "app" / "views" / "partials" / "front-chrome.php",
        ROOT / "app" / "views" / "partials" / "admin-chrome.php",
        ROOT / "app" / "views" / "front" / "home.php",
        ROOT / "app" / "views" / "front" / "post.php",
        ROOT / "app" / "views" / "front" / "posts.php",
        ROOT / "app" / "views" / "front" / "albums.php",
        ROOT / "app" / "views" / "front" / "album.php",
        ROOT / "app" / "views" / "front" / "drive.php",
        ROOT / "app" / "views" / "front" / "drive-file.php",
        ROOT / "app" / "views" / "front" / "nav.php",
        ROOT / "app" / "views" / "front" / "archive.php",
        ROOT / "app" / "views" / "front" / "guestbook.php",
        ROOT / "app" / "views" / "front" / "todo.php",
    ]
    for kp in key_php_files:
        if not kp.is_file():
            continue
        text = kp.read_text(encoding="utf-8", errors="ignore")
        # 剔除 PHP 块注释与 HTML 注释，只取真正渲染的文字
        text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
        text = re.sub(r"//[^\n]*", "", text)
        text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
        for ch in text:
            if 0x4E00 <= ord(ch) <= 0x9FFF:
                chars.add(ch)
    return chars


def format_unicode_range(codepoints: set) -> str:
    cps = sorted(cp for cp in codepoints if cp >= 0x20)
    if not cps:
        return ""
    ranges = []
    start = prev = cps[0]
    for cp in cps[1:]:
        if cp == prev + 1:
            prev = cp
            continue
        ranges.append(f"U+{start:X}" if start == prev else f"U+{start:X}-{prev:X}")
        start = prev = cp
    ranges.append(f"U+{start:X}" if start == prev else f"U+{start:X}-{prev:X}")
    return ", ".join(ranges)


def subset_to_woff2(src_path: Path, dst_path: Path, codepoints: set) -> set:
    """将源字体按指定码位子集化输出为 WOFF2，并返回实际写入字体 cmap 的码位集合"""
    options = subset.Options()
    options.flavor = "woff2"
    options.hinting = False
    options.desubroutinize = False
    options.layout_features = ["kern", "liga", "clig", "calt", "ccmp", "locl", "mark", "mkmk"]
    options.name_IDs = [0, 1, 2, 4, 6]
    options.name_legacy = True
    options.name_languages = [0x0409]
    options.notdef_outline = True
    options.recommended_glyphs = False
    options.drop_tables += ["DSIG", "BASE", "VORG", "vhea", "vmtx"]

    font = subset.load_font(str(src_path), options)
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=sorted(codepoints))
    subsetter.subset(font)

    actual_cps = set(font.getBestCmap().keys())
    tmp_path = dst_path.with_suffix(".woff2.tmp")
    subset.save_font(font, str(tmp_path), options)
    font.close()
    tmp_path.replace(dst_path)

    size_kb = dst_path.stat().st_size / 1024
    print(f"[OK] {dst_path.name:30s} {len(actual_cps):5d} chars  {size_kb:7.1f} KB")
    return actual_cps


def main() -> int:
    FONTS_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    # 1. 确保保留马善政
    msz_path = FONTS_DIR / "ma-shan-zheng-400.woff2"
    if not msz_path.is_file():
        sys.exit(f"缺少保留文件：{msz_path}")

    # 2. 备份霞鹜文楷原文件到 /tmp 缓存，确保脚本可重复运行
    wk_src = FONTS_DIR / "lxgw-wenkai-400.woff2"
    wk_cache = CACHE_DIR / "lxgw-wenkai-400.woff2"
    if wk_src.is_file():
        if not wk_cache.is_file() or wk_cache.stat().st_size != wk_src.stat().st_size:
            shutil.copy2(wk_src, wk_cache)
    elif not wk_cache.is_file():
        sys.exit("既无 assets/fonts/lxgw-wenkai-400.woff2 也无 /tmp/sy-font-cache/lxgw-wenkai-400.woff2")

    # 3. 下载官方思源宋体（Regular / Bold / Black）与 8105 字频表
    downloaded = {name: ensure_download(name, url) for name, url in SOURCES.items()}
    freq_chars = load_freq_ranking(downloaded["8105.dict.yaml"])
    ui_chars = collect_project_chars()

    # 读取霞鹜文楷原始 cmap
    wk_font = TTFont(str(wk_cache))
    wk_all_cps = set(wk_font.getBestCmap().keys())
    wk_font.close()

    # 分离非 CJK（ASCII / 中文标点 / 排版符号）与 CJK 汉字
    def is_cjk(cp: int) -> bool:
        return 0x3400 <= cp <= 0x9FFF

    non_cjk_cps = {cp for cp in wk_all_cps if not is_cjk(cp)}
    non_cjk_cps.update(ord(c) for c in ui_chars if not is_cjk(ord(c)) and ord(c) >= 0x20)
    non_cjk_cps.update(range(0x20, 0x7F))

    ui_cjk_cps = {ord(c) for c in ui_chars if is_cjk(ord(c))}
    freq_cps = [ord(c) for c in freq_chars]

    # 霞鹜文楷 3 片划分（严格保留原字体全部 3910 个字符，无一丢失）
    wk_non_cjk = {cp for cp in wk_all_cps if not is_cjk(cp)}
    wk_cjk_ranked = [cp for cp in freq_cps if cp in wk_all_cps]
    wk_p1_cjk = set(wk_cjk_ranked[:800]) | (ui_cjk_cps & wk_all_cps)
    wk_p2_cjk = {cp for cp in wk_cjk_ranked[:2000]} - wk_p1_cjk
    wk_p3_all = wk_all_cps - wk_non_cjk - wk_p1_cjk - wk_p2_cjk
    wk_p1_all = wk_non_cjk | wk_p1_cjk
    wk_p2_all = wk_p2_cjk

    # 思源宋体字符集：通用规范汉字一级常用 3500 字 + 全站 UI/导航/年份大写/干支农历/ASCII/标点
    noto_target_cjk = set(freq_cps[:3500]) | ui_cjk_cps
    noto_p1_cjk = set(freq_cps[:800]) | ui_cjk_cps
    noto_p2_cjk = set(freq_cps[:2000]) - noto_p1_cjk
    noto_p3_cjk = noto_target_cjk - noto_p1_cjk - noto_p2_cjk

    noto_p1 = non_cjk_cps | noto_p1_cjk
    noto_p2 = noto_p2_cjk
    noto_p3 = noto_p3_cjk
    noto_900_p1 = noto_p1
    noto_900_p2 = noto_p2 | noto_p3

    print(
        f"[PLAN] LXGW WenKai: p1={len(wk_p1_all)}, p2={len(wk_p2_all)}, p3={len(wk_p3_all)} "
        f"(total={len(wk_p1_all | wk_p2_all | wk_p3_all)} / orig={len(wk_all_cps)})"
    )
    print(
        f"[PLAN] Noto Serif SC 400/700: p1={len(noto_p1)}, p2={len(noto_p2)}, p3={len(noto_p3)} "
        f"(total={len(noto_p1 | noto_p2 | noto_p3)}, UI CJK guaranteed in p1={len(ui_cjk_cps)})"
    )
    print(f"[PLAN] Noto Serif SC 900: p1={len(noto_900_p1)}, p2={len(noto_900_p2)}")

    css_blocks = [
        "/* 岁月博客 · 12 文件分层词频字体切片（SIL OFL 1.1 授权）",
        "   由 tools/build-fonts.py 自动生成，请勿手工修改 unicode-range */",
        "",
    ]

    def emit_face(family: str, weight: int, filename: str, cps: set, include_range: bool = True, font_display: str = "fallback") -> None:
        css_blocks.append("@font-face {")
        css_blocks.append(f"  font-family: '{family}';")
        css_blocks.append("  font-style: normal;")
        css_blocks.append(f"  font-weight: {weight};")
        css_blocks.append(f"  font-display: {font_display};")
        css_blocks.append(f"  src: url('{filename}') format('woff2');")
        if include_range:
            css_blocks.append(f"  unicode-range: {format_unicode_range(cps)};")
        css_blocks.append("}")
        css_blocks.append("")

    # 思源宋体 400 (3 片)
    for idx, cps in enumerate((noto_p1, noto_p2, noto_p3), start=1):
        fname = f"noto-serif-sc-400-p{idx}.woff2"
        actual = subset_to_woff2(downloaded["NotoSerifSC-Regular.otf"], FONTS_DIR / fname, cps)
        emit_face("Noto Serif SC Web", 400, fname, actual)

    # 思源宋体 700 (3 片)
    for idx, cps in enumerate((noto_p1, noto_p2, noto_p3), start=1):
        fname = f"noto-serif-sc-700-p{idx}.woff2"
        actual = subset_to_woff2(downloaded["NotoSerifSC-Bold.otf"], FONTS_DIR / fname, cps)
        emit_face("Noto Serif SC Web", 700, fname, actual)

    # 思源宋体 900 (2 片)
    for idx, cps in enumerate((noto_900_p1, noto_900_p2), start=1):
        fname = f"noto-serif-sc-900-p{idx}.woff2"
        actual = subset_to_woff2(downloaded["NotoSerifSC-Black.otf"], FONTS_DIR / fname, cps)
        emit_face("Noto Serif SC Web", 900, fname, actual)

    # 霞鹜文楷 400 (3 片)
    for idx, cps in enumerate((wk_p1_all, wk_p2_all, wk_p3_all), start=1):
        fname = f"lxgw-wenkai-400-p{idx}.woff2"
        actual = subset_to_woff2(wk_cache, FONTS_DIR / fname, cps)
        emit_face("LXGW WenKai Screen", 400, fname, actual)

    # 马善政 400 (保留原声明，使用 fallback 保证站名书法字正常渲染)
    emit_face("Ma Shan Zheng", 400, "ma-shan-zheng-400.woff2", set(), include_range=False, font_display="fallback")

    # 写入 fonts.css（无 UTF-8 BOM）
    css_path = FONTS_DIR / "fonts.css"
    css_path.write_text("\n".join(css_blocks).rstrip() + "\n", encoding="utf-8")
    print(f"[OK] fonts.css ({css_path.stat().st_size} bytes)")

    # 拆分完成后删除旧的单文件 lxgw-wenkai-400.woff2
    if wk_src.is_file():
        wk_src.unlink()
        print(f"[RM] 已删除旧单文件 {wk_src.name}")

    # 严格数量校验：assets/fonts/ 下必须恰好为 12 个 .woff2 文件
    woff2_files = sorted(FONTS_DIR.glob("*.woff2"))
    total_bytes = sum(p.stat().st_size for p in woff2_files)
    print(f"[SUMMARY] {len(woff2_files)} 个 .woff2 文件，总体积 {total_bytes / 1024 / 1024:.2f} MB ({total_bytes} bytes)")
    if len(woff2_files) != 12:
        sys.exit(f"预期 12 个 .woff2 文件，实际为 {len(woff2_files)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
