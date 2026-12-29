<?php
/**
 * 前台：首页、日志列表、日志详情、归档、搜索、加密文章解锁
 */
final class PostController
{
    private static function meta(string $name): array
    {
        return FrontController::meta()[$name];
    }

    public static function home(): void
    {
        $cacheFile = SY_DATA . '/cache/home.json';
        $today = date('Y-m-d');
        $ttl = 300;
        $data = null;

        if (is_file($cacheFile)) {
            try {
                $raw = file_get_contents($cacheFile);
                $cached = is_string($raw) ? json_decode($raw, true) : null;
                if (
                    is_array($cached)
                    && isset($cached['exp'], $cached['date'], $cached['posts'], $cached['albums'], $cached['runningDays'])
                    && (int) $cached['exp'] > time()
                    && (string) $cached['date'] === $today
                    && is_array($cached['posts'])
                    && is_array($cached['albums'])
                ) {
                    $data = $cached;
                }
            } catch (Throwable $e) {
                App::log('读取首页缓存失败：' . $e->getMessage());
            }
        }

        if ($data === null) {
            $data = [
                'exp'         => time() + $ttl,
                'date'        => $today,
                'posts'       => Post::recent(2),
                'albums'      => module_enabled('albums') ? Album::recent(2) : [],
                'runningDays' => Time::runningDays(),
            ];
            $cacheDir = dirname($cacheFile);
            try {
                if (!is_dir($cacheDir)) {
                    mkdir($cacheDir, 0750, true);
                }
                if (is_dir($cacheDir) && is_writable($cacheDir)) {
                    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                    if (is_string($json)) {
                        $tmp = $cacheFile . '.' . getmypid() . '.' . bin2hex(random_bytes(4));
                        if (file_put_contents($tmp, $json, LOCK_EX) !== false) {
                            rename($tmp, $cacheFile);
                        }
                    }
                }
            } catch (Throwable $e) {
                App::log('写入首页缓存失败：' . $e->getMessage());
            }
        }

        View::render('front/home', [
            'title'       => View::title(''),
            'page'        => 'home',
            'active'      => 'home',
            'meta'        => self::meta('home'),
            'posts'       => $data['posts'],
            'albums'      => $data['albums'],
            'runningDays' => (int) $data['runningDays'],
        ], 'front');
    }

    public static function index(array $params = []): void
    {
        $cats = Category::list('post');
        $catSlug = (string) ($params['slug'] ?? '');
        $current = null;
        if ($catSlug === 'uncategorized') {
            $current = ['id' => 0, 'name' => '未分类', 'slug' => 'uncategorized'];
        } else {
            foreach ($cats as $c) {
                if ($c['slug'] === $catSlug) {
                    $current = $c;
                }
            }
        }
        if ($catSlug !== '' && $current === null) {
            View::notFound();
            return;
        }
        list($vw, $vp) = Post::visibleWhere('p');
        $hasUncat = (int) DB::val('SELECT COUNT(*) FROM ' . DB::t('posts') . " p WHERE {$vw} AND p.category_id = 0", $vp) > 0;

        $q = trim((string) ($_GET['q'] ?? ''));
        $q = mb_substr($q, 0, 50);
        $tag = trim((string) ($_GET['tag'] ?? ''));
        $tag = mb_substr($tag, 0, 50);
        $page = max(1, (int) ($_GET['page'] ?? 1));
        // 旧版网址打开时跳到新网址
        $keep = http_build_query(array_filter(['q' => $q, 'tag' => $tag, 'page' => $page > 1 ? $page : null]));
        Url::canonical($current ? url('posts.cat', ['slug' => $current['slug']], $keep) : url('posts', [], $keep));
        $result = Post::paginateFront($page, $current !== null ? (int) $current['id'] : null, $q, 5, $tag);

        $pageHeading = $q !== ''
            ? '检索「' . $q . '」'
            : ($tag !== '' ? '标签「' . $tag . '」' : ($current ? $current['name'] : module_name('posts')));

        View::render('front/posts', [
            'title'    => View::title($pageHeading),
            'page'     => 'posts',
            'active'   => 'posts',
            'meta'     => self::meta('posts'),
            'cats'     => $cats,
            'hasUncat' => $hasUncat,
            'current'  => $current,
            'q'        => $q,
            'tag'      => $tag,
            'result'   => $result,
            'groups'   => $result['groups'],
            'counts'   => $result['counts'],
            'volumes'  => $result['volumes'],
        ], 'front');
    }

