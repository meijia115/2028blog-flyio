#!/usr/bin/env python3
"""岁月博客静态 CSS 合并打包脚本（零外部依赖，仅用 Python 3 标准库）"""
import gzip
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS_DIR = os.path.join(ROOT, "assets", "css")
ICONS_DIR = os.path.join(ROOT, "assets", "icons")
PHOSPHOR_CSS = os.path.join(ICONS_DIR, "phosphor.css")

SPLIT_FRONT_PAGES = {"todo.css", "drive-file.css"}
SPLIT_ADMIN_PAGES = {"post-edit.css"}

_URL_RE = re.compile(r"url\(\s*(['\"]?)([^'\")]+)\1\s*\)")


def rewrite_relative_urls(css: str, src_dir: str, dst_dir: str) -> str:
    """将 css 中形如 url("foo.ext") 的相对路径引用，按 src_dir 相对 dst_dir 的位置补上前缀，
    确保把该源文件合并进 dst_dir 下的产物（如 assets/css/front.bundle.css）后，
    相对路径依然能找到原始文件（跳过 data:/绝对路径/网络地址，不做任何改动）"""
    rel_prefix = os.path.relpath(src_dir, dst_dir).replace(os.sep, "/")
    if rel_prefix == ".":
        return css

    def _sub(m: "re.Match") -> str:
        quote, target = m.group(1), m.group(2)
        if target.startswith(("data:", "http://", "https://", "//", "/")):
            return m.group(0)
        new_target = rel_prefix + "/" + target
        q = quote or ""
        return f"url({q}{new_target}{q})"

    return _URL_RE.sub(_sub, css)


def strip_css_comments_preserve_strings(css: str) -> str:
    """仅移除引号外的 /* ... */ 注释，避免误伤 data URL 或 content 字符串"""
    out = []
    i = 0
    n = len(css)
    while i < n:
        ch = css[i]
        if ch in ("'", '"'):
            quote = ch
            start = i
            i += 1
            while i < n:
                if css[i] == "\\" and i + 1 < n:
                    i += 2
                    continue
                if css[i] == quote:
                    i += 1
                    break
                i += 1
            out.append(css[start:i])
            continue
        if css[i : i + 2] == "/*":
            end = css.find("*/", i + 2)
            if end == -1:
                break
            i = end + 2
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def minify_css_safe(css: str) -> str:
    """安全压缩 CSS：保留字符串、url() 与 calc()/var() 语义空白，移除冗余空白与末尾分号"""
    no_comments = strip_css_comments_preserve_strings(css)
    tokens = []
    i = 0
    n = len(no_comments)
    while i < n:
        ch = no_comments[i]
        if ch in ("'", '"'):
            quote = ch
            start = i
            i += 1
            while i < n:
                if no_comments[i] == "\\" and i + 1 < n:
                    i += 2
                    continue
                if no_comments[i] == quote:
                    i += 1
                    break
                i += 1
            tokens.append(("STR", no_comments[start:i]))
            continue
        if no_comments[i : i + 4].lower() == "url(" and (i == 0 or not no_comments[i - 1].isalnum()):
            start = i
            i += 4
            while i < n and no_comments[i].isspace():
                i += 1
            if i < n and no_comments[i] in ("'", '"'):
                quote = no_comments[i]
                i += 1
                while i < n:
                    if no_comments[i] == "\\" and i + 1 < n:
                        i += 2
                        continue
                    if no_comments[i] == quote:
                        i += 1
                        break
                    i += 1
                while i < n and no_comments[i] != ")":
                    i += 1
                if i < n:
                    i += 1
            else:
                while i < n and no_comments[i] != ")":
                    i += 1
                if i < n:
                    i += 1
            tokens.append(("STR", no_comments[start:i]))
            continue
        start = i
        while i < n:
            c = no_comments[i]
            if c in ("'", '"'):
                break
            if no_comments[i : i + 4].lower() == "url(" and (i == 0 or not no_comments[i - 1].isalnum()):
                break
            i += 1
        tokens.append(("CODE", no_comments[start:i]))

    out = []
    for kind, val in tokens:
        if kind == "STR":
            out.append(val)
            continue
        s = re.sub(r"\s+", " ", val)
        # 去掉 { } ; , > ~ 周围多余空格（保留 calc(+/-) 所需空格）
        s = re.sub(r"\s*([{};,~>])\s*", r"\1", s)
        # 仅在声明或规则中去除冒号后的空白（保留 ":hover" / "::before" 与选择器空格）
        s = re.sub(r":\s+", ":", s)
        s = re.sub(r"\s+:", " :", s)
        s = s.replace(";}", "}")
        # 合并自定义属性声明里无害的重复分号
        s = re.sub(r";{2,}", ";", s)
        out.append(s)

    result = "".join(out).strip()
    # 再次处理跨 STR token 边界可能产生的 ";} " 或 ";}"
    result = re.sub(r";\s*}", "}", result)
    return result + "\n"


