<?php
/**
 * 岁月博客 · 零依赖静态资源构建脚本（仅需 PHP CLI >= 7.4）
 * 用法：php tools/build-assets.php
 * 产出：
 *   assets/css/front.bundle.css
 *   assets/css/admin.bundle.css
 *   assets/css/todo.min.css
 *   assets/css/drive-file.min.css
 *   assets/css/post-edit.min.css
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("CLI only\n");
}

$root = dirname(__DIR__);
$cssDir = $root . '/assets/css';

function minify_css(string $css): string
{
    $out = '';
    $len = strlen($css);
    $i = 0;
    $inStr = '';
    $inComment = false;
    while ($i < $len) {
        $ch = $css[$i];
        $next = $i + 1 < $len ? $css[$i + 1] : '';
        if ($inComment) {
            if ($ch === '*' && $next === '/') {
                $inComment = false;
                $i += 2;
            } else {
                $i++;
            }
            continue;
        }
        if ($inStr !== '') {
            $out .= $ch;
            if ($ch === '\\' && $i + 1 < $len) {
                $out .= $next;
                $i += 2;
                continue;
            }
            if ($ch === $inStr) {
                $inStr = '';
            }
            $i++;
            continue;
        }
        if ($ch === '/' && $next === '*') {
            $inComment = true;
            $i += 2;
            continue;
        }
        if ($ch === '"' || $ch === "'") {
            $inStr = $ch;
            $out .= $ch;
            $i++;
            continue;
        }
        if ($ch === "\r" || $ch === "\n" || $ch === "\t" || $ch === ' ') {
            while ($i < $len && ($css[$i] === "\r" || $css[$i] === "\n" || $css[$i] === "\t" || $css[$i] === ' ')) {
                $i++;
            }
            $out .= ' ';
            continue;
        }
        $out .= $ch;
        $i++;
    }
    // 安全压缩常见分隔符空白（保留 calc() 内 + / - 两侧空格及引号内内容）
    $tokens = preg_split('/("(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\')/', $out, -1, PREG_SPLIT_DELIM_CAPTURE);
    $res = '';
    foreach ($tokens as $idx => $tok) {
        if ($idx % 2 === 1) {
            $res .= $tok;
            continue;
        }
        $tok = preg_replace('/\s*([{}:;,>~])\s*/', '$1', $tok);
        $tok = str_replace(';}', '}', $tok);
        $res .= $tok;
    }
    return trim($res);
}

function read_css(string $path, bool $isIconCss = false): string
{
    if (!is_file($path)) {
        fwrite(STDERR, "Missing CSS file: {$path}\n");
        exit(1);
    }
    $raw = (string) file_get_contents($path);
    // 移除 UTF-8 BOM
    if (substr($raw, 0, 3) === "\xEF\xBB\xBF") {
        $raw = substr($raw, 3);
    }
    if ($isIconCss) {
        $raw = str_replace('url("Phosphor.woff2")', 'url("../icons/Phosphor.woff2")', $raw);
        $raw = str_replace("url('Phosphor.woff2')", "url('../icons/Phosphor.woff2')", $raw);
    }
    return minify_css($raw);
}

function write_bundle(string $dest, array $files): void
{
    $parts = [];
    foreach ($files as $file) {
        $isIcon = basename($file) === 'phosphor.css';
        $parts[] = read_css($file, $isIcon);
    }
    $content = implode("\n", $parts) . "\n";
    file_put_contents($dest, $content);
    printf("Built %-32s %8s bytes\n", basename($dest), number_format(strlen($content)));
}

write_bundle($cssDir . '/front.bundle.css', [
    $cssDir . '/tokens.css',
    $root . '/assets/icons/phosphor.css',
    $cssDir . '/tailwind.css',
    $cssDir . '/shared.css',
    $cssDir . '/front.css',
    $cssDir . '/pages/album.css',
    $cssDir . '/pages/albums.css',
    $cssDir . '/pages/archive.css',
    $cssDir . '/pages/drive.css',
    $cssDir . '/pages/guestbook.css',
    $cssDir . '/pages/home.css',
    $cssDir . '/pages/nav.css',
    $cssDir . '/pages/posts.css',
    $cssDir . '/tailwind-utilities.css',
]);

write_bundle($cssDir . '/admin.bundle.css', [
    $cssDir . '/tokens.css',
    $root . '/assets/icons/phosphor.css',
    $cssDir . '/tailwind.css',
    $cssDir . '/shared.css',
    $cssDir . '/admin.css',
    $cssDir . '/pages/admin/albums.css',
    $cssDir . '/pages/admin/dashboard.css',
    $cssDir . '/pages/admin/drive.css',
    $cssDir . '/pages/admin/settings.css',
    $cssDir . '/tailwind-utilities.css',
]);

write_bundle($cssDir . '/todo.min.css', [$cssDir . '/pages/todo.css']);
write_bundle($cssDir . '/drive-file.min.css', [$cssDir . '/pages/drive-file.css']);
write_bundle($cssDir . '/post-edit.min.css', [$cssDir . '/pages/admin/post-edit.css']);