    public static function show(array $params): void
    {
        $post = Url::findPost($params);
        if (!$post || !Post::canView($post)) {
            View::notFound();
            return;
        }
        // 用旧格式网址访问时，301 跳转到当前规则的网址（对搜索引擎友好）
        Url::canonical(url('post', ['id' => $post['id']] + $post));
        $unlocked = Post::unlocked($post);
        if ($unlocked) {
            Post::addView((int) $post['id']);
        }
        $cat = $post['category_id'] ? Category::find((int) $post['category_id']) : null;
        list($prev, $next) = Post::neighbors($post);
        $isPublicPost = ($post['status'] ?? '') === 'publish'
            && ($post['visibility'] ?? '') === 'public'
            && (string) ($post['published_at'] ?? '') <= now()
            && (!$cat || ($cat['visibility'] ?? 'public') === 'public');
        $prepared = $unlocked ? Post::prepareArticle((string) $post['content_html'], $isPublicPost) : ['html' => '', 'toc' => [], 'words' => 0, 'minutes' => 0, 'dropcap' => true];

        View::render('front/post', [
            'title'    => View::title($post['title']),
            'page'     => 'post',
            'active'   => 'posts',
            'meta'     => self::meta('post'),
            'post'     => $post,
            'cat'      => $cat,
            'unlocked' => $unlocked,
            'html'     => $prepared['html'],
            'toc'      => $prepared['toc'],
            'words'    => $prepared['words'],
            'minutes'  => $prepared['minutes'],
            'dropcap'  => $prepared['dropcap'],
            'prev'     => $prev,
            'next'     => $next,
        ], 'front');
    }

    public static function archive(): void
    {
        $includeAlbums = is_admin() || module_enabled('albums');
        $today = date('Y-m-d');

        // 异步按年懒加载接口（兼容默认参数网址与伪静态网址）
        if (($_GET['format'] ?? '') === 'json' && isset($_GET['year'])) {
            $reqYear = (int) $_GET['year'];
            if ($reqYear < 1900 || $reqYear > 2200) {
                Api::fail('无效年份', 400);
            }
            list($days, $stat) = self::loadArchiveYear($reqYear, $includeAlbums);
            ob_start();
            if ($days) {
                View::partial('archive-year', [
                    'year'  => $reqYear,
                    'days'  => $days,
                    'stat'  => $stat,
                    'today' => $today,
                ]);
            }
            $html = (string) ob_get_clean();
            if (!is_admin() && !headers_sent()) {
                header('Cache-Control: public, max-age=300');
            }
            json_out([
                'ok'    => true,
                'year'  => $reqYear,
                'html'  => $html,
                'count' => (int) ($stat['posts'] + $stat['albums']),
                'stat'  => $stat,
            ]);
        }

        // 仅拉取轻量时间列统计年份索引与总量（30 年 9000 条也仅占 < 100 KB）
        $yearStats = [];
        $totalPosts = 0;
        $totalAlbums = 0;

        list($pw, $pp) = Post::visibleWhere('p');
        foreach (DB::all('SELECT p.published_at FROM ' . DB::t('posts') . ' p WHERE ' . $pw, $pp) as $r) {
            $dt = Time::local($r['published_at']);
            if (!$dt) {
                continue;
            }
            $y = (int) $dt->format('Y');
            if (!isset($yearStats[$y])) {
                $yearStats[$y] = ['posts' => 0, 'albums' => 0];
            }
            $yearStats[$y]['posts']++;
            $totalPosts++;
        }

        if ($includeAlbums) {
            $aw = 'a.visible_photo_count > 0' . (is_admin() ? '' : " AND a.visibility <> 'private'");
            foreach (DB::all('SELECT a.album_date, a.created_at FROM ' . DB::t('albums') . ' a WHERE ' . $aw) as $a) {
                $di = Album::dateInfo($a);
                $y = (int) $di['year'];
                if ($y <= 0 || (int) $di['month'] <= 0) {
                    continue;
                }
                if (!isset($yearStats[$y])) {
                    $yearStats[$y] = ['posts' => 0, 'albums' => 0];
                }
                $yearStats[$y]['albums']++;
                $totalAlbums++;
            }
        }

        krsort($yearStats, SORT_NUMERIC);
        $yearKeys = array_keys($yearStats);
        $firstYear = $yearKeys ? (int) $yearKeys[0] : 0;
        $firstDays = [];
        $firstStat = ['posts' => 0, 'albums' => 0];
        if ($firstYear > 0) {
            list($firstDays, $firstStat) = self::loadArchiveYear($firstYear, $includeAlbums);
        }

        View::render('front/archive', [
            'title'       => View::title(module_name('archive')),
            'page'        => 'archive',
            'active'      => 'archive',
            'meta'        => self::meta('archive'),
            'yearKeys'    => $yearKeys,
            'yearStats'   => $yearStats,
            'firstYear'   => $firstYear,
            'firstDays'   => $firstDays,
            'firstStat'   => $firstStat,
            'totalPosts'  => $totalPosts,
            'totalAlbums' => $totalAlbums,
            'today'       => $today,
        ], 'front');
    }

