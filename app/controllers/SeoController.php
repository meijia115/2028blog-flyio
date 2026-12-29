<?php
/**
 * 搜索引擎爬虫支持与站点动态印章图标：/robots.txt、/sitemap.xml、/favicon.svg
 */
final class SeoController
{
    /** 方案 A 朱砂阳文印 SVG 图标 */
    public static function favicon(): void
    {
        if (!headers_sent()) {
            header('Content-Type: image/svg+xml; charset=utf-8');
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: public, max-age=' . (!empty($_GET['v']) ? '2592000' : '3600'));
        }
        echo Seo::sealSvg();
    }

    /** 动态 robots.txt */
    public static function robots(): void
    {
        if (!headers_sent()) {
            header('Content-Type: text/plain; charset=utf-8');
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: public, max-age=3600');
        }
        $prefix = rtrim(App::basePath(), '/');
        $lines = [
            'User-agent: *',
            'Allow: ' . ($prefix === '' ? '/' : $prefix . '/'),
            'Disallow: ' . $prefix . '/admin.php',
            'Disallow: ' . $prefix . '/admin/',
            'Disallow: ' . $prefix . '/install.php',
            'Disallow: ' . $prefix . '/data/',
            'Disallow: ' . $prefix . '/core/',
            'Disallow: ' . $prefix . '/app/',
            'Disallow: ' . $prefix . '/tools/',
            'Disallow: ' . $prefix . '/api/',
            'Disallow: ' . $prefix . '/*?api=',
            'Disallow: ' . $prefix . '/*&api=',
            'Disallow: ' . $prefix . '/cron/',
            'Disallow: ' . $prefix . '/*?s=cron',
            'Disallow: ' . $prefix . '/*?do=unlock',
            'Disallow: ' . $prefix . '/*&do=unlock',
            'Disallow: ' . $prefix . '/post/*/unlock',
            'Disallow: ' . $prefix . '/album/*/unlock',
        ];
        if (setting('todo_public', '0') !== '1') {
            $lines[] = 'Disallow: ' . $prefix . '/todo';
            $lines[] = 'Disallow: ' . $prefix . '/?s=todo';
        }
        $lines[] = '';
        $lines[] = 'Sitemap: ' . Seo::absUrl($prefix . '/sitemap.xml');
        echo implode("\n", $lines) . "\n";
    }

