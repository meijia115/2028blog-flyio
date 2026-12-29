<?php
/**
 * 常用导航：前台展示 + 后台管理
 * 权限只看分类：public / private（站点不单独设权限，跟随分类）
 */
final class NavController
{
    const ICONS = ['ph-globe-simple', 'ph-book-open', 'ph-newspaper', 'ph-code', 'ph-paint-brush', 'ph-palette', 'ph-pen-nib', 'ph-camera',
        'ph-music-notes', 'ph-film-strip', 'ph-shopping-bag', 'ph-hard-drives', 'ph-key', 'ph-chat-circle', 'ph-envelope', 'ph-map-trifold',
        'ph-graduation-cap', 'ph-briefcase', 'ph-cloud', 'ph-robot', 'ph-text-aa', 'ph-compass', 'ph-feather', 'ph-star'];

    private static function sites(bool $admin): array
    {
        $w = $admin ? '1 = 1' : "COALESCE(c.visibility, 'public') <> 'private'";
        return DB::all('SELECT s.*, c.name AS category_name, c.visibility AS category_visibility FROM ' . DB::t('nav_sites') . ' s LEFT JOIN '
            . DB::t('categories') . ' c ON c.id = s.category_id WHERE ' . $w . ' ORDER BY COALESCE(c.sort, 9999), s.category_id, s.sort, s.id');
    }

    public static function index(): void
    {
        if (!is_admin() && !module_enabled('nav')) {
            View::notFound();
            return;
        }
        $admin = is_admin();
        $groups = [];
        foreach (Category::list('nav') as $c) {
            if (!$admin && ($c['visibility'] ?? 'public') === 'private') {
                continue;
            }
            $cid = (int) $c['id'];
            $groups[$cid] = [
                'id'      => $cid,
                'slug'    => (string) $c['slug'],
                'name'    => (string) $c['name'],
                'private' => ($c['visibility'] ?? 'public') === 'private',
                'sites'   => [],
            ];
        }
        foreach (self::sites($admin) as $s) {
            $k = (int) $s['category_id'];
            if (!isset($groups[$k])) {
                $k = 0;
                if (!isset($groups[0])) {
                    $groups[0] = [
                        'id'      => 0,
                        'slug'    => 'uncategorized',
                        'name'    => '未分类',
                        'private' => false,
                        'sites'   => [],
                    ];
                }
            }
            $groups[$k]['sites'][] = $s;
        }
        View::render('front/nav', [
            'title' => View::title(module_name('nav')), 'page' => 'nav', 'active' => 'nav',
            'meta' => FrontController::meta()['nav'], 'groups' => $groups,
        ], 'front');
    }

    public static function admin(): void
    {
        Auth::requireAdmin();
        Session::release();
        $counts = [];
        foreach (DB::all('SELECT category_id, COUNT(*) AS n FROM ' . DB::t('nav_sites') . ' GROUP BY category_id') as $r) {
            $counts[(int) $r['category_id']] = (int) $r['n'];
        }
        View::render('admin/nav', [
            'title' => View::title('导航管理', true), 'page' => 'admin/nav', 'active' => 'admin/nav',
            'meta' => FrontController::meta()['admin/nav'], 'cats' => Category::list('nav'), 'counts' => $counts,
            'sites' => self::sites(true), 'icons' => self::ICONS,
            'tab' => in_array($_GET['tab'] ?? '', ['site', 'cat'], true) ? $_GET['tab'] : 'site',
        ], 'admin');
    }

    public static function catSave(): void
    {
        Api::admin();
        $id = Api::int('id');
        if ($id && !Category::find($id, 'nav')) {
            Api::fail('分类不存在', 404);
        }
        list($data, $err) = Category::validate('nav', $_POST, $id);
        if ($err) {
            Api::fail($err);
        }
        $vis = ($_POST['visibility'] ?? '') === 'private' ? 'private' : 'public';
        if ($id) {
            Category::update($id, $data + ['visibility' => $vis]);
            Api::ok(['id' => $id], '分类已更新');
        }
        $newId = Category::create('nav', $data);
        DB::update('categories', ['visibility' => $vis], 'id = ?', [$newId]);
        Api::ok(['id' => $newId], '分类已添加');
    }

