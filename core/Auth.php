<?php
/**
 * 登录认证（单用户）
 * - 密码使用 password_hash 存储
 * - 同一 IP 15 分钟内失败 5 次即锁定
 */
final class Auth
{
    const MAX_ATTEMPTS = 5;
    const GLOBAL_ALERT_ATTEMPTS = 20;
    const GLOBAL_MAX_ATTEMPTS = 100;
    const GLOBAL_LOCK_KEY = 'global#login';
    const LOCK_SECONDS = 900;

    const REMEMBER_COOKIE = 'SYREM';

    public static function check(): bool
    {
        return !empty($_SESSION['uid']);
    }

    /**
     * 每次请求调用：
     * 1. 会话超时：超过设置的天数没有操作，自动退出
     * 2. 记住登录：会话丢失（关闭浏览器）时，用记住令牌恢复登录
     */
    public static function boot(): void
    {
        $days = (int) Settings::get('session_days', '7');
        if (self::check()) {
            $last = (int) ($_SESSION['last_seen'] ?? time());
            if ($days > 0 && time() - $last > $days * 86400) {
                self::logout();
                return;
            }
            $sHash = session_id() !== '' ? hash('sha256', session_id()) : '';
            if ($sHash !== '' && self::hasSessionTable()) {
                $row = DB::one('SELECT id, last_seen_at FROM ' . DB::t('user_sessions') . ' WHERE session_hash = ? AND user_id = ?', [$sHash, self::id()]);
                if (!$row && !empty($_SESSION['sy_sess_tracked'])) {
                    // 已被管理员从另一终端下线
                    self::logout();
                    return;
                }
                if (!$row) {
                    self::recordSession(self::id(), $days);
                } elseif (time() - $last >= 300) {
                    DB::update('user_sessions', ['last_seen_at' => now()], 'id = ?', [(int) $row['id']]);
                }
            }
            if (time() - $last >= 300) {
                $_SESSION['last_seen'] = time();
            }
            return;
        }
        $cookie = (string) ($_COOKIE[self::REMEMBER_COOKIE] ?? '');
        if ($cookie === '' || Settings::get('remember_login', '1') !== '1' || !preg_match('/^(\d+):([a-f0-9]{64})$/', $cookie, $m)) {
            return;
        }
        $user = DB::one('SELECT id, remember_token FROM ' . DB::t('users') . ' WHERE id = ?', [(int) $m[1]]);
        if ($user && $user['remember_token'] && hash_equals((string) $user['remember_token'], hash('sha256', $m[2]))) {
            session_regenerate_id(true);
            $_SESSION['uid'] = (int) $user['id'];
            $_SESSION['last_seen'] = time();
            self::recordSession((int) $user['id'], $days);
            self::remember((int) $user['id']);   // 令牌轮换，被盗用的旧令牌立即失效
        } else {
            self::forget();
        }
    }

    /** 检测 user_sessions 表是否存在（单请求静态缓存） */
    private static function hasSessionTable(): bool
    {
        static $has = null;
        if ($has !== null) {
            return $has;
        }
        try {
            if (DB::driver() === 'sqlite') {
                return $has = (bool) DB::val("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", [DB::prefix() . 'user_sessions']);
            }
            return $has = (bool) DB::val('SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', [DB::prefix() . 'user_sessions']);
        } catch (Throwable $e) {
            return $has = false;
        }
    }

