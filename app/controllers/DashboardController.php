<?php
final class DashboardController
{
    public static function index(): void
    {
        Auth::requireAdmin();
        Session::release();
        $P = DB::t('posts');
        $A = DB::t('albums');
        $F = DB::t('drive_files');
        $C = DB::t('comments');
        $monthStart = Time::toUtc(date('Y-m-01 00:00'));

        $pRow = DB::one(
            "SELECT COUNT(*) AS total,"
            . " COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) AS posts_month,"
            . " COALESCE(SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END), 0) AS drafts,"
            . " COALESCE(SUM(CASE WHEN is_pinned = 1 THEN 1 ELSE 0 END), 0) AS pinned,"
            . " COALESCE(SUM(views), 0) AS views"
            . " FROM {$P}",
            [$monthStart]
        ) ?: [];
        $aRow = DB::one(
            "SELECT COUNT(*) AS total,"
            . " COALESCE(SUM(photo_count), 0) AS photos,"
            . " COALESCE(SUM(CASE WHEN visibility = 'private' THEN 1 ELSE 0 END), 0) AS priv,"
            . " COALESCE(SUM(CASE WHEN visibility = 'password' THEN 1 ELSE 0 END), 0) AS enc"
            . " FROM {$A}"
        ) ?: [];
        $fRow = DB::one(
            "SELECT COUNT(*) AS total, COALESCE(SUM(size), 0) AS file_size, COALESCE(SUM(downloads), 0) AS downloads FROM {$F}"
        ) ?: [];
        $cRow = DB::one(
            "SELECT COALESCE(SUM(CASE WHEN is_read = 0 AND is_admin = 0 AND status <> 'spam' THEN 1 ELSE 0 END), 0) AS unread,"
            . " COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS review,"
            . " COALESCE(SUM(CASE WHEN target_type = 'guestbook' AND parent_id = 0 AND is_admin = 0 AND status <> 'spam' THEN 1 ELSE 0 END), 0) AS msgs,"
            . " COALESCE(SUM(CASE WHEN target_type <> 'guestbook' AND parent_id = 0 AND is_admin = 0 AND status <> 'spam' THEN 1 ELSE 0 END), 0) AS cmts"
            . " FROM {$C}"
        ) ?: [];
        $todoSt = Todo::stats();
        $stats = [
            'posts'         => (int) ($pRow['total'] ?? 0),
            'posts_month'   => (int) ($pRow['posts_month'] ?? 0),
            'drafts'        => (int) ($pRow['drafts'] ?? 0),
            'pinned'        => (int) ($pRow['pinned'] ?? 0),
            'views'         => (int) ($pRow['views'] ?? 0),
            'albums'        => (int) ($aRow['total'] ?? 0),
            'photos'        => (int) ($aRow['photos'] ?? 0),
            'album_priv'    => (int) ($aRow['priv'] ?? 0),
            'album_enc'     => (int) ($aRow['enc'] ?? 0),
            'files'         => (int) ($fRow['total'] ?? 0),
            'file_size'     => (int) ($fRow['file_size'] ?? 0),
            'downloads'     => (int) ($fRow['downloads'] ?? 0),
            'drive_cats'    => (int) DB::val('SELECT COUNT(*) FROM ' . DB::t('categories') . " WHERE type = 'drive'"),
            'unread'        => (int) ($cRow['unread'] ?? 0),
            'review'        => (int) ($cRow['review'] ?? 0),
            'msgs'          => (int) ($cRow['msgs'] ?? 0),
            'cmts'          => (int) ($cRow['cmts'] ?? 0),
            'todo'          => $todoSt['todo'],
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
            $rawDbFile = (string) (App::config('db.file') ?? App::config('db.database') ?? 'data/blog.db');
            $dbFile = SqliteDialect::resolvePath($rawDbFile);
            if ($dbFile !== ':memory:' && is_file($dbFile)) {
                $dbBytes = (int) @filesize($dbFile);
            }
            if ($dbFile !== ':memory:' && is_file($dbFile . '-wal')) {
                $walBytes = (int) @filesize($dbFile . '-wal');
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
            try {
                $st = @opcache_get_status(false);
                if (is_array($st) && !empty($st['opcache_enabled'])) {
                    $opcacheEnabled = true;
                    $opcacheHitRate = round((float) ($st['opcache_statistics']['opcache_hit_rate'] ?? 0), 1);
                    $opcacheScripts = (int) ($st['opcache_statistics']['num_cached_scripts'] ?? 0);
                }
            } catch (Throwable $e) {
                $opcacheEnabled = false;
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
                ['label' => '严格 CSP', 'ok' => true, 'hint' => '无内联生效'],
            ],
        ];
    }
}
