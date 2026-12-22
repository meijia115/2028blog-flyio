<?php
/**
 * 全局辅助函数（模板中常用）
 */

/** HTML 转义 */
function e($value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** 生成站内网址：url('post', ['id' => 1]) → /?p=1；url('admin/posts') → /admin.php?m=posts */
function url(string $name, array $params = [], string $query = ''): string
{
    return Url::to($name, $params, $query);
}

/** 为静态资源生成带版本号与 filemtime 的防缓存地址，避免与旧版 v1.2.19 缓存冲突 */
function asset_url(string $relPath): string
{
    static $cache = [];
    $clean = ltrim($relPath, '/');
    if (!isset($cache[$clean])) {
        $file = SY_ROOT . '/assets/' . $clean;
        $ver = is_file($file) ? (SY_VERSION . '.' . (int) filemtime($file)) : SY_VERSION;
        $cache[$clean] = $ver;
    }
    $base = defined('SY_A') ? SY_A : (App::basePath() . 'assets/');
    return $base . $clean . '?v=' . $cache[$clean];
}

/** 当前 UTC 时间（数据库统一存 UTC） */
function now(): string
{
    return gmdate('Y-m-d H:i:s');
}

function setting(string $key, $default = null)
{
    return Settings::get($key, $default);
}

/** 读取自定义前台模块名称（留空自动回退默认名） */
function module_name(string $key): string
{
    return Settings::moduleName($key);
}

/** 判断可选前台模块是否开启 */
function module_enabled(string $key): bool
{
    return Settings::moduleEnabled($key);
}

/** 读取自定义前台列表页英文副标题（留空自动回退默认副标题） */
function module_subtitle(string $key): string
{
    return Settings::moduleSubtitle($key);
}

function csrf_token(): string
{
    return Csrf::token();
}

function csrf_field(): string
{
    return Csrf::field();
}

function is_admin(): bool
{
    return Auth::check();
}

/** 输出 JSON 并结束 */
function json_out(array $data, int $status = 200): void
{
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function redirect(string $to, int $status = 302): void
{
    header('Location: ' . $to, true, $status);
    exit;
}

/** 字符串是否以某前缀开头（兼容 PHP 7.4） */
function starts_with(string $haystack, string $needle): bool
{
    return $needle === '' || strncmp($haystack, $needle, strlen($needle)) === 0;
}
