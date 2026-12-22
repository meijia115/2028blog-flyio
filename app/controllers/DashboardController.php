<?php
final class DashboardController
{
    public static function index(): void
    {
        Auth::requireAdmin();
        $v = function (string $sql, array $p = []) { return (int) DB::val($sql, $p); };
        $P = DB::t('posts');
        $C = DB::t('comments');
        $monthStart = Time::toUtc(date('Y-m-01 00:00'));
        $stats = [
            'posts'       => $v("SELECT COUNT(*) FROM {$P}"),
            'posts_month' => $v("SELECT COUNT(*) FROM {$P} WHERE created_at >= ?", [$monthStart]),
            'drafts'      => $v("SELECT COUNT(*) FROM {$P} WHERE status = 'draft'"),
            'pinned'      => $v("SELECT COUNT(*) FROM {$P} WHERE is_pinned = 1"),
            'views'       => $v("SELECT COALESCE(SUM(views),0) FROM {$P}"),
            'albums'      => $v('SELECT COUNT(*) FROM ' . DB::t('albums')),
            'photos'      => $v('SELECT COUNT(*) FROM ' . DB::t('photos')),
            'album_priv'  => $v('SELECT COUNT(*) FROM ' . DB::t('albums') . " WHERE visibility = 'private'"),
            'album_enc'   => $v('SELECT COUNT(*) FROM ' . DB::t('albums') . " WHERE visibility = 'password'"),
            'files'       => $v('SELECT COUNT(*) FROM ' . DB::t('drive_files')),
            'file_size'   => $v('SELECT COALESCE(SUM(size),0) FROM ' . DB::t('drive_files')),
            'downloads'   => $v('SELECT COALESCE(SUM(downloads),0) FROM ' . DB::t('drive_files')),
            'drive_cats'  => $v('SELECT COUNT(*) FROM ' . DB::t('categories') . " WHERE type = 'drive'"),
            'unread'      => $v("SELECT COUNT(*) FROM {$C} WHERE is_read = 0 AND is_admin = 0 AND status <> 'spam'"),
            'review'      => $v("SELECT COUNT(*) FROM {$C} WHERE status = 'pending'"),
            'msgs'        => $v("SELECT COUNT(*) FROM {$C} WHERE target_type = 'guestbook' AND parent_id = 0 AND is_admin = 0 AND status <> 'spam'"),
            'cmts'        => $v("SELECT COUNT(*) FROM {$C} WHERE target_type <> 'guestbook' AND parent_id = 0 AND is_admin = 0 AND status <> 'spam'"),
            'todo'          => ($todoSt = Todo::stats())['todo'],
            'todo_done'     => $todoSt['todo_done'],
            'todo_pending'  => $todoSt['todo_pending'],
            'todo_overdue'  => $todoSt['todo_overdue'],
            'todo_due_soon' => $todoSt['todo_due_soon'],
            'todo_stale'    => $todoSt['todo_stale'],
        ];
        $storages = [];
        $total = 0;
        foreach (Storage::all() as $st) {
            $u = Storage::usage((int) $st['id']);
            $total += $u;
            $storages[] = $st + ['usage' => $u];
        }
        $health = self::buildHealth();
        View::render('admin/dashboard', [
            'title' => View::title('管理仪表盘', true), 'page' => 'admin/dashboard', 'active' => 'admin/dashboard',
            'meta' => FrontController::meta()['admin/dashboard'], 'st' => $stats, 'storages' => $storages, 'usage' => $total,
            'recent' => DB::all("SELECT p.id, p.title, p.status, p.published_at, c.name AS category_name FROM {$P} p LEFT JOIN " . DB::t('categories') . ' c ON c.id = p.category_id ORDER BY p.updated_at DESC LIMIT 4'),
            'comments' => DB::all("SELECT * FROM {$C} WHERE is_admin = 0 AND status <> 'spam' ORDER BY created_at DESC LIMIT 4"),
            'env' => ['php' => PHP_VERSION, 'db' => DB::driver(), 'version' => SY_VERSION, 'gd' => extension_loaded('gd') || extension_loaded('imagick'), 'exif' => function_exists('exif_read_data'), 'curl' => function_exists('curl_init'), 'upload' => Storage::human(Upload::maxBytes())],
            'lastBackup' => ['at' => (string) setting('backup_last_at', ''), 'msg' => (string) setting('backup_last_msg', '')],
            'health' => $health,
        ], 'admin');
    }