def verify_css_braces(css: str, label: str) -> None:
    i = 0
    n = len(css)
    depth = 0
    while i < n:
        ch = css[i]
        if ch in ("'", '"'):
            quote = ch
            i += 1
            while i < n:
                if css[i] == "\\" and i + 1 < n:
                    i += 2
                    continue
                if css[i] == quote:
                    i += 1
                    break
                i += 1
            continue
        if css[i : i + 2] == "/*":
            end = css.find("*/", i + 2)
            i = n if end == -1 else end + 2
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                raise ValueError(f"{label}: 多余闭合花括号（位置 {i}）")
        i += 1
    if depth != 0:
        raise ValueError(f"{label}: 花括号未闭合（剩余层级 {depth}）")


def list_sorted_css(directory: str) -> list:
    if not os.path.isdir(directory):
        return []
    files = [
        os.path.join(directory, name)
        for name in sorted(os.listdir(directory))
        if name.endswith(".css") and os.path.isfile(os.path.join(directory, name))
    ]
    return files


def verify_calc_expressions(css: str, label: str) -> None:
    """校验 calc() 内二元 +/- 运算符周围仍保留空白，防止压缩破坏 CSS 规范"""
    for m in re.finditer(r"calc\(([^()]+)\)", css):
        expr = m.group(1)
        # 跳过如 var(--card-rot, 0) 或纯乘除；仅检查形如 "100%-24px" 或 "100%+6px" 的紧贴加减
        if re.search(r"[\d%a-zA-Z)][+-]\d", expr) and not re.search(r"var\(--[a-zA-Z0-9-]+[+-]\d", expr):
            # 排除 CSS 自定义属性名中的连字符（--foo-bar）
            cleaned = re.sub(r"--[a-zA-Z0-9-]+", "VAR", expr)
            cleaned = re.sub(r"\d+px|\d+rem|\d+em|\d+vw|\d+vh|\d+dvh|\d+deg|\d+%", "VAL", cleaned)
            if re.search(r"(VAL|\))[+-](VAL|\()", cleaned):
                raise ValueError(f"{label}: calc() 加减运算符空格被破坏: calc({expr})")


def build_bundle(out_name: str, inputs: list) -> None:
    parts = []
    raw_total = 0
    for path in inputs:
        with open(path, "rb") as f:
            raw = f.read()
        if raw.startswith(b"\xef\xbb\xbf"):
            raise ValueError(f"源文件包含 UTF-8 BOM: {path}")
        raw_total += len(raw)
        txt = raw.decode("utf-8")
        if os.path.dirname(path) != CSS_DIR:
            txt = rewrite_relative_urls(txt, os.path.dirname(path), CSS_DIR)
        verify_css_braces(txt, os.path.relpath(path, ROOT))
        parts.append(minify_css_safe(txt).rstrip("\n"))

    bundled = "\n".join(parts) + "\n"
    verify_css_braces(bundled, out_name)
    verify_calc_expressions(bundled, out_name)

    out_path = os.path.join(CSS_DIR, out_name)
    out_bytes = bundled.encode("utf-8")
    if out_bytes.startswith(b"\xef\xbb\xbf"):
        raise ValueError(f"输出文件不能含 UTF-8 BOM: {out_name}")
    with open(out_path, "wb") as f:
        f.write(out_bytes)

    gz_size = len(gzip.compress(out_bytes, 9))
    print(
        f"[OK] {out_name}: {len(inputs)} 个源文件, "
        f"{raw_total} -> {len(out_bytes)} bytes (gzip: {gz_size} bytes)"
    )


def main() -> int:
    front_pages_all = list_sorted_css(os.path.join(CSS_DIR, "pages"))
    admin_pages_all = list_sorted_css(os.path.join(CSS_DIR, "pages", "admin"))

    front_pages = [p for p in front_pages_all if os.path.basename(p) not in SPLIT_FRONT_PAGES]
    admin_pages = [p for p in admin_pages_all if os.path.basename(p) not in SPLIT_ADMIN_PAGES]

    front_inputs = [
        os.path.join(CSS_DIR, "tokens.css"),
        PHOSPHOR_CSS,
        os.path.join(CSS_DIR, "tailwind.css"),
        os.path.join(CSS_DIR, "shared.css"),
        os.path.join(CSS_DIR, "front.css"),
        *front_pages,
        os.path.join(CSS_DIR, "tailwind-utilities.css"),
    ]
    admin_inputs = [
        os.path.join(CSS_DIR, "tokens.css"),
        PHOSPHOR_CSS,
        os.path.join(CSS_DIR, "tailwind.css"),
        os.path.join(CSS_DIR, "shared.css"),
        os.path.join(CSS_DIR, "admin.css"),
        *admin_pages,
        os.path.join(CSS_DIR, "tailwind-utilities.css"),
    ]

    build_bundle("front.bundle.css", front_inputs)
    build_bundle("admin.bundle.css", admin_inputs)
    build_bundle("todo.min.css", [os.path.join(CSS_DIR, "pages", "todo.css")])
    build_bundle("drive-file.min.css", [os.path.join(CSS_DIR, "pages", "drive-file.css")])
    build_bundle("post-edit.min.css", [os.path.join(CSS_DIR, "pages", "admin", "post-edit.css")])
    return 0


if __name__ == "__main__":
    sys.exit(main())