    /** 动态 sitemap.xml（仅包含公开、已发布且未超前的页面与文章/相册） */
    public static function sitemap(): void
    {
        if (!headers_sent()) {
            header('Content-Type: application/xml; charset=utf-8');
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: public, max-age=1800');
        }
        $cacheFile = SY_DATA . '/cache/sitemap-' . substr(md5(Seo::origin() . App::basePath()), 0, 8) . '.xml';
        if (is_file($cacheFile) && (time() - (int) @filemtime($cacheFile)) < 600) {
            echo (string) @file_get_contents($cacheFile);
            return;
        }

        $nowUtc = now();
        $albumsOn = module_enabled('albums');
        $driveOn = module_enabled('drive');
        $posts = DB::all(
            'SELECT p.id, p.slug, p.published_at, p.updated_at FROM ' . DB::t('posts') . ' p'
            . ' LEFT JOIN ' . DB::t('categories') . ' c ON c.id = p.category_id'
            . " WHERE p.status = 'publish' AND p.visibility = 'public' AND p.published_at IS NOT NULL AND p.published_at <= ?"
            . " AND COALESCE(c.visibility, 'public') = 'public'"
            . ' ORDER BY p.published_at DESC, p.id DESC',
            [$nowUtc]
        );
        $albums = $albumsOn ? DB::all(
            'SELECT a.id, a.slug, a.updated_at, a.created_at FROM ' . DB::t('albums') . ' a'
            . ' LEFT JOIN ' . DB::t('categories') . ' c ON c.id = a.category_id'
            . " WHERE a.visibility = 'public' AND COALESCE(c.visibility, 'public') = 'public'"
            . ' ORDER BY a.album_date DESC, a.sort ASC, a.id DESC'
        ) : [];

        $latestMod = '';
        if ($posts) {
            $latestMod = Seo::isoDate($posts[0]['updated_at'] ?: $posts[0]['published_at']);
        }
        if ($albums) {
            $aMod = Seo::isoDate($albums[0]['updated_at'] ?: $albums[0]['created_at']);
            if ($aMod > $latestMod) {
                $latestMod = $aMod;
            }
        }

        $items = [];
        $seen = [];
        $push = static function (string $relUrl, string $lastmod = '', string $changefreq = '', string $priority = '') use (&$items, &$seen): void {
            $loc = Seo::absUrl($relUrl);
            if (isset($seen[$loc])) {
                return;
            }
            $seen[$loc] = true;
            $items[] = [
                'loc'        => $loc,
                'lastmod'    => $lastmod,
                'changefreq' => $changefreq,
                'priority'   => $priority,
            ];
        };

        // 1. 首页
        $push(url('home'), $latestMod, 'daily', '1.0');

        // 2. 公开栏目页与公开分类页
        $push(url('posts'), $posts ? Seo::isoDate($posts[0]['updated_at'] ?: $posts[0]['published_at']) : '', 'daily', '0.8');
        foreach (Category::list('post') as $c) {
            if (($c['visibility'] ?? 'public') === 'public') {
                $push(url('posts.cat', ['slug' => $c['slug']]), '', 'weekly', '0.7');
            }
        }
        if ($albumsOn) {
            $push(url('albums'), $albums ? Seo::isoDate($albums[0]['updated_at'] ?: $albums[0]['created_at']) : '', 'weekly', '0.8');
            foreach (Category::list('album') as $c) {
                if (($c['visibility'] ?? 'public') === 'public') {
                    $push(url('albums.cat', ['slug' => $c['slug']]), '', 'weekly', '0.7');
                }
            }
        }
        $push(url('archive'), $latestMod, 'weekly', '0.7');
        if ($driveOn) {
            $push(url('drive'), '', 'weekly', '0.6');
            foreach (Category::list('drive') as $c) {
                if (($c['visibility'] ?? 'public') === 'public') {
                    $push(url('drive.cat', ['slug' => $c['slug']]), '', 'weekly', '0.5');
                }
            }
        }
        if (module_enabled('nav')) {
            $push(url('nav'), '', 'monthly', '0.6');
        }
        if (module_enabled('guestbook')) {
            $push(url('guestbook'), '', 'weekly', '0.6');
        }
        if (module_enabled('todo') && setting('todo_public', '0') === '1') {
            $push(url('todo'), '', 'daily', '0.5');
        }

        // 3. 已发布且非定时未到期的公开文章
        foreach ($posts as $p) {
            $push(
                url('post', ['id' => $p['id'], 'slug' => $p['slug']]),
                Seo::isoDate($p['updated_at'] ?: $p['published_at']),
                'monthly',
                '0.8'
            );
        }

        // 4. 公开相册
        foreach ($albums as $a) {
            $push(
                url('album', ['slug' => $a['slug']]),
                Seo::isoDate($a['updated_at'] ?: $a['created_at']),
                'monthly',
                '0.7'
            );
        }

        $xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];
        $x = static function (string $s): string {
            return htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        };
        foreach ($items as $it) {
            $row = '  <url><loc>' . $x($it['loc']) . '</loc>';
            if ($it['lastmod'] !== '') {
                $row .= '<lastmod>' . $x($it['lastmod']) . '</lastmod>';
            }
            if ($it['changefreq'] !== '') {
                $row .= '<changefreq>' . $x($it['changefreq']) . '</changefreq>';
            }
            if ($it['priority'] !== '') {
                $row .= '<priority>' . $x($it['priority']) . '</priority>';
            }
            $row .= '</url>';
            $xml[] = $row;
        }
        $xml[] = '</urlset>';
        $out = implode("\n", $xml) . "\n";
        if (is_dir(dirname($cacheFile)) || @mkdir(dirname($cacheFile), 0750, true)) {
            @file_put_contents($cacheFile, $out, LOCK_EX);
        }
        echo $out;
    }

    /** 动态 RSS 2.0 订阅源（输出最近 20 篇公开、已发布且未超前的文章） */
    public static function feed(): void
    {
        if (!headers_sent()) {
            header('Content-Type: application/rss+xml; charset=utf-8');
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: public, max-age=1800');
        }
        $cacheFile = SY_DATA . '/cache/feed-' . substr(md5(Seo::origin() . App::basePath()), 0, 8) . '.xml';
        if (is_file($cacheFile) && (time() - (int) @filemtime($cacheFile)) < 600) {
            echo (string) @file_get_contents($cacheFile);
            return;
        }

        $nowUtc = now();
        $posts = DB::all(
            "SELECT p.id, p.title, p.slug, CASE WHEN p.excerpt IS NOT NULL AND p.excerpt <> '' THEN p.excerpt ELSE SUBSTR(COALESCE(p.content_html, ''), 1, 1500) END AS summary_src, p.tags, p.published_at, p.updated_at, c.name AS category_name"
            . ' FROM ' . DB::t('posts') . ' p'
            . ' LEFT JOIN ' . DB::t('categories') . ' c ON c.id = p.category_id'
            . " WHERE p.status = 'publish' AND p.visibility = 'public' AND p.published_at IS NOT NULL AND p.published_at <= ?"
            . " AND COALESCE(c.visibility, 'public') = 'public'"
            . ' ORDER BY p.published_at DESC, p.id DESC LIMIT 20',
            [$nowUtc]
        );

        $siteTitle = trim((string) setting('blog_title', '岁月博客'));
        $siteDesc = Seo::cleanDesc((string) setting('seo_description', '')) ?: Seo::cleanDesc((string) setting('subtitle', '')) ?: $siteTitle;
        $homeUrl = Seo::absUrl(url('home'));
        $feedUrl = Seo::absUrl(url('feed'));
        $buildDt = $posts ? (Time::local($posts[0]['updated_at'] ?: $posts[0]['published_at']) ?: new DateTime('now')) : new DateTime('now');

        $x = static function (string $s): string {
            return htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        };
        $cdata = static function (string $s): string {
            return '<![CDATA[' . str_replace(']]>', ']]]]><![CDATA[>', $s) . ']]>';
        };

        $xml = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
            '  <channel>',
            '    <title>' . $x($siteTitle) . '</title>',
            '    <link>' . $x($homeUrl) . '</link>',
            '    <description>' . $x($siteDesc) . '</description>',
            '    <language>zh-CN</language>',
            '    <lastBuildDate>' . $x($buildDt->format(DateTime::RSS)) . '</lastBuildDate>',
            '    <generator>岁月博客 v' . $x(SY_VERSION) . '</generator>',
            '    <atom:link href="' . $x($feedUrl) . '" rel="self" type="application/rss+xml"/>',
        ];

        foreach ($posts as $p) {
            $link = Seo::absUrl(url('post', ['id' => $p['id'], 'slug' => $p['slug']]));
            $dt = Time::local($p['published_at']) ?: new DateTime('now');
            $summary = Seo::cleanDesc((string) ($p['summary_src'] ?? ''), 260);
            $xml[] = '    <item>';
            $xml[] = '      <title>' . $x((string) $p['title']) . '</title>';
            $xml[] = '      <link>' . $x($link) . '</link>';
            $xml[] = '      <guid isPermaLink="true">' . $x($link) . '</guid>';
            $xml[] = '      <pubDate>' . $x($dt->format(DateTime::RSS)) . '</pubDate>';
            if (!empty($p['category_name'])) {
                $xml[] = '      <category>' . $x((string) $p['category_name']) . '</category>';
            }
            $xml[] = '      <description>' . $cdata($summary) . '</description>';
            $xml[] = '    </item>';
        }

        $xml[] = '  </channel>';
        $xml[] = '</rss>';
        $out = implode("\n", $xml) . "\n";
        if (is_dir(dirname($cacheFile)) || @mkdir(dirname($cacheFile), 0750, true)) {
            @file_put_contents($cacheFile, $out, LOCK_EX);
        }
        echo $out;
    }
}