    /** 记录或刷新当前活跃会话 */
    public static function recordSession(int $uid, int $days = 7): void
    {
        $sid = session_id();
        if ($sid === '' || !self::hasSessionTable()) {
            return;
        }
        $sHash = hash('sha256', $sid);
        $nowUtc = now();
        $expDays = $days > 0 ? $days : 365;
        $expUtc = gmdate('Y-m-d H:i:s', time() + $expDays * 86400);
        $ua = substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255);
        $ip = substr(Request::ip(), 0, 64);
        try {
            $exists = DB::val('SELECT id FROM ' . DB::t('user_sessions') . ' WHERE session_hash = ?', [$sHash]);
            if ($exists) {
                DB::update('user_sessions', ['ip' => $ip, 'ua' => $ua, 'last_seen_at' => $nowUtc, 'expires_at' => $expUtc], 'id = ?', [(int) $exists]);
            } else {
                DB::insert('user_sessions', [
                    'user_id'      => $uid,
                    'session_hash' => $sHash,
                    'ip'           => $ip,
                    'ua'           => $ua,
                    'created_at'   => $nowUtc,
                    'last_seen_at' => $nowUtc,
                    'expires_at'   => $expUtc,
                ]);
            }
            $_SESSION['sy_sess_tracked'] = true;
            if (mt_rand(1, 20) === 1) {
                DB::delete('user_sessions', 'expires_at < ?', [$nowUtc]);
            }
        } catch (Throwable $e) {
            App::log('记录活跃会话失败：' . $e->getMessage());
        }
    }

    /** 列出当前用户的全部未过期活跃会话 */
    public static function activeSessions(): array
    {
        if (!self::check() || !self::hasSessionTable()) {
            return [];
        }
        $curHash = session_id() !== '' ? hash('sha256', session_id()) : '';
        $rows = DB::all(
            'SELECT id, session_hash, ip, ua, created_at, last_seen_at, expires_at FROM ' . DB::t('user_sessions')
            . ' WHERE user_id = ? AND (expires_at IS NULL OR expires_at >= ?) ORDER BY last_seen_at DESC, id DESC',
            [self::id(), now()]
        );
        foreach ($rows as &$r) {
            $r['is_current'] = ($curHash !== '' && hash_equals((string) $r['session_hash'], $curHash));
            unset($r['session_hash']);
        }
        unset($r);
        return $rows;
    }

    /** 撤销指定会话 */
    public static function revokeSession(int $id): bool
    {
        if (!self::check() || !self::hasSessionTable() || $id <= 0) {
            return false;
        }
        return DB::delete('user_sessions', 'id = ? AND user_id = ?', [$id, self::id()]) > 0;
    }

    /** 撤销除当前终端外的所有其他活跃会话 */
    public static function revokeOtherSessions(): int
    {
        if (!self::check() || !self::hasSessionTable()) {
            return 0;
        }
        $curHash = session_id() !== '' ? hash('sha256', session_id()) : '';
        if ($curHash === '') {
            return 0;
        }
        return DB::delete('user_sessions', 'user_id = ? AND session_hash <> ?', [self::id(), $curHash]);
    }

    /** 下发记住登录的 Cookie（数据库只存令牌的哈希） */
    private static function remember(int $uid): void
    {
        $days = (int) Settings::get('session_days', '7');
        $days = $days > 0 ? $days : 365;
        $token = bin2hex(random_bytes(32));
        DB::update('users', ['remember_token' => hash('sha256', $token)], 'id = ?', [$uid]);
        setcookie(self::REMEMBER_COOKIE, $uid . ':' . $token, [
            'expires'  => time() + $days * 86400,
            'path'     => App::basePath(),
            'secure'   => Request::isHttps(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    private static function forget(): void
    {
        if (isset($_COOKIE[self::REMEMBER_COOKIE])) {
            setcookie(self::REMEMBER_COOKIE, '', [
                'expires'  => time() - 3600,
                'path'     => App::basePath(),
                'secure'   => Request::isHttps(),
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }
    }

    /** 全局登录失败达到阈值时记录日志并尝试邮件告警（15 分钟内最多发一次） */
    private static function alertBruteForce(string $lastIp, int $count): void
    {
        App::log("安全告警：15 分钟内全局登录失败已达 {$count} 次（最近来源 IP：{$lastIp}），已触发全局冷却。");
        $lockFile = SY_DATA . '/tmp/login-alert.lock';
        if (is_file($lockFile) && (time() - (int) @filemtime($lockFile)) < self::LOCK_SECONDS) {
            return;
        }
        $to = trim((string) setting('mail_to', ''));
        if (setting('mail_enabled', '0') !== '1' || $to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
            return;
        }
        if (is_dir(SY_DATA . '/tmp')) {
            @file_put_contents($lockFile, (string) time());
        }
        try {
            $site = (string) setting('blog_title', '岁月博客');
            $subject = "[{$site}] 登录防爆破全局告警";
            $body = "15 分钟内检测到来自多个或单个 IP 的登录失败累计达 {$count} 次，系统已自动触发 15 分钟全局冷却。\n"
                . "最近来源 IP：{$lastIp}\n时间：" . Time::date(now(), true);
            Mailer::send($to, $subject, $body);
        } catch (Throwable $e) {
            App::log('登录防爆破告警邮件发送失败：' . $e->getMessage());
        }
    }

    public static function id(): int
    {
        return (int) ($_SESSION['uid'] ?? 0);
    }

    /** 未登录访问后台时，回到首页并自动弹出印泥登录框 */
    public static function requireAdmin(): void
    {
        if (!self::check()) {
            redirect(url('home', [], 'login=1'));
        }
    }

    /** @return array{ok:bool,msg:string,need_2fa?:bool,used_recovery?:bool} */
    public static function attempt(string $username, string $password, string $totpCode = ''): array
    {
        $ip = Request::ip();
        $since = gmdate('Y-m-d H:i:s', time() - self::LOCK_SECONDS);
        $table = DB::t('login_attempts');

        if (mt_rand(1, 50) === 1) {
            DB::q("DELETE FROM {$table} WHERE created_at < ?", [$since]);
        }

        $fails = (int) DB::val("SELECT COUNT(*) FROM {$table} WHERE ip = ? AND created_at > ?", [$ip, $since]);
        $globalFails = (int) DB::val("SELECT COUNT(*) FROM {$table} WHERE ip = ? AND created_at > ?", [self::GLOBAL_LOCK_KEY, $since]);
        if ($fails >= self::MAX_ATTEMPTS || $globalFails >= self::GLOBAL_MAX_ATTEMPTS) {
            return ['ok' => false, 'msg' => '尝试次数过多，请 15 分钟后再试'];
        }

        $user = $username === '' ? null : DB::one('SELECT * FROM ' . DB::t('users') . ' WHERE username = ?', [$username]);
        // 用户名不存在时也做一次哈希校验，避免通过响应时间猜出用户名
        $hash = $user ? (string) $user['password_hash'] : '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';
        $ok = password_verify($password, $hash);
        if ($password === '' || !$user || !$ok) {
            $now = now();
            DB::insert('login_attempts', ['ip' => $ip, 'created_at' => $now]);
            DB::insert('login_attempts', ['ip' => self::GLOBAL_LOCK_KEY, 'created_at' => $now]);
            $nextGlobal = $globalFails + 1;
            if ($nextGlobal >= self::GLOBAL_ALERT_ATTEMPTS) {
                self::alertBruteForce($ip, $nextGlobal);
            }
            $left = self::MAX_ATTEMPTS - $fails - 1;
            return ['ok' => false, 'msg' => ($left > 0 && $nextGlobal < self::GLOBAL_MAX_ATTEMPTS) ? "用户名或印泥不对，还可再试 {$left} 次" : '尝试次数过多，请 15 分钟后再试'];
        }

        // 若已开启 RFC 6238 TOTP 双因素认证，验证 6 位动态码或一次性恢复码
        $usedRecovery = false;
        $totpEnabled = !empty($user['totp_enabled']) && !empty($user['totp_secret']);
        $update = ['last_login_at' => now()];
        if ($totpEnabled) {
            $code = trim($totpCode);
            if ($code === '') {
                return ['ok' => false, 'need_2fa' => true, 'msg' => '请输入 6 位动态验证码或恢复码'];
            }
            $secretPlain = Secret::decrypt((string) $user['totp_secret']);
            $matchedStep = $secretPlain !== '' ? Totp::verifyStep($secretPlain, $code, 1) : null;
            $lastStep = isset($user['totp_last_step']) ? (int) $user['totp_last_step'] : 0;
            $totpOk = $matchedStep !== null && $matchedStep > $lastStep;
            if ($totpOk && array_key_exists('totp_last_step', $user)) {
                $update['totp_last_step'] = $matchedStep;
            }
            if (!$totpOk) {
                DB::tx(function () use ($user, $code, &$totpOk, &$usedRecovery, &$update) {
                    $fresh = DB::one('SELECT totp_recovery FROM ' . DB::t('users') . ' WHERE id = ?', [$user['id']]);
                    $recoveryHashes = json_decode((string) ($fresh['totp_recovery'] ?? '[]'), true);
                    $hitIdx = is_array($recoveryHashes) ? Totp::matchRecoveryCode($code, $recoveryHashes) : null;
                    if ($hitIdx !== null) {
                        $totpOk = true;
                        $usedRecovery = true;
                        array_splice($recoveryHashes, $hitIdx, 1);
                        $json = json_encode(array_values($recoveryHashes), JSON_UNESCAPED_SLASHES);
                        $update['totp_recovery'] = $json;
                        DB::update('users', ['totp_recovery' => $json], 'id = ?', [$user['id']]);
                    }
                });
            }
            if (!$totpOk) {
                $now = now();
                DB::insert('login_attempts', ['ip' => $ip, 'created_at' => $now]);
                DB::insert('login_attempts', ['ip' => self::GLOBAL_LOCK_KEY, 'created_at' => $now]);
                $left = self::MAX_ATTEMPTS - $fails - 1;
                return [
                    'ok'       => false,
                    'need_2fa' => true,
                    'msg'      => $left > 0 ? "动态验证码或恢复码不对，还可再试 {$left} 次" : '尝试次数过多，请 15 分钟后再试',
                ];
            }
        }

        DB::delete('login_attempts', 'ip = ?', [$ip]);
        if (password_needs_rehash((string) $user['password_hash'], PASSWORD_DEFAULT)) {
            $update['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        }
        DB::update('users', $update, 'id = ?', [$user['id']]);

        if (session_status() === PHP_SESSION_ACTIVE) {
            unset($_SESSION['_csrf']);
            session_regenerate_id(true);
        }
        $_SESSION['uid'] = (int) $user['id'];
        $_SESSION['last_seen'] = time();
        $days = (int) Settings::get('session_days', '7');
        self::recordSession((int) $user['id'], $days);
        if (Settings::get('remember_login', '1') === '1') {
            self::remember((int) $user['id']);
        }
        $msg = $usedRecovery ? '已通过恢复码登录（该恢复码已作废），请及时补充' : '印泥正确，欢迎主人归来';
        return ['ok' => true, 'msg' => $msg, 'used_recovery' => $usedRecovery];
    }

    public static function logout(): void
    {
        if (self::check()) {
            $sid = session_id();
            if ($sid !== '' && self::hasSessionTable()) {
                DB::delete('user_sessions', 'session_hash = ?', [hash('sha256', $sid)]);
            }
            DB::update('users', ['remember_token' => null], 'id = ?', [self::id()]);
        }
        self::forget();
        unset(
            $_SESSION['uid'],
            $_SESSION['last_seen'],
            $_SESSION['sy_sess_tracked'],
            $_SESSION['totp_pending'],
            $_SESSION['unlocked'],
            $_SESSION['unlocked_posts'],
            $_SESSION['my_comments'],
            $_SESSION['mp'],
            $_SESSION['captcha'],
            $_SESSION['_csrf']
        );
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_regenerate_id(true);
        }
    }

    /** 读取 Turnstile 人机验证配置（仅「已启用」且双密钥均非空时才激活；Secret Key 自动解密） */
    public static function turnstileConfig(): array
    {
        $enabled = Settings::get('turnstile_enabled', '0') === '1';
        $siteKey = trim((string) Settings::get('turnstile_site_key', ''));
        $rawSecret = trim((string) Settings::get('turnstile_secret_key', ''));
        $secretKey = $rawSecret !== '' ? trim(Secret::decrypt($rawSecret)) : '';
        return [
            'enabled'    => $enabled,
            'site_key'   => $siteKey,
            'secret_key' => $secretKey,
            'secret_set' => $secretKey !== '',
            'active'     => $enabled && $siteKey !== '' && $secretKey !== '',
        ];
    }

    /** 探测服务器能否连接 Cloudflare Turnstile 接口，防止无出站网络时误锁后台 */
    public static function probeTurnstile(): array
    {
        $res = self::postTurnstileInfo('https://challenges.cloudflare.com/turnstile/v0/siteverify', [
            'secret'   => 'probe',
            'response' => 'probe',
        ]);
        if ($res['body'] === null || $res['body'] === '') {
            $detail = $res['error'] !== ''
                ? $res['error']
                : ($res['code'] > 0 ? 'HTTP ' . $res['code'] : '缺少 curl / allow_url_fopen');
            return [false, '服务器无法连接 challenges.cloudflare.com（' . $detail . '），强行开启可能导致管理员无法登录。'];
        }
        return [true, '连通性正常'];
    }

    public static function turnstileActive(): bool
    {
        return self::turnstileConfig()['active'];
    }

    /**
     * 向 Cloudflare Turnstile siteverify 接口校验前端令牌
     * 未启用或未配齐密钥时直接放行，不阻断正常登录
     * @return array{ok:bool,msg:string}
     */
    public static function verifyTurnstile(string $token, ?string $remoteIp = null, ?callable $httpPost = null): array
    {
        $cfg = self::turnstileConfig();
        if (!$cfg['active']) {
            return ['ok' => true, 'msg' => ''];
        }
        $token = trim($token);
        if ($token === '') {
            return ['ok' => false, 'msg' => '请先完成人机验证'];
        }
        $payload = [
            'secret'   => $cfg['secret_key'],
            'response' => $token,
            'remoteip' => $remoteIp !== null ? $remoteIp : Request::ip(),
        ];
        $url = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
        $raw = $httpPost
            ? $httpPost($url, $payload)
            : self::postTurnstile($url, $payload);

        if (!is_string($raw) || $raw === '') {
            return ['ok' => false, 'msg' => '人机验证服务连接失败，请稍后重试'];
        }
        $json = json_decode($raw, true);
        if (!is_array($json)) {
            return ['ok' => false, 'msg' => '人机验证响应异常，请重试'];
        }
        if (!empty($json['success'])) {
            return ['ok' => true, 'msg' => ''];
        }
        $codes = is_array($json['error-codes'] ?? null) ? $json['error-codes'] : [];
        if (in_array('timeout-or-duplicate', $codes, true)) {
            return ['ok' => false, 'msg' => '人机验证已过期，请重新完成验证'];
        }
        return ['ok' => false, 'msg' => '人机验证未通过，请重试'];
    }

    private static function postTurnstile(string $url, array $payload): ?string
    {
        return self::postTurnstileInfo($url, $payload)['body'];
    }

    /** @return array{body:?string,code:int,error:string} */
    private static function postTurnstileInfo(string $url, array $payload): array
    {
        $body = http_build_query($payload, '', '&', PHP_QUERY_RFC3986);
        if (function_exists('curl_init')) {
            try {
                $r = Http::request('POST', $url, [
                    'Content-Type' => 'application/x-www-form-urlencoded',
                    'Accept'       => 'application/json',
                ], $body, 8, null, [CURLOPT_CONNECTTIMEOUT => 6]);
                $ok = $r['status'] >= 200 && $r['status'] < 500 && is_array(json_decode($r['body'], true));
                return ['body' => $ok ? $r['body'] : null, 'code' => $r['status'], 'error' => ''];
            } catch (Throwable $e) {
                return ['body' => null, 'code' => 0, 'error' => $e->getMessage()];
            }
        }
        if (!ini_get('allow_url_fopen')) {
            return ['body' => null, 'code' => 0, 'error' => '未启用 curl 与 allow_url_fopen'];
        }
        $ctx = stream_context_create([
            'http' => [
                'method'          => 'POST',
                'header'          => "Content-Type: application/x-www-form-urlencoded\r\nAccept: application/json\r\n",
                'content'         => $body,
                'timeout'         => 8,
                'follow_location' => 0,
                'ignore_errors'   => true,
            ],
            'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
        ]);
        $resp = @file_get_contents($url, false, $ctx);
        return ['body' => is_string($resp) ? $resp : null, 'code' => 0, 'error' => is_string($resp) ? '' : '请求失败'];
    }
}
