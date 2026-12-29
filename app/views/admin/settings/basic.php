            <!-- Tab 1: 基础设置（统一单表单保存，不再漏存） -->
            <div class="tab-panel<?= $activeTab === 'basic' ? ' active' : '' ?>" id="tab-basic">
  <form id="basic-settings-form" data-groups="basic,modules,nav_labels,timezone,seo,url" data-dirty-hint="basic-dirty-hint" data-submit="settings-save">
  <input type="hidden" name="force" id="url-force" value="">
  <div class="admin-panel mb-6">
    <h4 class="font-serif font-bold text-lg mb-4">博客基本信息</h4>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
      <div class="form-group"><label>博客标题</label><input type="text" class="form-input" name="blog_title" value="<?= e($s['blog_title']) ?>" maxlength="50" required></div>
      <div class="form-group"><label>副标题</label><input type="text" class="form-input" name="subtitle" value="<?= e($s['subtitle']) ?>" maxlength="50"></div>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="form-group"><label>网站底部文字</label><input type="text" class="form-input" name="footer_text" value="<?= e($s['footer_text']) ?>" maxlength="100"></div>
      <div class="form-group"><label>版权文字</label><input type="text" class="form-input" name="copyright" value="<?= e($s['copyright']) ?>" maxlength="100"></div>
    </div>
    <div class="mt-4 pt-4 border-t border-dashed border-[#dcd3b2]">
      <div class="form-group mb-0">
        <label>网站印章图标文字</label>
        <div class="flex items-center gap-3 flex-wrap">
          <div class="shrink-0 rounded border border-[#dcd3b2] bg-[#fdfbf6] flex items-center justify-center" style="width:40px;height:40px;padding:3px;" title="朱砂阳文印章预览">
            <img id="site-seal-preview" src="<?= e(Seo::faviconUrl()) ?>" alt="印章图标预览" width="32" height="32" decoding="async" style="width:32px;height:32px;display:block;">
          </div>
          <input type="text" class="form-input" style="width:72px;text-align:center;flex:0 0 auto;" name="site_seal_text" id="site-seal-input" value="<?= e($s['site_seal_text'] ?? '岁') ?>" maxlength="1" placeholder="岁">
          <span class="text-xs text-hint font-hand">用于浏览器标签页朱砂阳文印章图标，最多 1 个字，留空默认显示「岁」</span>
        </div>
      </div>
    </div>
  </div>

  <div class="admin-panel mb-6">
    <h4 class="font-serif font-bold text-lg mb-4">首页题记</h4>
    <div class="form-group"><label>题记内容</label>
      <textarea class="form-input" name="epigraph" rows="5" maxlength="2000" placeholder="欢迎来到我的数字庭院..."><?= e($s['epigraph']) ?></textarea></div>
    <div class="text-sm text-hint font-hand mt-2 flex items-center justify-between flex-wrap gap-2">
      <span><i class="ph ph-info text-[#4a6b65] mr-1"></i> 题记将显示在博客首页最上方，每一行是一个段落</span>
      <a href="<?= url('admin/comments', [], 'tab=message') ?>" class="text-[#8b3a3a] hover:underline"><i class="ph ph-pencil-simple"></i> 想改留言板的「博主寄语」点这里 →</a>
    </div>
  </div>

  <?php
    $modDefs = Settings::moduleDefaults();
    $subDefs = Settings::moduleSubDefaults();
    $customNavCount = 0;
    foreach ($modDefs as $mKey => $mDef) {
        if (trim((string) ($s['nav_label_' . $mKey] ?? '')) !== '') {
            $customNavCount++;
        }
        if (isset($subDefs[$mKey]) && trim((string) ($s['nav_sub_' . $mKey] ?? '')) !== '') {
            $customNavCount++;
        }
    }
    $navSummary = $customNavCount > 0 ? ('已自定义 ' . $customNavCount . ' 项') : '默认文案';
    $curTz = (string) ($s['timezone'] ?? 'Asia/Shanghai');
    $curTf = (string) ($s['time_format'] ?? 'H:i');
    $tzSummary = $curTz . ' · ' . ($curTf === 'h:i A' ? '12h' : '24h');
    $lyricsOn = ($s['drive_lyrics_api_enabled'] ?? '1') === '1';
    $lyricsSummary = $lyricsOn ? '歌词匹配：已启用' : '歌词匹配：已禁用';
    $rw = (string) ($s['url_rewrite'] ?? '0') === '1';
    $bp = App::basePath();
    $home = rtrim((Request::isHttps() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? ''), '/') . rtrim($bp, '/');
    $tryIndex = ($bp === '/' ? '/index.php' : rtrim($bp, '/') . '/index.php') . '$is_args$args';
    $rwSummary = $rw ? '简洁网址：已开启' : '默认稳妥';
  ?>

  <details class="sy-accordion mb-6" id="basic-modules-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-sliders-horizontal"></i><span>功能模块启停开关</span></span>
      <span class="sy-accordion-side">
        <?php
          $optMods = [
              'albums'    => '生活相册',
              'drive'     => '个人网盘',
              'nav'       => '常用导航',
              'guestbook' => '访客留言',
              'todo'      => '我的待办',
          ];
          $enabledModCnt = 0;
          foreach ($optMods as $mk => $_mn) {
              if (($s['module_' . $mk . '_enabled'] ?? '1') === '1') {
                  $enabledModCnt++;
              }
          }
        ?>
        <span class="sy-accordion-meta" id="meta-modules">已开启 <?= $enabledModCnt ?>/<?= count($optMods) ?></span>
        <span class="sy-accordion-dirty" title="有未保存改动"></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <p class="text-xs text-hint font-hand mb-3">关闭后的模块对访客隐藏侧栏入口并返回 404，管理员登录后仍可正常访问与管理，数据不会被删除。</p>
      <div class="module-toggle-grid">
        <?php foreach ($optMods as $mk => $mn): ?>
          <?php $mOn = ($s['module_' . $mk . '_enabled'] ?? '1') === '1'; ?>
          <div class="module-toggle-item">
            <span class="font-serif font-bold text-sm"><?= e($mn) ?></span>
            <select class="form-input max-w-[110px]" name="module_<?= e($mk) ?>_enabled" aria-label="<?= e($mn) ?>开关">
              <option value="1"<?= $mOn ? ' selected' : '' ?>>已开启</option>
              <option value="0"<?= !$mOn ? ' selected' : '' ?>>已停用</option>
            </select>
          </div>
        <?php endforeach; ?>
      </div>
    </div>
  </details>

  <details class="sy-accordion mb-6" id="basic-nav-labels-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-book-open-text"></i><span>左侧书脊与模块名称自定义</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta" id="meta-nav-labels"><?= e($navSummary) ?></span>
        <span class="sy-accordion-dirty" title="有未保存改动"></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <div class="flex justify-between items-center mb-3 gap-2 flex-wrap">
        <p class="text-xs text-hint font-hand m-0">模块名限 2–6 个汉字或 2–12 个英文字符，英文副标题限 40 字符以内；留空均自动回退默认文案。</p>
        <button type="button" class="btn btn-outline btn-sm" data-action="settings-reset-nav-labels"><i class="ph ph-arrow-counter-clockwise"></i> 恢复默认</button>
      </div>
      <div class="mod-label-table">
        <div class="mod-label-head" aria-hidden="true">
          <span>默认模块</span>
          <span>书脊 / 页面主标题</span>
          <span>列表页英文副标题</span>
        </div>
        <?php foreach ($modDefs as $mKey => $mDef): ?>
          <?php $hasSub = isset($subDefs[$mKey]); ?>
          <div class="mod-label-row">
            <div class="mod-label-name"><?= e($mDef) ?></div>
            <div class="mod-label-col">
              <input type="text" class="form-input nav-label-input" id="nav-label-<?= e($mKey) ?>" name="nav_label_<?= e($mKey) ?>" value="<?= e((string) ($s['nav_label_' . $mKey] ?? '')) ?>" placeholder="<?= e($mDef) ?>" maxlength="12" autocomplete="off" aria-label="<?= e($mDef) ?>书脊 / 页面主标题">
            </div>
            <div class="mod-label-col">
              <?php if ($hasSub): ?>
                <input type="text" class="form-input nav-sub-input" id="nav-sub-<?= e($mKey) ?>" name="nav_sub_<?= e($mKey) ?>" value="<?= e((string) ($s['nav_sub_' . $mKey] ?? '')) ?>" placeholder="<?= e($subDefs[$mKey]) ?>" maxlength="40" autocomplete="off" aria-label="<?= e($mDef) ?>列表页英文副标题">
              <?php else: ?>
                <span class="mod-label-note">· 固定展示农历日期</span>
              <?php endif; ?>
            </div>
          </div>
        <?php endforeach; ?>
      </div>
    </div>
  </details>

  <details class="sy-accordion mb-6" id="basic-timezone-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-clock"></i><span>时区与显示格式</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta" id="meta-timezone"><?= e($tzSummary) ?></span>
        <span class="sy-accordion-dirty" title="有未保存改动"></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="form-group"><label>网站时区</label>
          <select class="form-input" name="timezone" id="setting-timezone">
            <?php foreach (Time::zones() as $v => $n): ?><option value="<?= e($v) ?>"<?= $s['timezone'] === $v ? ' selected' : '' ?>><?= e($n) ?></option><?php endforeach; ?>
          </select></div>
        <div class="form-group"><label>日期格式</label>
          <select class="form-input" name="date_format" id="setting-date-format">
            <?php foreach (Time::dateFormats() as $v => $n): ?><option value="<?= e($v) ?>"<?= $s['date_format'] === $v ? ' selected' : '' ?>><?= e($n) ?></option><?php endforeach; ?>
          </select></div>
        <div class="form-group"><label>时间格式</label>
          <select class="form-input" name="time_format" id="setting-time-format">
            <?php foreach (Time::timeFormats() as $v => $n): ?><option value="<?= e($v) ?>"<?= $s['time_format'] === $v ? ' selected' : '' ?>><?= e($n) ?></option><?php endforeach; ?>
          </select></div>
        <div class="form-group"><label>每周第一天</label>
          <select class="form-input" name="week_start" id="setting-week-start">
            <?php foreach (['1' => '周一', '0' => '周日', '6' => '周六'] as $v => $n): ?><option value="<?= $v ?>"<?= $s['week_start'] === (string) $v ? ' selected' : '' ?>><?= $n ?></option><?php endforeach; ?>
          </select></div>
      </div>
      <p class="text-sm text-hint font-hand mt-3 mb-0"><i class="ph ph-info text-[#4a6b65] mr-1"></i> 数据库里统一按世界时（UTC）保存，修改时区后，所有文章的显示时间会自动换算，不会错乱。</p>
    </div>
  </details>

  <?php
    $curFontMode = (string) ($s['font_mode'] ?? 'local');
    $curFontCdn = (string) ($s['font_cdn'] ?? '');
    $fontSummary = $curFontMode === 'cdn' ? '外部字体库（R2 / CDN）' : '本机直出（推荐）';
  ?>
  <details class="sy-accordion mb-6" id="basic-font-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-text-aa"></i><span>字体资源来源（本机 / R2 外部字体库）</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta" id="meta-font-mode"><?= e($fontSummary) ?></span>
        <span class="sy-accordion-dirty" title="有未保存改动"></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body space-y-3">
      <p class="text-xs text-hint font-hand m-0">仅控制三套自定义中文字体（<code>assets/fonts/</code>）的加载来源，其他 CSS/JS 仍走本机。若你的站点部署在 Fly.io 新加坡等亚太节点，<strong>默认「本机直出」通常比 Cloudflare R2 更快</strong>（可复用同一条连接、少一次域名握手）。</p>
      <div class="space-y-2 font-hand text-sm text-[#5d5d5d]">
        <label class="check-inline"><input type="radio" name="font_mode" value="local"<?= $curFontMode !== 'cdn' ? ' checked' : '' ?>> <strong>本机直出（默认）</strong> <span class="text-hint">— 从当前服务器 <code>assets/fonts/</code> 加载</span></label><br>
        <label class="check-inline"><input type="radio" name="font_mode" value="cdn"<?= $curFontMode === 'cdn' ? ' checked' : '' ?>> <strong>R2 / 外部字体库</strong> <span class="text-hint">— 从你自己的 HTTPS 字体库域名拉取</span></label>
      </div>
      <div class="form-group mb-0" id="font-cdn-wrap">
        <label for="setting-font-cdn">外部字体库 HTTPS 地址</label>
        <div class="flex items-center gap-2 flex-wrap">
          <input type="url" class="form-input flex-1 min-w-[220px]" id="setting-font-cdn" name="font_cdn" value="<?= e($curFontCdn) ?>" maxlength="300" placeholder="https://fonts.example.com/fonts">
          <button type="button" class="btn btn-outline btn-sm shrink-0" data-action="settings-font-test"><i class="ph ph-plugs-connected"></i> 检测连通性</button>
        </div>
        <p class="text-xs text-hint font-hand mt-1 mb-0">填到包含 <code>fonts.css</code> 的目录即可（也可以直接填完整 <code>fonts.css</code> 地址）。搭建步骤见根目录 <code>README.md</code>「R2 外部字体库配置教程」。</p>
      </div>
      <div id="font-test-result" class="text-xs font-hand hidden"></div>
    </div>
  </details>

  <details class="sy-accordion mb-6" id="basic-drive-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-vinyl-record"></i><span>网盘展卷台设置</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta" id="meta-drive-lyrics"><?= e($lyricsSummary) ?></span>
        <span class="sy-accordion-dirty" title="有未保存改动"></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <div class="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div class="font-serif font-bold">音频自动联网匹配歌词</div>
          <div class="text-sm text-hint font-hand">本地无同名 .lrc 歌词文件时，通过后端代理向开源歌词库 lrclib.net 查询时间轴歌词</div>
        </div>
        <select class="form-input max-w-[150px]" name="drive_lyrics_api_enabled" id="setting-drive-lyrics">
          <option value="1"<?= $lyricsOn ? ' selected' : '' ?>>已启用（默认）</option>
          <option value="0"<?= !$lyricsOn ? ' selected' : '' ?>>已禁用</option>
        </select>
      </div>
    </div>
  </details>

  <details class="sy-accordion mb-6" id="basic-advanced-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-sliders-horizontal"></i><span>高级设置：简洁网址与搜索引擎展示</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta" id="meta-url-rewrite"><?= e($rwSummary) ?></span>
        <span class="sy-accordion-dirty" title="有未保存改动"></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body space-y-4">
      <div>
        <h4 class="font-serif font-bold text-lg mb-1">文章网址风格</h4>
        <p class="text-sm text-[#5d5d5d] font-hand mb-3">默认网址最稳妥，任何服务器都能打开；服务器配好转发规则后，可以换成简洁的 <span class="path-badge">/post/12.html</span> 网址。切换后旧链接仍会自动跳转。</p>
        <div class="space-y-2 font-hand text-sm text-[#5d5d5d]">
          <label class="check-inline"><input type="radio" name="url_rewrite" value="0"<?= $rw ? '' : ' checked' ?>> <strong>默认稳妥网址</strong> <span class="text-hint">— 如 <span class="path-badge"><?= e($home) ?>/?p=12</span></span></label><br>
          <label class="check-inline"><input type="radio" name="url_rewrite" value="1"<?= $rw ? ' checked' : '' ?>> <strong>开启简洁网址</strong> <span class="text-hint">— 如 <span class="path-badge"><?= e($home) ?>/post/12.html</span>（保存时会自动检测服务器是否支持）</span></label>
        </div>
        <div id="rewrite-probe-alert" class="rewrite-alert hidden mt-3" role="alert"></div>

        <details class="mt-3">
          <summary class="cursor-pointer text-xs font-serif text-[#8b3a3a]"><i class="ph ph-list-bullets mr-1"></i> 查看两种网址对照表</summary>
          <div class="overflow-x-auto mt-3"><table class="admin-table">
            <thead><tr><th>页面</th><th>默认网址</th><th>简洁网址</th></tr></thead>
            <tbody>
            <?php foreach ([
                [module_name('posts') . '列表', '/?s=posts', '/posts'], [module_name('posts') . '分类', '/?s=posts&cat=essay', '/posts/essay'], ['日志详情', '/?p=12', '/post/12.html'],
                [module_name('archive'), '/?s=archive', '/archive'], [module_name('albums') . '列表', '/?s=albums', '/albums'], [module_name('albums') . '分类', '/?s=albums&cat=travel', '/albums/travel'],
                ['相册详情', '/?a=summer-trip', '/album/summer-trip.html'], [module_name('drive'), '/?s=drive', '/drive'], ['文件详情', '/?f=35', '/file/35.html'],
                ['文件下载', '/?f=35&dl=1', '/file/35/download'], [module_name('guestbook'), '/?s=guestbook', '/guestbook'], [module_name('nav'), '/?s=nav', '/nav'],
                [module_name('todo'), '/?s=todo', '/todo'], ['翻页', '/?s=posts&page=2', '/posts/page/2'], ['后台', '/admin.php?m=posts', '不变'],
            ] as $r): ?>
              <tr><td class="font-serif whitespace-nowrap"><?= e($r[0]) ?></td><td><span class="path-badge"><?= e($r[1]) ?></span></td><td><span class="path-badge"><?= e($r[2]) ?></span></td></tr>
            <?php endforeach; ?>
            </tbody>
          </table></div>
        </details>

        <details class="mt-2" id="rewrite-guide-details">
          <summary class="cursor-pointer text-xs font-serif text-[#8b3a3a]"><i class="ph ph-gear mr-1"></i> 服务器伪静态设置参考</summary>
          <div class="mt-3 text-sm text-[#5d5d5d] font-hand">
            <p class="mb-2"><strong>Nginx / 宝塔面板</strong>：站点设置 → 伪静态中粘贴（配置后请重载 Nginx）：</p>
            <pre class="code-box">location <?= e($bp === '/' ? '/' : rtrim($bp, '/') . '/') ?> {
    try_files $uri $uri/ <?= e($tryIndex) ?>;
}
location ~ ^/(data|core|app|tools)/ { deny all; }</pre>
            <p class="mt-3"><strong>Apache</strong>：网站根目录自带的 <span class="path-badge">.htaccess</span> 已包含规则。</p>
            <p class="mt-2 text-hint">选「开启简洁网址」并点保存时，程序会先请求 <span class="path-badge"><?= e($home) ?>/sy-rewrite-test</span> 检测；也可先在浏览器打开该地址，看到 <span class="path-badge">sy-rewrite-ok</span> 再启用，避免网站打不开。</p>
          </div>
        </details>
      </div>

      <div class="pt-4 border-t border-dashed border-[#dcd3b2]">
        <h4 class="font-serif font-bold text-lg mb-1">搜索引擎收录展示（SEO，留空即可用默认值）</h4>
        <p class="text-sm text-[#5d5d5d] font-hand mb-3">控制百度、Google 搜索结果及浏览器标签页里显示的博客标题与简介</p>
        <div class="grid grid-cols-1 gap-4">
          <div class="form-group"><label>浏览器标签 / 搜索结果标题</label><input type="text" class="form-input" name="seo_title" value="<?= e($s['seo_title']) ?>" maxlength="100" placeholder="留空则直接显示上方的博客标题"></div>
          <div class="form-group"><label>博客主题关键词</label><input type="text" class="form-input" name="seo_keywords" value="<?= e($s['seo_keywords']) ?>" maxlength="200" placeholder="例如：个人博客,随笔,生活记录（多个用逗号隔开）"></div>
          <div class="form-group"><label>给搜索引擎看的一句话介绍</label><textarea class="form-input" name="seo_description" rows="2" maxlength="300" placeholder="简短介绍这个博客记录什么内容（建议 160 字以内）"><?= e($s['seo_description']) ?></textarea></div>
        </div>
      </div>
    </div>
  </details>

  <div class="settings-save-bar">
    <div>
      <span class="settings-dirty-badge hidden" id="basic-dirty-hint"><i class="ph ph-warning-circle"></i> 有尚未保存的改动</span>
    </div>
    <button class="btn btn-primary" type="submit"><i class="ph ph-floppy-disk"></i> 保存以上全部设置</button>
  </div>
  </form>
</div>
