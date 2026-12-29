<?php
/**
 * 应用主类：读取配置、错误处理、启动会话、分发路由
 */
final class App
{
    /** @var array */
    private static $config = [];
    /** @var string|null */
    private static $cspNonce = null;

    /** 每请求唯一 CSP Nonce（用于内联配置脚本与受控内联脚本） */
    public static function cspNonce(): string
    {
        if (self::$cspNonce === null) {
            self::$cspNonce = base64_encode(random_bytes(16));
        }
        return self::$cspNonce;
    }

    public static function run(): void
    {
        if (!self::installed()) {
            redirect(self::basePath() . 'install.php');
        }
        self::$config = require SY_CONFIG;
        self::initErrors();
        if (!defined('SY_A')) {
            define('SY_A', self::basePath() . 'assets/');
        }

        $tz = (string) Settings::get('timezone', 'Asia/Shanghai');
        if (!in_array($tz, timezone_identifiers_list(), true)) {
            $tz = 'Asia/Shanghai';
        }
        date_default_timezone_set($tz);

        if ((int) Settings::get('db_version', '1') < Schema::VERSION) {
            Schema::migrate();
        }
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: SAMEORIGIN');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
        header('Content-Security-Policy: ' . self::buildCspHeader());
        if (Request::isHttps() && Settings::get('hsts_include_subdomains', '0') === '1') {
            header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
        } elseif (Request::isHttps()) {
            header('Strict-Transport-Security: max-age=31536000');
        }

        $router = new Router();
        require SY_ROOT . '/app/routes.php';
        $path = Request::path();
        $method = Request::method();
        $isIndexEntry = Url::entry() === 'index';
        $isProbeOrSeo = $isIndexEntry && in_array($path, ['/favicon.svg', '/robots.txt', '/sitemap.xml', '/feed.xml', '/sy-rewrite-test'], true);
        $isCron = $isIndexEntry && $path === '/cron/backup';
        $hasSessCookie = !empty($_COOKIE['SYSESS']) || !empty($_COOKIE[Auth::REMEMBER_COOKIE]);
        $isMediaRoute = $isIndexEntry && (bool) preg_match('#^/media/(photo|attachment)/\d+$#', $path);
        $isAnonMedia = !$hasSessCookie && $isMediaRoute;
        $isAdminPath = $path === '/admin' || strpos($path, '/admin/') === 0 || strpos($path, '/api/admin/') === 0;
        $isReadMethod = $method === 'GET' || $method === 'HEAD';
        $isApiPath = strpos($path, '/api/') === 0;
        $isTodoPath = $path === '/todo' || strpos($path, '/todo/') === 0;
        $isDriveAction = (bool) preg_match('#^/drive/\d+/(download|lyrics|preview)$#', $path);
        $isAnonDriveDownload = !$hasSessCookie && (bool) preg_match('#^/drive/\d+/download$#', $path);
        $needsCaptchaSess = Settings::get('comment_captcha', '0') === '1'
            && ($path === '/guestbook' || strpos($path, '/post/') === 0 || strpos($path, '/album/') === 0 || (bool) preg_match('#^/drive/\d+$#', $path));
        $isAnonPublicGet = $isIndexEntry
            && $isReadMethod
            && !$hasSessCookie
            && !$isAdminPath
            && !$isApiPath
            && !$isTodoPath
            && !$isProbeOrSeo
            && !$isCron
            && !$isMediaRoute
            && !$isDriveAction
            && !isset($_GET['login'])
            && !$needsCaptchaSess;

        if (!$isProbeOrSeo && !$isCron && !$isAnonMedia && !$isAnonDriveDownload && !$isAnonPublicGet) {
            Session::start();
            Auth::boot();
        }
        if (!$isProbeOrSeo && !$isMediaRoute) {
            $shouldHeal = !$isReadMethod;
            if (!$shouldHeal) {
                $healStamp = SY_DATA . '/tmp/selfheal.ts';
                $lastHeal = is_file($healStamp) ? (int) @filemtime($healStamp) : 0;
                if ($lastHeal === 0 || (time() - $lastHeal) >= 3600) {
                    $shouldHeal = true;
                }
            }
            if ($shouldHeal) {
                self::selfHeal();
                if (is_dir(SY_DATA . '/tmp')) {
                    @touch(SY_DATA . '/tmp/selfheal.ts');
                }
            }
        }
        // 后台页面和后台接口只能从 admin.php 进入；前台入口访问后台网址时跳转过去（旧书签也能用）
        if ($isAdminPath && Url::entry() !== 'admin') {
            if ($method === 'GET') {
                $_GET = [];
                foreach (Router::names() as $name => $pattern) {
                    if ($pattern === $path) {
                        redirect(url($name), 301);
                    }
                }
            }
            View::notFound();
            return;
        }
        if (!$isAnonPublicGet) {
            if ($isIndexEntry && $isReadMethod && !$isAdminPath && !$isApiPath && !$isProbeOrSeo && !$isCron && !$isMediaRoute && !$isDriveAction && !headers_sent()) {
                header('Cache-Control: private, no-cache');
            }
            $router->dispatch($method, $path);
            return;
        }

        ob_start();
        $router->dispatch($method, $path);
        $body = (string) ob_get_clean();

        $code = http_response_code();
        if (($code === false || $code === 200) && session_status() !== PHP_SESSION_ACTIVE && !headers_sent() && self::isHtmlResponse()) {
            $etag = '"' . sha1($body) . '"';
            header('Cache-Control: public, max-age=60, stale-while-revalidate=300');
            header('ETag: ' . $etag);
            $ifNoneMatch = trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''));
            if ($ifNoneMatch !== '' && self::etagMatches($ifNoneMatch, $etag)) {
                http_response_code(304);
                return;
            }
        }
        if ($method !== 'HEAD') {
            echo $body;
        }
    }

    private static function isHtmlResponse(): bool
    {
        foreach (headers_list() as $h) {
            if (stripos($h, 'Content-Type:') === 0) {
                return stripos($h, 'text/html') !== false;
            }
        }
        return true;
    }

    private static function etagMatches(string $header, string $etag): bool
    {
        if (trim($header) === '*') {
            return true;
        }
        $target = preg_replace('/^W\//', '', trim($etag));
        foreach (explode(',', $header) as $part) {
            $cand = preg_replace('/^W\//', '', trim($part));
            if ($cand !== '' && $target !== '' && hash_equals($target, $cand)) {
                return true;
            }
        }
        return false;
    }

    /** 主动清理首页片段缓存及 Sitemap/RSS 缓存（文章 / 相册 / 设置变更时调用） */
    public static function invalidateHomeCache(): void
    {
        $cacheDir = SY_DATA . '/cache';
        $file = $cacheDir . '/home.json';
        if (is_file($file) && !@unlink($file)) {
            self::log('清理首页缓存失败：' . $file);
        }
        foreach (array_merge(glob($cacheDir . '/sitemap-*.xml') ?: [], glob($cacheDir . '/feed-*.xml') ?: []) as $xmlFile) {
            if (is_file($xmlFile)) {
                @unlink($xmlFile);
            }
        }
    }

    /** 规范提取 URL 的 origin（scheme://host[:port]）用于 CSP 白名单 */
    public static function urlOrigin(string $rawUrl): ?string
    {
        $rawUrl = trim($rawUrl);
        if ($rawUrl === '' || !preg_match('#^https?://#i', $rawUrl) || filter_var($rawUrl, FILTER_VALIDATE_URL) === false) {
            return null;
        }
        $p = parse_url($rawUrl);
        if (!is_array($p) || empty($p['scheme']) || empty($p['host'])) {
            return null;
        }
        $scheme = strtolower((string) $p['scheme']);
        if ($scheme !== 'http' && $scheme !== 'https') {
            return null;
        }
        $host = (string) $p['host'];
        $port = isset($p['port']) ? ':' . (int) $p['port'] : '';
        return $scheme . '://' . $host . $port;
    }

    /** 按已启用功能动态生成零 nonce CSP（彻底消除 304 + nonce 冲突，并放行 R2/S3/Office/字体库） */
    private static function buildCspHeader(): string
    {
        static $cached = null;
        if ($cached !== null) {
            return $cached;
        }
        $fontOrigins = [];
        $styleOrigins = [];
        $connectOrigins = ['https://challenges.cloudflare.com'];
        $mediaOrigins = [];
        $frameOrigins = ['https://challenges.cloudflare.com', 'https://view.officeapps.live.com'];
        $imgOrigins = [];

        if (Settings::get('font_mode', 'local') === 'cdn') {
            $fo = self::urlOrigin((string) Settings::get('font_cdn', ''));
            if ($fo !== null) {
                $fontOrigins[] = $fo;
                $styleOrigins[] = $fo;
            }
        }
        try {
            if (class_exists('Storage')) {
                foreach (Storage::all() as $st) {
                    if (($st['status'] ?? '') !== 'online') {
                        continue;
                    }
                    $t = (string) ($st['type'] ?? '');
                    if ($t !== 's3' && $t !== 'openlist') {
                        continue;
                    }
                    $cfg = json_decode((string) ($st['config'] ?? ''), true) ?: [];
                    foreach (['public_url', 'endpoint', 'url'] as $k) {
                        $orig = self::urlOrigin((string) ($cfg[$k] ?? ''));
                        if ($orig === null) {
                            continue;
                        }
                        $connectOrigins[] = $orig;
                        $mediaOrigins[] = $orig;
                        $frameOrigins[] = $orig;
                        $imgOrigins[] = $orig;
                        // S3 虚拟主机样式（如 https://<bucket>.<endpoint>）需放行 bucket 子域
                        if ($t === 's3' && $k === 'endpoint' && !empty($cfg['bucket'])) {
                            $ep = parse_url($orig);
                            $b = preg_replace('/[^a-zA-Z0-9\-]/', '', (string) $cfg['bucket']);
                            if ($b !== '' && !empty($ep['host']) && !filter_var($ep['host'], FILTER_VALIDATE_IP)) {
                                $bOrig = $ep['scheme'] . '://' . $b . '.' . $ep['host'] . (isset($ep['port']) ? ':' . (int) $ep['port'] : '');
                                $connectOrigins[] = $bOrig;
                                $mediaOrigins[] = $bOrig;
                                $frameOrigins[] = $bOrig;
                                $imgOrigins[] = $bOrig;
                            }
                        }
                    }
                }
            }
        } catch (Throwable $e) {
            // 存储表未就绪时回退安全默认值
        }

        $uniq = static function (array $list): string {
            $u = array_values(array_unique(array_filter($list, 'strlen')));
            return $u ? ' ' . implode(' ', $u) : '';
        };
        return $cached = "default-src 'self'; "
            . "script-src 'self' https://challenges.cloudflare.com; "
            . "style-src 'self' 'unsafe-inline'" . $uniq($styleOrigins) . "; "
            . "font-src 'self' data:" . $uniq($fontOrigins) . "; "
            . "img-src 'self' data: blob: https:" . $uniq($imgOrigins) . "; "
            . "media-src 'self' blob: data: https:" . $uniq($mediaOrigins) . "; "
            . "connect-src 'self'" . $uniq($connectOrigins) . "; "
            . "frame-src 'self'" . $uniq($frameOrigins) . "; "
            . "object-src 'none'; "
            . "base-uri 'self'; "
            . "form-action 'self'; "
            . "frame-ancestors 'self';";
    }

    /** 为指定本机上传根目录写入 Apache 禁脚本与禁 XML/HTML/SVG 规则 */
    public static function protectLocalUploadDir(string $dir): void
    {
        $noExec = "<FilesMatch \"\\.(php\\d?|phtml|phtm|phar|pl|py|rb|cgi|sh|bat|cmd|ps1|html?|xhtml|xht|mhtml|mht|svgz?|xml|xsl|xslt|rdf|rss|atom|mathml|hta|swf)$\">\n  <IfModule mod_authz_core.c>\n    Require all denied\n  </IfModule>\n  <IfModule !mod_authz_core.c>\n    Deny from all\n  </IfModule>\n</FilesMatch>\n";
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $f = rtrim($dir, '/\\') . '/.htaccess';
        if (is_dir($dir) && trim((string) @file_get_contents($f)) !== trim($noExec)) {
            @file_put_contents($f, $noExec);
        }
    }

    /**
     * 生成 Apache 目录禁访与上传区禁脚本规则，供安装器与运行时自愈共用
     */
    public static function ensureProtectedDirs(): void
    {
        self::protectLocalUploadDir(SY_ROOT . '/uploads');

        $deny = "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n";
        $denyDirs = [
            SY_DATA,
            SY_DATA . '/sessions',
            SY_DATA . '/logs',
            SY_DATA . '/cache',
            SY_DATA . '/vault',
            SY_DATA . '/tmp',
            SY_ROOT . '/uploads/backup',
            SY_ROOT . '/uploads/_private',
        ];
        foreach ($denyDirs as $dir) {
            if (!is_dir($dir)) {
                @mkdir($dir, 0750, true);
            }
            if (!is_dir($dir)) {
                continue;
            }
            $ht = $dir . '/.htaccess';
            if (trim((string) @file_get_contents($ht)) !== trim($deny)) {
                @file_put_contents($ht, $deny);
            }
            $idx = $dir . '/index.html';
            if (!is_file($idx)) {
                @file_put_contents($idx, '');
            }
        }
    }

    /**
     * 自动修复与安全目录保护：
     * 1. 补全 data/ 敏感子目录、uploads/、uploads/backup/ 与 uploads/_private/ 的防直访和禁脚本规则
     * 2. 一次将历史本机备份、私有/加密/草稿文件迁移至受保护的 data/vault/ 隔离库
     */
    private static function selfHeal(): void
    {
        if (Settings::get('protected_dirs_ver', '') !== SY_VERSION || !is_dir(SY_DATA . '/vault')) {
            self::ensureProtectedDirs();
            Settings::set('protected_dirs_ver', SY_VERSION);
        }

        if (trim((string) Settings::get('installed_at', '')) === '') {
            Time::ensureInstalledAt();
        }
        if (Settings::get('vault_migrated', '0') !== '1') {
            self::migrateVaultFiles();
        }
    }

    /** 将本机旧备份与非公开内容从 webroot uploads/ 迁移到 data/vault/ 隔离区 */
    public static function migrateVaultFiles(): void
    {
        try {
            $oldBkDir = SY_ROOT . '/uploads/backup';
            $newBkDir = SY_DATA . '/vault/uploads/backup';
            if (is_dir($oldBkDir)) {
                if (!is_dir($newBkDir)) {
                    @mkdir($newBkDir, 0750, true);
                }
                foreach (scandir($oldBkDir) ?: [] as $item) {
                    if ($item === '.' || $item === '..' || $item === '.htaccess' || $item === 'index.html') {
                        continue;
                    }
                    $src = $oldBkDir . '/' . $item;
                    $dst = $newBkDir . '/' . $item;
                    if (is_file($src) && !is_file($dst)) {
                        if (@rename($src, $dst) || (@copy($src, $dst) && @unlink($src))) {
                            @chmod($dst, 0640);
                        }
                    }
                }
            }

            foreach (DB::all('SELECT p.storage_id, p.path, p.thumb_path, p.is_hidden, a.visibility FROM ' . DB::t('photos') . ' p JOIN ' . DB::t('albums') . ' a ON a.id = p.album_id') as $ph) {
                $priv = ($ph['visibility'] ?? 'public') !== 'public' || !empty($ph['is_hidden']);
                Storage::syncPrivacy((int) $ph['storage_id'], (string) $ph['path'], $priv);
                if (!empty($ph['thumb_path'])) {
                    Storage::syncPrivacy((int) $ph['storage_id'], (string) $ph['thumb_path'], $priv);
                }
            }

            foreach (DB::all('SELECT f.storage_id, f.path, f.visibility, f.is_hidden, COALESCE(c.visibility, \'public\') AS cat_vis FROM ' . DB::t('drive_files') . ' f LEFT JOIN ' . DB::t('categories') . ' c ON c.id = f.category_id') as $df) {
                $priv = ($df['cat_vis'] ?? 'public') === 'private' || ($df['visibility'] ?? 'public') !== 'public' || !empty($df['is_hidden']);
                Storage::syncPrivacy((int) $df['storage_id'], (string) $df['path'], $priv);
            }

            $nowUtc = now();
            foreach (DB::all('SELECT a.storage_id, a.path, p.status, p.visibility, p.published_at FROM ' . DB::t('attachments') . ' a JOIN ' . DB::t('posts') . " p ON p.id = a.owner_id WHERE a.owner_type = 'post'") as $att) {
                $pub = ($att['status'] ?? '') === 'publish' && ($att['visibility'] ?? '') === 'public' && (string) ($att['published_at'] ?? '') <= $nowUtc;
                Storage::syncPrivacy((int) $att['storage_id'], (string) $att['path'], !$pub);
            }

            Settings::set('vault_migrated', '1');
        } catch (Throwable $e) {
            App::log('隔离目录迁移失败：' . $e->getMessage());
        }
    }

    public static function installed(): bool
    {
        return is_file(SY_CONFIG);
    }

    /** 读取配置，支持点号：App::config('db.driver') */
    public static function config(?string $key = null, $default = null)
    {
        if ($key === null) {
            return self::$config;
        }
        $value = self::$config;
        foreach (explode('.', $key) as $part) {
            if (!is_array($value) || !array_key_exists($part, $value)) {
                return $default;
            }
            $value = $value[$part];
        }
        return $value;
    }

    /** 安装时临时注入配置 */
    public static function setConfig(array $config): void
    {
        self::$config = $config;
    }

    /** 网站所在目录，例如 / 或 /blog/ */
    /**
     * 博客所在目录（根目录返回 "/"，子目录返回 "/blog/"）
     * 部分 Nginx 配置下 SCRIPT_NAME 会变成 /index.php/albums，这里只取 .php 文件之前的部分
     */
    public static function basePath(): string
    {
        static $base = null;
        if ($base !== null) {
            return $base;
        }
        $script = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? '/index.php'));
        if (preg_match('#^(.*?/)[^/]+\.php#', $script, $m)) {
            $dir = $m[1];
        } else {
            $dir = rtrim(dirname($script), '/') . '/';
        }
        return $base = ($dir === '' ? '/' : $dir);
    }

    public static function log($message): void
    {
        $line = '[' . date('Y-m-d H:i:s') . '] ' . $message . "\n";
        if (getenv('SY_LOG_STDERR') === '1') {
            @file_put_contents('php://stderr', $line);
        }
        $dir = SY_DATA . '/logs';
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }
        $file = $dir . '/error-' . date('Ym') . '.log';
        // 单月日志文件上限 10 MB，防止异常循环打爆虚拟主机或容器磁盘
        if (is_file($file) && (int) @filesize($file) > 10 * 1024 * 1024) {
            @rename($file, $file . '.1');
        }
        @file_put_contents($file, $line, FILE_APPEND | LOCK_EX);
    }

    private static function initErrors(): void
    {
        $debug = !empty(self::$config['debug']);
        error_reporting(E_ALL);
        ini_set('display_errors', $debug ? '1' : '0');

        set_error_handler(function ($severity, $message, $file, $line) use ($debug) {
            if (!(error_reporting() & $severity)) {
                return false;
            }
            // 生产环境不因 PHP 8.x 弃用/提示（如 E_DEPRECATED / E_NOTICE）把整站打成 HTTP 500
            if (!$debug && in_array($severity, [E_DEPRECATED, E_USER_DEPRECATED, E_NOTICE, E_USER_NOTICE, E_STRICT], true)) {
                self::log("PHP({$severity}): {$message} in {$file}:{$line}");
                return true;
            }
            throw new ErrorException($message, 0, $severity, $file, $line);
        });

        set_exception_handler(function ($e) use ($debug) {
            self::log((string) $e);
            while (ob_get_level() > 0) {
                @ob_end_clean();
            }
            $accept = (string) ($_SERVER['HTTP_ACCEPT'] ?? '');
            $uriPath = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH);
            $routePath = '';
            try {
                if (class_exists('Request', false)) {
                    $routePath = Request::path();
                }
            } catch (Throwable $ignored) {
            }
            $wantsJson = stripos($accept, 'application/json') !== false
                || !empty($_GET['api'])
                || strpos($routePath, '/api/') === 0
                || preg_match('#(?:^|/)api(?:/|$)#', $uriPath);

            if ($wantsJson) {
                if (!headers_sent()) {
                    http_response_code(500);
                    header('Content-Type: application/json; charset=utf-8');
                }
                echo json_encode([
                    'ok'  => false,
                    'msg' => $debug ? ('服务器异常：' . $e->getMessage()) : '服务器内部错误，请稍后重试或查看日志',
                ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                return;
            }
            if (!headers_sent()) {
                http_response_code(500);
                header('Content-Type: text/html; charset=utf-8');
            }
            if ($debug) {
                echo '<pre style="white-space:pre-wrap;padding:1rem">' . e((string) $e) . '</pre>';
            } else {
                echo '<!DOCTYPE html><meta charset="utf-8"><title>出错了</title>'
                    . '<p style="font-family:serif;padding:4rem 1rem;text-align:center;color:#5d5d5d">'
                    . '网站暂时出了点问题，请稍后再试。<br><small>（错误已记录到 data/logs）</small></p>';
            }
        });
    }
}