    public static function catDelete(): void
    {
        Api::admin();
        $ids = Api::ids();
        if (!$ids) {
            Api::fail('请先勾选分类');
        }
        $in = Api::in($ids);
        DB::tx(function () use ($ids, $in) {
            DB::update('nav_sites', ['category_id' => 0], "category_id IN ({$in})", $ids);
            DB::delete('categories', "type = 'nav' AND id IN ({$in})", $ids);
        });
        Api::ok([], '分类已删除，其下站点变为「未分类」');
    }

    public static function siteSave(): void
    {
        Api::admin();
        $id = Api::int('id');
        $old = $id ? DB::one('SELECT * FROM ' . DB::t('nav_sites') . ' WHERE id = ?', [$id]) : null;
        if ($id && !$old) {
            Api::fail('站点不存在', 404);
        }
        $title = trim((string) ($_POST['title'] ?? ''));
        $url = trim((string) ($_POST['url'] ?? ''));
        if ($title === '' || mb_strlen($title) > 50) {
            Api::fail('站点名称为 1–50 字');
        }
        if (!preg_match('#^https?://#i', $url) || filter_var($url, FILTER_VALIDATE_URL) === false || strlen($url) > 500) {
            Api::fail('网址需为合法的 http:// 或 https:// 地址');
        }
        $urlParts = parse_url($url);
        if (empty($urlParts['host']) || isset($urlParts['user']) || isset($urlParts['pass'])) {
            Api::fail('网址格式无效或包含不允许的认证信息');
        }
        $catId = Api::int('category_id');
        if ($catId && !Category::find($catId, 'nav')) {
            $catId = 0;
        }
        $icon = (string) ($_POST['icon'] ?? '');
        $icon = in_array($icon, self::ICONS, true) ? $icon : 'ph-globe-simple';
        $data = [
            'title' => $title, 'url' => $url, 'category_id' => $catId, 'icon' => $icon,
            'description' => mb_substr(trim((string) ($_POST['description'] ?? '')), 0, 100),
            'sort' => Api::int('sort'), 'visibility' => 'public', 'updated_at' => now(),
        ];
        $manualFav = null;
        if (!empty($_FILES['favicon_file']) && is_array($_FILES['favicon_file']) && ($_FILES['favicon_file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
            $manualFav = self::handleUploadedFavicon($_FILES['favicon_file']);
            if ($manualFav === null) {
                Api::fail('上传的图标需为合法的 PNG / JPG / WebP / GIF / ICO / SVG 图片（≤ 512 KB）');
            }
            $data['favicon'] = $manualFav;
        } else {
            $hostChanged = !$old || parse_url($old['url'], PHP_URL_HOST) !== parse_url($url, PHP_URL_HOST);
            if (!empty($_POST['refetch']) || $hostChanged) {
                $data['favicon'] = self::fetchFavicon($url);
            }
        }
        if ($old) {
            DB::update('nav_sites', $data, 'id = ?', [$id]);
        } else {
            $data['created_at'] = now();
            $id = DB::insert('nav_sites', $data);
        }
        $got = $manualFav !== null
            ? '，已使用手动上传的图标'
            : (array_key_exists('favicon', $data) ? ($data['favicon'] ? '，已获取网站图标' : '，未能自动获取图标（可在编辑中手动上传）') : '');
        Api::ok(['id' => $id], '站点已保存' . $got);
    }

    public static function siteDelete(): void
    {
        Api::admin();
        $ids = Api::ids();
        if (!$ids) {
            Api::fail('请先勾选站点');
        }
        DB::delete('nav_sites', 'id IN (' . Api::in($ids) . ')', $ids);
        Api::ok([], '已删除 ' . count($ids) . ' 个站点');
    }

    public static function siteMove(): void
    {
        Api::admin();
        $ids = Api::ids();
        $catId = Api::int('category_id');
        if (!$ids) {
            Api::fail('请先勾选站点');
        }
        if ($catId && !Category::find($catId, 'nav')) {
            Api::fail('目标分类不存在');
        }
        DB::update('nav_sites', ['category_id' => $catId, 'updated_at' => now()], 'id IN (' . Api::in($ids) . ')', $ids);
        Api::ok([], '已移动');
    }

    /** 拖拽排序：同一分类内按新顺序重排 */
    public static function siteSort(): void
    {
        Api::admin();
        $ids = Api::ids();
        DB::tx(function () use ($ids) {
            foreach ($ids as $i => $id) {
                DB::update('nav_sites', ['sort' => $i + 1], 'id = ?', [$id]);
            }
        });
        Api::ok([], '顺序已保存');
    }

    /**
     * 抓取网站图标，转成 data: 地址（Base64）存入数据库
     * 访客打开导航页时不需要再去请求第三方网站，国内访问也不会卡
     * 每一跳重定向均严格校验公网 IP，防止被利用探测内网（SSRF）
     */
    public static function fetchFavicon(string $siteUrl): ?string
    {
        if (!function_exists('curl_init')) {
            return null;
        }
        $deadline = microtime(true) + 10.0;
        $ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
        $htmlHeaders = [
            'User-Agent'      => $ua,
            'Accept'          => 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language' => 'zh-CN,zh;q=0.9,en;q=0.8',
        ];
        $parts = parse_url($siteUrl);
        if (!is_array($parts) || empty($parts['host'])) {
            return null;
        }
        $scheme = strtolower((string) ($parts['scheme'] ?? 'https'));
        if ($scheme !== 'http' && $scheme !== 'https') {
            return null;
        }
        $host = trim((string) $parts['host'], '[]');
        $port = isset($parts['port']) ? ':' . (int) $parts['port'] : '';
        $hostHeader = filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) ? "[{$host}]" : $host;
        $rootBase = $scheme . '://' . $hostHeader . $port;

        // 优先探测用户填的完整地址，失败再回退根路径（保留路径以便多语言/子站如 admin.alwaysdata.com 准确命中）
        $probePages = [$siteUrl];
        if (rtrim($siteUrl, '/') !== $rootBase) {
            $probePages[] = $rootBase . '/';
        }

        $ranked = [];   // [priority, url]
        $addCand = static function (string $href, int $prio) use (&$ranked): void {
            $href = trim($href);
            if ($href === '' || !preg_match('#^https?://#i', $href)) {
                return;
            }
            if (!isset($ranked[$href]) || $prio < $ranked[$href]) {
                $ranked[$href] = $prio;
            }
        };

        $finalBase = $rootBase . '/';
        foreach ($probePages as $pageUrl) {
            if (microtime(true) >= $deadline) {
                break;
            }
            $r = Http::getFollowRedirects($pageUrl, $htmlHeaders, 300 * 1024, 6, 5);
            if ($r['status'] < 200 || $r['status'] >= 300 || $r['body'] === '') {
                continue;
            }
            $effectiveUrl = $r['url'] !== '' ? $r['url'] : $pageUrl;
            $ep = parse_url($effectiveUrl);
            if (is_array($ep) && !empty($ep['scheme']) && !empty($ep['host'])) {
                $eh = (string) $ep['host'];
                $ehFmt = filter_var($eh, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) ? "[{$eh}]" : $eh;
                $finalBase = strtolower((string) $ep['scheme']) . '://' . $ehFmt . (isset($ep['port']) ? ':' . (int) $ep['port'] : '') . '/';
            }
            $baseForRel = $effectiveUrl;
            if (preg_match('#<base[^>]+href=["\']([^"\']+)["\']#i', $r['body'], $bm)) {
                $bRef = Http::resolveRelativeUrl($effectiveUrl, html_entity_decode($bm[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
                if ($bRef !== '') {
                    $baseForRel = $bRef;
                }
            }
            if (preg_match_all('#<link\b[^>]*>#is', $r['body'], $links)) {
                foreach ($links[0] as $tag) {
                    if (!preg_match('#\brel\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))#is', $tag, $rm)) {
                        continue;
                    }
                    $rel = strtolower(trim($rm[1] !== '' ? $rm[1] : ($rm[2] !== '' ? $rm[2] : ($rm[3] ?? ''))));
                    if (strpos($rel, 'icon') === false || strpos($rel, 'mask-icon') !== false) {
                        continue;
                    }
                    if (!preg_match('#\bhref\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))#is', $tag, $hm)) {
                        continue;
                    }
                    $rawHref = html_entity_decode($hm[1] !== '' ? $hm[1] : ($hm[2] !== '' ? $hm[2] : ($hm[3] ?? '')), ENT_QUOTES | ENT_HTML5, 'UTF-8');
                    $absHref = Http::resolveRelativeUrl($baseForRel, $rawHref);
                    if ($absHref === '') {
                        continue;
                    }
                    $isSvg = stripos($tag, 'svg') !== false || (bool) preg_match('/\.svg(?:[?#]|$)/i', $absHref);
                    $isPng = stripos($tag, 'image/png') !== false || (bool) preg_match('/\.png(?:[?#]|$)/i', $absHref);
                    $isWebp = stripos($tag, 'image/webp') !== false || (bool) preg_match('/\.webp(?:[?#]|$)/i', $absHref);
                    $isApple = strpos($rel, 'apple-touch-icon') !== false;
                    $prio = 50;
                    if ($isPng && !$isApple) {
                        $prio = 10;
                    } elseif ($isWebp && !$isApple) {
                        $prio = 15;
                    } elseif ($isApple) {
                        $prio = 25;
                    } elseif ($isSvg) {
                        $prio = 35;
                    } elseif (strpos($rel, 'shortcut icon') !== false) {
                        $prio = 20;
                    }
                    $addCand($absHref, $prio);
                }
            }
            if ($ranked) {
                break;
            }
        }
        $addCand($finalBase . 'favicon.ico', 60);
        if ($finalBase !== $rootBase . '/') {
            $addCand($rootBase . '/favicon.ico', 65);
        }
        asort($ranked, SORT_NUMERIC);

        $icoHeaders = ['User-Agent' => $ua, 'Accept' => 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8,*/*;q=0.5'];
        foreach (array_slice(array_keys($ranked), 0, 8) as $u) {
            if (microtime(true) >= $deadline) {
                break;
            }
            $r = Http::getFollowRedirects($u, $icoHeaders, 512 * 1024, 5, 4);
            if ($r['status'] < 200 || $r['status'] >= 300 || strlen($r['body']) < 32) {
                continue;
            }
            $dataUri = self::normalizeFaviconBytes($r['body'], (string) ($r['headers']['content-type'] ?? ''), $u);
            if ($dataUri !== null) {
                return $dataUri;
            }
        }
        return null;
    }

    /** 处理手动上传的图标文件 */
    private static function handleUploadedFavicon(array $f): ?string
    {
        if (($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || empty($f['tmp_name']) || !is_uploaded_file($f['tmp_name'])) {
            return null;
        }
        $size = (int) ($f['size'] ?? 0);
        if ($size < 32 || $size > 512 * 1024) {
            return null;
        }
        $body = (string) @file_get_contents($f['tmp_name']);
        if ($body === '') {
            return null;
        }
        return self::normalizeFaviconBytes($body, (string) ($f['type'] ?? ''), (string) ($f['name'] ?? ''));
    }

    /** 校验、缩放（大图压至 64×64 PNG）并安全清洗 SVG，输出 data: URI */
    private static function normalizeFaviconBytes(string $body, string $headerMime, string $urlOrName): ?string
    {
        $len = strlen($body);
        if ($len < 32 || $len > 512 * 1024) {
            return null;
        }
        $cleanHdr = strtolower(trim(explode(';', $headerMime, 2)[0]));
        $isIcoMagic = substr($body, 0, 4) === "\x00\x00\x01\x00" || substr($body, 0, 4) === "\x00\x00\x02\x00";
        $isSvgText = (strpos($cleanHdr, 'svg') !== false || preg_match('/\.svg(?:[?#]|$)/i', $urlOrName))
            && preg_match('/<svg\b[^>]*>/i', substr($body, 0, 1024));

        if ($isSvgText) {
            $safeSvg = self::sanitizeFaviconSvg($body);
            if ($safeSvg !== null) {
                return 'data:image/svg+xml;base64,' . base64_encode($safeSvg);
            }
            return null;
        }

        if ($isIcoMagic) {
            if ($len <= 100 * 1024) {
                return 'data:image/x-icon;base64,' . base64_encode($body);
            }
            return null;
        }

        $tmp = StoragePath::tempFile('syico');
        if (@file_put_contents($tmp, $body) === false) {
            @unlink($tmp);
            return null;
        }
        $mime = Upload::mime($tmp);
        $allowed = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon'];
        if (!in_array($mime, $allowed, true)) {
            @unlink($tmp);
            return null;
        }
        if ($len > 16 * 1024 && in_array($mime, ['image/png', 'image/jpeg', 'image/gif', 'image/webp'], true) && function_exists('imagecreatefromstring') && function_exists('imagepng')) {
            $src = @imagecreatefromstring($body);
            if ($src) {
                $sw = imagesx($src);
                $sh = imagesy($src);
                if ($sw > 0 && $sh > 0 && $sw <= 2048 && $sh <= 2048) {
                    $size = 64;
                    $dst = @imagecreatetruecolor($size, $size);
                    if ($dst) {
                        imagealphablending($dst, false);
                        imagesavealpha($dst, true);
                        $trans = imagecolorallocatealpha($dst, 0, 0, 0, 127);
                        imagefilledrectangle($dst, 0, 0, $size, $size, $trans);
                        $scale = min($size / $sw, $size / $sh);
                        $dw = max(1, (int) round($sw * $scale));
                        $dh = max(1, (int) round($sh * $scale));
                        imagecopyresampled($dst, $src, (int) (($size - $dw) / 2), (int) (($size - $dh) / 2), 0, 0, $dw, $dh, $sw, $sh);
                        ob_start();
                        imagepng($dst, null, 7);
                        $png = (string) ob_get_clean();
                        if (PHP_VERSION_ID < 80100) {
                            @imagedestroy($dst);
                        }
                        if ($png !== '' && strlen($png) < $len) {
                            $body = $png;
                            $mime = 'image/png';
                            $len = strlen($body);
                        }
                    }
                }
                if (PHP_VERSION_ID < 80100) {
                    @imagedestroy($src);
                }
            }
        }
        @unlink($tmp);
        if ($len > 100 * 1024) {
            return null;
        }
        return 'data:' . $mime . ';base64,' . base64_encode($body);
    }

    /** 严格清洗 SVG 图标（移除脚本、事件属性、foreignObject 与外链；仅配合 <img src="data:..."> 隔离显示） */
    private static function sanitizeFaviconSvg(string $svg): ?string
    {
        $svg = preg_replace('/<\?xml[\s\S]*?\?>/i', '', $svg) ?? '';
        $svg = preg_replace('/<!DOCTYPE[\s\S]*?>/i', '', $svg) ?? '';
        $svg = preg_replace('/<!--[\s\S]*?-->/', '', $svg) ?? '';
        $svg = preg_replace('/<(script|foreignObject|iframe|object|embed|link|meta|audio|video)\b[\s\S]*?<\/\1>/i', '', $svg) ?? '';
        $svg = preg_replace('/<(script|foreignObject|iframe|object|embed|link|meta|audio|video)\b[^>]*\/?>/i', '', $svg) ?? '';
        $svg = preg_replace('/\son[a-z]+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $svg) ?? '';
        $svg = preg_replace('/\s(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript|data|https?|file|\/\/)[^"]*"|\'\s*(?:javascript|data|https?|file|\/\/)[^\']*\')/i', '', $svg) ?? '';
        $svg = preg_replace('/url\(\s*["\']?\s*(?:https?:|\/\/)/i', 'url(#', $svg) ?? '';
        $svg = trim($svg);
        if ($svg === '' || stripos($svg, '<svg') === false || strlen($svg) > 64 * 1024) {
            return null;
        }
        return $svg;
    }
}
