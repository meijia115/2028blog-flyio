<?php
/**
 * 管理仪表盘
 * @var array $st        统计
 * @var array $storages
 * @var int   $usage
 * @var array $recent
 * @var array $comments
 * @var array $env
 * @var array $lastBackup
 */
$statusTxt = ['online' => '在线', 'disabled' => '已禁用', 'offline' => '离线'];
$parts = [];
$onlineCount = 0;
foreach ($storages as $s) {
    $parts[] = $s['name'] . ' ' . ($statusTxt[$s['status']] ?? $s['status']);
    if (($s['status'] ?? '') === 'online') {
        $onlineCount++;
    }
}
$storageSummary = count($storages) > 2
    ? ('共 ' . count($storages) . ' 个存储 · ' . $onlineCount . ' 在线' . (count($storages) > $onlineCount ? ' · ' . (count($storages) - $onlineCount) . ' 异常' : ''))
    : ($parts ? implode(' · ', $parts) : '未配置存储');
?>
<main id="main-content" class="content tex-paper">
  <header class="page-header dash-page-head">
    <div class="page-header-title"><h1>管理仪表盘</h1><p>内容概览 · 快捷入口</p></div>
    <div class="page-header-seal"><span class="seal-bg-text">Admin</span><div class="seal-icon" style="transform:rotate(-6deg)">治</div></div>
  </header>

  <div class="admin-stat-grid">
    <a class="stat-card no-underline block" href="<?= url('admin/posts') ?>">
      <div class="stat-card-head"><span class="stat-label">文章总数</span><i class="ph ph-pen-nib stat-card-icon"></i></div>
      <div class="stat-value"><?= $st['posts'] ?></div>
      <div class="stat-sub dash-segs"><span class="dash-seg">本月 +<?= $st['posts_month'] ?></span><span class="dash-seg">草稿 <?= $st['drafts'] ?></span><span class="dash-seg">置顶 <?= $st['pinned'] ?></span><span class="dash-seg"><?= $st['views'] ?> 阅</span></div>
    </a>
    <a class="stat-card no-underline block" href="<?= url('admin/albums') ?>">
      <div class="stat-card-head"><span class="stat-label">相册总数</span><i class="ph ph-images stat-card-icon"></i></div>
      <div class="stat-value"><?= $st['albums'] ?></div>
      <div class="stat-sub dash-segs"><span class="dash-seg">共 <?= $st['photos'] ?> 张</span><span class="dash-seg">私密 <?= $st['album_priv'] ?></span><span class="dash-seg">加密 <?= $st['album_enc'] ?></span></div>
    </a>
    <a class="stat-card no-underline block" href="<?= url('admin/drive') ?>">
      <div class="stat-card-head"><span class="stat-label">网盘文件</span><i class="ph ph-hard-drives stat-card-icon"></i></div>
      <div class="stat-value"><?= $st['files'] ?></div>
      <div class="stat-sub dash-segs"><span class="dash-seg">占用 <?= e(Storage::human($st['file_size'])) ?></span><span class="dash-seg"><?= $st['drive_cats'] ?> 分类</span><span class="dash-seg">下载 <?= $st['downloads'] ?> 次</span></div>
    </a>
    <a class="stat-card no-underline block<?= $st['unread'] || $st['review'] ? ' card-unread' : '' ?>" href="<?= url('admin/comments', [], 'tab=message&f=' . ($st['review'] ? 'review' : 'unread')) ?>">
      <div class="stat-card-head"><span class="stat-label"><?= $st['review'] ? '待审留言与评论' : '未读留言与评论' ?></span><i class="ph ph-envelope-simple stat-card-icon"></i></div>
      <div class="stat-value"><?= $st['review'] ?: $st['unread'] ?></div>
      <div class="stat-sub dash-segs"><span class="dash-seg">留言 <?= $st['msgs'] ?></span><span class="dash-seg">评论 <?= $st['cmts'] ?></span><span class="dash-seg">未读 <?= $st['unread'] ?></span></div>
    </a>
    <a class="stat-card no-underline block" href="<?= url('todo') ?>">
      <div class="stat-card-head"><span class="stat-label">待办事项</span><i class="ph ph-check-square-offset stat-card-icon"></i></div>
      <div class="stat-value"><?= $st['todo_pending'] ?></div>
      <div class="stat-sub dash-segs"><span class="dash-seg">总计 <?= $st['todo'] ?> 项</span><span class="dash-seg">已办 <?= $st['todo_done'] ?></span><span class="dash-seg">进行中 <?= $st['todo_pending'] ?></span><span class="dash-seg"><?= $st['todo_overdue'] > 0 ? '<span class="text-[#a93226] font-bold">超期 ' . $st['todo_overdue'] . '</span>' : '超期 0' ?></span></div>
    </a>
    <a class="stat-card no-underline block" href="<?= url('admin/settings', [], 'tab=storage') ?>">
      <div class="stat-card-head"><span class="stat-label">存储用量</span><i class="ph ph-database stat-card-icon"></i></div>
      <div class="stat-value"><?= e(Storage::human($usage)) ?></div>
      <div class="stat-sub dash-ellipsis" title="<?= e($parts ? implode(' · ', $parts) : '未配置存储') ?>"><?= e($storageSummary) ?></div>
    </a>
  </div>

  <div class="admin-quick-grid">
    <a href="<?= url('admin/post-edit') ?>" class="admin-quick-card">
      <i class="ph ph-pen-nib"></i>
      <div><div class="font-serif font-bold text-sm text-[#2c2c2c]">写新文章</div><div class="text-xs text-hint font-hand mt-0.5">Markdown 纯净写作</div></div>
    </a>
    <a href="<?= url('admin/albums', [], 'tab=photo') ?>" class="admin-quick-card">
      <i class="ph ph-image"></i>
      <div><div class="font-serif font-bold text-sm text-[#2c2c2c]">上传照片</div><div class="text-xs text-hint font-hand mt-0.5">自动缩略图与 EXIF</div></div>
    </a>
    <a href="<?= url('admin/drive') ?>" class="admin-quick-card">
      <i class="ph ph-cloud-arrow-up"></i>
      <div><div class="font-serif font-bold text-sm text-[#2c2c2c]">上传文件</div><div class="text-xs text-hint font-hand mt-0.5">存到个人网盘</div></div>
    </a>
    <a href="<?= url('todo') ?>" class="admin-quick-card">
      <i class="ph ph-check-square-offset"></i>
      <div><div class="font-serif font-bold text-sm text-[#2c2c2c]">我的待办</div><div class="text-xs text-hint font-hand mt-0.5"><?= $st['todo_pending'] ?> 项进行中<?= $st['todo_overdue'] > 0 ? '（' . $st['todo_overdue'] . ' 项超期）' : ($st['todo_due_soon'] > 0 ? '（' . $st['todo_due_soon'] . ' 项临期）' : '') ?></div></div>
    </a>
  </div>

  <!-- 中段：最近文章 与 最新留言与评论 左右 1:1 对称 -->
  <div class="dash-pair-grid">
    <section class="dash-col">
      <div class="admin-section-head">
        <div class="admin-section-title">最近文章</div>
        <a href="<?= url('admin/posts') ?>" class="text-xs text-[#8b3a3a] hover:underline font-hand">查看全部 <?= $st['posts'] ?> 篇 →</a>
      </div>
      <div class="dash-card-box">
        <?php if (!$recent): ?>
          <div class="dash-empty">
            <span>还没有文章，<a class="text-[#8b3a3a] hover:underline" href="<?= url('admin/post-edit') ?>">写第一篇</a>。</span>
          </div>
        <?php else: ?>
          <div class="dash-table-wrap">
            <table class="admin-table dash-post-table">
              <thead><tr><th>标题</th><th>分类</th><th>日期</th><th>状态</th></tr></thead>
              <tbody>
              <?php foreach ($recent as $p): ?>
                <tr>
                  <td>
                    <a class="admin-title-link dash-ellipsis" href="<?= url('admin/post-edit', [], 'id=' . (int) $p['id']) ?>" title="<?= e($p['title']) ?>"><?= e($p['title']) ?></a>
                  </td>
                  <td class="whitespace-nowrap"><span class="tag tag-red"><?= e($p['category_name'] ?: '未分类') ?></span></td>
                  <td class="whitespace-nowrap"><?= e(Time::local($p['published_at']) ? Time::local($p['published_at'])->format('m-d') : '') ?></td>
                  <td class="whitespace-nowrap"><?= $p['status'] === 'draft' ? '<span class="tag tag-gray">草稿</span>' : ((string) $p['published_at'] > now() ? '<span class="tag tag-yellow">定时</span>' : '<span class="tag tag-green">已发布</span>') ?></td>
                </tr>
              <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    </section>

    <section class="dash-col">
      <div class="admin-section-head">
        <div class="admin-section-title">最新留言与评论</div>
        <a href="<?= url('admin/comments') ?>" class="text-xs text-[#8b3a3a] hover:underline font-hand">查看全部 <?= $st['msgs'] + $st['cmts'] ?> 条 →</a>
      </div>
      <div class="dash-card-box">
        <?php if (!$comments): ?>
          <div class="dash-empty">暂无留言或评论。</div>
        <?php else: ?>
          <div class="dash-cmt-list">
            <?php foreach ($comments as $cm): ?>
              <?php $plain = trim((string) preg_replace('/\s+/u', ' ', (string) $cm['content'])); ?>
              <a class="dash-cmt-row<?= $cm['is_read'] ? '' : ' is-unread' ?>" href="<?= url('admin/comments', [], 'tab=' . ($cm['target_type'] === 'guestbook' ? 'message' : 'comment')) ?>" title="<?= e($plain) ?>">
                <div class="dash-cmt-meta">
                  <span class="dash-cmt-author"><?= e($cm['author']) ?></span>
                  <span class="dash-cmt-time"><?= e(Comment::TYPE_NAMES[$cm['target_type']] ?? '') ?> · <?= e(Time::ago($cm['created_at'])) ?></span>
                </div>
                <p class="dash-cmt-excerpt dash-ellipsis"><?= $cm['is_private'] ? '<i class="ph ph-lock text-[#bfa57d]"></i> ' : '' ?><?= e($plain) ?></p>
              </a>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    </section>
  </div>

  <!-- 底部：存储状态 与 系统信息 左右 1:1 高度齐平 -->
  <div class="dash-pair-grid dash-pair-grid-bottom">
    <section class="dash-col">
      <div class="admin-section-head">
        <div class="admin-section-title">存储状态<?php if (count($storages) > 3): ?> <span class="text-xs font-normal font-hand text-hint">（共 <?= count($storages) ?> 个，<?= $onlineCount ?> 在线）</span><?php endif; ?></div>
        <a href="<?= url('admin/settings', [], 'tab=storage') ?>" class="text-xs text-[#8b3a3a] hover:underline font-hand">管理存储 →</a>
      </div>
      <div class="dash-bottom-box">
        <?php if (!$storages): ?>
          <div class="dash-empty" style="min-height:148px">还没有配置存储实例。</div>
        <?php else: ?>
          <div class="dash-storage-scroll">
            <?php foreach ($storages as $s): ?>
              <?php $stType = Storage::TYPES[$s['type']] ?? $s['type']; ?>
              <div class="dash-storage-row">
                <span class="dash-storage-name">
                  <span class="dash-ellipsis" title="<?= e($s['name']) ?>"><?= e($s['name']) ?></span>
                  <?php if ($s['name'] !== $stType): ?><span class="tag tag-gray shrink-0"><?= e($stType) ?></span><?php endif; ?>
                </span>
                <span class="dash-storage-status <?= $s['status'] === 'online' ? 'text-[#4a6b65]' : 'text-[#c4493c]' ?>"><?= e(Storage::human($s['usage'])) ?> · <?= e($statusTxt[$s['status']] ?? $s['status']) ?></span>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    </section>

    <section class="dash-col">
      <div class="admin-section-head">
        <div class="admin-section-title">系统信息</div>
        <a href="<?= url('admin/settings', [], 'tab=backup') ?>" class="text-xs text-[#8b3a3a] hover:underline font-hand">备份设置 →</a>
      </div>
      <div class="dash-bottom-box">
        <div class="dash-sys-box">
          <p class="dash-segs"><span class="dash-seg">岁月博客 v<?= e($env['version']) ?></span><span class="dash-seg">PHP <?= e($env['php']) ?></span><span class="dash-seg"><?= $env['db'] === 'mysql' ? 'MySQL / MariaDB' : 'SQLite' ?></span></p>
          <p class="dash-segs"><span class="dash-seg">上传上限 <?= e($env['upload']) ?></span><span class="dash-seg">缩略图 <?= $env['gd'] ? '✓' : '✗（需 GD/Imagick）' ?></span><span class="dash-seg">EXIF <?= $env['exif'] ? '✓' : '✗' ?></span><span class="dash-seg">远程存储 <?= $env['curl'] ? '✓' : '✗（需 curl）' ?></span></p>
          <p class="dash-segs"><span class="dash-seg">上次备份：<?= $lastBackup['at'] !== '' ? e(Time::date($lastBackup['at'], true)) : '<span class="text-[#c4493c]">从未备份</span>' ?></span><?php if ($lastBackup['at'] !== ''): ?><span class="dash-seg"><?= $lastBackup['msg'] === 'ok' ? '成功' : '<span class="text-[#c4493c]">失败</span>' ?></span><?php endif; ?></p>
        </div>
      </div>
    </section>
  </div>

  <?php if (!empty($health) && is_array($health)): ?>
  <section class="admin-panel mt-6">
    <div class="admin-section-head mb-3">
      <div class="admin-section-title"><i class="ph ph-heartbeat mr-1 text-[#8b3a3a]"></i> 系统健康巡检</div>
      <a href="<?= url('admin/settings', [], 'tab=security') ?>" class="text-xs text-[#8b3a3a] hover:underline font-hand">安全基线设置 →</a>
    </div>
    <div class="health-grid">
      <div class="health-item">
        <div class="health-item-head"><span>数据库体积</span><span class="tag tag-gray"><?= $health['driver'] === 'sqlite' ? 'SQLite' : 'MySQL' ?></span></div>
        <div class="health-item-val"><?= e(Storage::human((int) $health['db_bytes'])) ?></div>
        <div class="health-item-sub">模式：<?= e((string) $health['journal_mode']) ?><?php if ($health['driver'] === 'sqlite'): ?> · WAL <?= e(Storage::human((int) $health['wal_bytes'])) ?><?php endif; ?></div>
      </div>
      <div class="health-item">
        <div class="health-item-head"><span>OPcache 加速</span><span class="tag <?= $health['opcache_on'] ? 'tag-green' : 'tag-yellow' ?>"><?= $health['opcache_on'] ? '已启用' : '未启用' ?></span></div>
        <div class="health-item-val"><?= $health['opcache_on'] ? e($health['opcache_hit'] . '%') : '—' ?></div>
        <div class="health-item-sub"><?= $health['opcache_on'] ? ('已缓存 ' . (int) $health['opcache_num'] . ' 个脚本') : 'CLI 或未开启字节码缓存' ?></div>
      </div>
      <div class="health-item">
        <div class="health-item-head"><span>最近备份</span><span class="tag <?= $health['backup_at'] !== '' && $health['backup_msg'] === 'ok' ? ($health['backup_age_h'] !== null && $health['backup_age_h'] > 72 ? 'tag-yellow' : 'tag-green') : 'tag-red' ?>"><?= $health['backup_at'] === '' ? '从未' : ($health['backup_msg'] === 'ok' ? '正常' : '异常') ?></span></div>
        <div class="health-item-val"><?= $health['backup_at'] === '' ? '未备份' : ($health['backup_age_h'] === 0 ? '1 小时内' : ((int) $health['backup_age_h'] . ' 小时前')) ?></div>
        <div class="health-item-sub"><?= $health['backup_at'] !== '' ? e(Time::date($health['backup_at'], true)) : '建议立即在备份页执行一次备份' ?></div>
      </div>
    </div>
    <div class="health-baseline">
      <?php foreach ($health['baseline'] as $item): ?>
        <span class="tag <?= !empty($item['ok']) ? 'tag-green' : 'tag-yellow' ?>"><?= !empty($item['ok']) ? '✓' : '!' ?> <?= e($item['label']) ?>：<?= e($item['hint']) ?></span>
      <?php endforeach; ?>
    </div>
  </section>
  <?php endif; ?>
</main>