    /** 按单一公历年份加载归档条目（UTC ±1 天宽窗口命中索引，再按站点时区精确过滤） */
    private static function loadArchiveYear(int $targetYear, bool $includeAlbums): array
    {
        $tzUtc = new DateTimeZone('UTC');
        $utcFrom = (new DateTimeImmutable(sprintf('%04d-01-01 00:00:00', $targetYear), $tzUtc))->modify('-1 day')->format('Y-m-d H:i:s');
        $utcTo = (new DateTimeImmutable(sprintf('%04d-12-31 23:59:59', $targetYear), $tzUtc))->modify('+1 day')->format('Y-m-d H:i:s');
        list($pw, $pp) = Post::visibleWhere('p');
        $pp[] = $utcFrom;
        $pp[] = $utcTo;
        $posts = DB::all(
            'SELECT p.id, p.title, p.visibility, p.published_at, p.category_id, c.name AS category_name'
            . ' FROM ' . DB::t('posts') . ' p'
            . ' LEFT JOIN ' . DB::t('categories') . ' c ON c.id = p.category_id'
            . " WHERE {$pw} AND p.published_at >= ? AND p.published_at <= ?"
            . ' ORDER BY p.published_at DESC, p.id DESC',
            $pp
        );

        $days = [];
        $stat = ['posts' => 0, 'albums' => 0];
        foreach ($posts as $r) {
            $dt = Time::local($r['published_at']);
            if (!$dt || (int) $dt->format('Y') !== $targetYear) {
                continue;
            }
            $mon = (int) $dt->format('n');
            $day = (int) $dt->format('j');
            $key = sprintf('%02d-%02d', $mon, $day);
            $r['_type'] = 'post';
            $r['_hour'] = (int) $dt->format('G');
            $r['_time'] = $dt->format('H:i');
            $r['_has_time'] = true;
            $r['_ts'] = $dt->getTimestamp();
            $days[$key]['type'] = 'dated';
            $days[$key]['month'] = $mon;
            $days[$key]['day'] = $day;
            $days[$key]['items'][] = $r;
            $stat['posts']++;
        }

        if ($includeAlbums) {
            $aw = 'a.visible_photo_count > 0' . (is_admin() ? '' : " AND a.visibility <> 'private'");
            $yStr = sprintf('%04d', $targetYear);
            $albums = DB::all(
                'SELECT a.id, a.slug, a.title, a.album_date, a.visible_photo_count AS photo_count, a.visibility, a.sort, a.created_at'
                . ' FROM ' . DB::t('albums') . ' a'
                . " WHERE {$aw} AND (a.album_date LIKE ? OR a.album_date LIKE ? OR ((a.album_date IS NULL OR a.album_date = '') AND a.created_at >= ? AND a.created_at <= ?))"
                . ' ORDER BY a.album_date DESC, a.sort ASC, a.id DESC',
                [$yStr . '%', sprintf('%04d', $targetYear - 1) . '-12-31%', $utcFrom, $utcTo]
            );
            foreach ($albums as $a) {
                $di = Album::dateInfo($a);
                if ((int) $di['year'] !== $targetYear || (int) $di['month'] <= 0) {
                    continue;
                }
                $hasDay = !empty($di['has_day']);
                $mon = (int) $di['month'];
                $day = $hasDay ? (int) $di['day'] : 0;
                $key = sprintf('%02d-%02d', $mon, $day);
                $a['_type'] = 'album';
                $a['_hour'] = (int) $di['hour'];
                $a['_time'] = (string) $di['time'];
                $a['_has_time'] = !empty($di['has_time']);
                $a['_ts'] = (int) $di['ts'];
                $days[$key]['type'] = $hasDay ? 'dated' : 'month_only';
                $days[$key]['month'] = $mon;
                $days[$key]['day'] = $day;
                $days[$key]['items'][] = $a;
                $stat['albums']++;
            }
        }

        krsort($days, SORT_STRING);
        foreach ($days as &$grp) {
            if (count($grp['items']) > 1) {
                usort($grp['items'], static function (array $x, array $y): int {
                    $cmp = ($y['_ts'] ?? 0) <=> ($x['_ts'] ?? 0);
                    return $cmp !== 0 ? $cmp : ((int) ($y['id'] ?? 0) <=> (int) ($x['id'] ?? 0));
                });
            }
            if (($grp['type'] ?? 'dated') === 'dated') {
                $mon = (int) $grp['month'];
                $day = (int) $grp['day'];
                $solarStr = sprintf('%04d-%02d-%02d', $targetYear, $mon, $day);
                $solarDt = DateTime::createFromFormat('!Y-n-j', $targetYear . '-' . $mon . '-' . $day) ?: null;
                $lunarParts = Lunar::monthDayParts($solarDt);
                $grp['solar_date'] = $solarStr;
                $grp['lunar_day'] = $lunarParts ? $lunarParts['day'] : CnDate::day($day);
                $grp['lunar_month'] = $lunarParts ? $lunarParts['month'] : CnDate::month($mon);
            }
        }
        unset($grp);
        return [$days, $stat];
    }