    /** 系统健康巡检（DB 体积、WAL、OPcache、最近备份、安全基线） */
    private static function buildHealth(): array
    {
        $driver = DB::driver();
        $dbBytes = 0;
        $walBytes = 0;
        $journalMode = 'n/a';
        if ($driver === 'sqlite') {
            $dbFile = (string) (App::config('db.file') ?? App::config('db.database') ?? (SY_DATA . '/blog.db'));
            if (is_file($dbFile)) {
                $dbBytes = (int) filesize($dbFile);
            }
            if (is_file($dbFile . '-wal')) {
                $walBytes = (int) filesize($dbFile . '-wal');
            }
            try {
                $journalMode = strtoupper((string) DB::val('PRAGMA journal_mode'));
            } catch (Throwable $e) {
                $journalMode = 'unknown';
            }
        } else {
            try {
                $dbBytes = (int) DB::val('SELECT COALESCE(SUM(data_length + index_length), 0) FROM information_schema.TABLES WHERE table_schema = DATABASE()');
                $journalMode = (string) DB::val('SELECT VERSION()');
            } catch (Throwable $e) {
                $journalMode = 'mysql';
            }
        }

        $opcacheEnabled = false;
        $opcacheHitRate = null;
        $opcacheScripts = 0;
        if (function_exists('opcache_get_status')) {
            $st = opcache_get_status(false);
            if (is_array($st) && !empty($st['opcache_enabled'])) {
                $opcacheEnabled = true;
                $opcacheHitRate = round((float) ($st['opcache_statistics']['opcache_hit_rate'] ?? 0), 1);
                $opcacheScripts = (int) ($st['opcache_statistics']['num_cached_scripts'] ?? 0);
            }
        }

        $lastAt = (string) setting('backup_last_at', '');
        $lastMsg = (string) setting('backup_last_msg', '');
        $backupAgeHours = null;
        if ($lastAt !== '') {
            $ts = strtotime($lastAt . ' UTC');
            if ($ts !== false) {
                $backupAgeHours = max(0, (int) floor((time() - $ts) / 3600));
            }
        }

        $user = DB::one('SELECT totp_enabled FROM ' . DB::t('users') . ' WHERE id = ?', [Auth::id()]);
        $totpOn = !empty($user['totp_enabled']);

        return [
            'driver'         => $driver,
            'db_bytes'       => $dbBytes,
            'wal_bytes'      => $walBytes,
            'journal_mode'   => $journalMode,
            'opcache_on'     => $opcacheEnabled,
            'opcache_hit'    => $opcacheHitRate,
            'opcache_num'    => $opcacheScripts,
            'backup_at'      => $lastAt,
            'backup_msg'     => $lastMsg,
            'backup_age_h'   => $backupAgeHours,
            'baseline'       => [
                ['label' => 'HTTPS', 'ok' => Request::isHttps(), 'hint' => Request::isHttps() ? '已启用' : '建议开启'],
                ['label' => 'TOTP 2FA', 'ok' => $totpOn, 'hint' => $totpOn ? '已绑定' : '未启用'],
                ['label' => 'Turnstile', 'ok' => Auth::turnstileActive(), 'hint' => Auth::turnstileActive() ? '已生效' : '未启用'],
                ['label' => 'Debug 关闭', 'ok' => empty(App::config('debug', false)), 'hint' => empty(App::config('debug', false)) ? '生产安全' : '调试中'],
                ['label' => '隔离库 vault', 'ok' => is_dir(SY_DATA . '/vault'), 'hint' => is_dir(SY_DATA . '/vault') ? '正常' : '缺失'],
                ['label' => '严格 CSP', 'ok' => true, 'hint' => 'Nonce 生效'],
            ],
        ];
    }
}