    /** 加密文章解锁：校验通过后在会话中记住 */
    public static function unlock(array $params): void
    {
        Api::csrf();
        $post = Post::find((int) $params['id']);
        if (!$post || !Post::canView($post) || $post['visibility'] !== 'password') {
            Api::fail('文章不存在', 404);
        }
        // 复用登录失败计数，防止暴力猜测文章密码
        $ipKey = Access::attemptKey('post');
        $since = gmdate('Y-m-d H:i:s', time() - Auth::LOCK_SECONDS);
        $pw = (string) ($_POST['password'] ?? '');
        $res = DB::tx(function () use ($ipKey, $since, $post, $pw) {
            $fails = (int) DB::val('SELECT COUNT(*) FROM ' . DB::t('login_attempts') . ' WHERE ip = ? AND created_at > ?', [$ipKey, $since]);
            if ($fails >= 10) {
                return 'limit';
            }
            if (!Post::unlock($post, $pw)) {
                DB::insert('login_attempts', ['ip' => $ipKey, 'created_at' => now()]);
                return 'bad';
            }
            DB::delete('login_attempts', 'ip = ?', [$ipKey]);
            return 'ok';
        });
        if ($res === 'limit') {
            Api::fail('尝试次数过多，请 15 分钟后再试', 429);
        }
        if ($res !== 'ok') {
            Api::fail('口令错误，请重新输入', 401);
        }
        Api::ok(['url' => url('post', ['id' => $post['id']])], '启封成功');
    }
}
