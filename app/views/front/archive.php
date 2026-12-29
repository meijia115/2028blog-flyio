<?php
/**
 * 岁月长卷（日志 + 相册合编编年时间轴 · 首屏仅渲染最新年份 + 按年异步懒加载）
 * @var array  $yearKeys     全部年份（降序）
 * @var array  $yearStats    [年 => ['posts' => int, 'albums' => int]]
 * @var int    $firstYear
 * @var array  $firstDays
 * @var array  $firstStat
 * @var int    $totalPosts
 * @var int    $totalAlbums
 * @var string $today        站点时区的今天 Y-m-d
 */
$spanYears = count($yearKeys);
$totalAll = (int) $totalPosts + (int) $totalAlbums;
$firstLoaded = (int) (($firstStat['posts'] ?? 0) + ($firstStat['albums'] ?? 0));
$pendingYears = $spanYears > 1 ? array_slice($yearKeys, 1) : [];
$yearStatText = static function (array $st): string {
    $parts = [];
    if (($st['posts'] ?? 0) > 0) {
        $parts[] = (int) $st['posts'] . ' 篇';
    }
    if (($st['albums'] ?? 0) > 0) {
        $parts[] = (int) $st['albums'] . ' 册';
    }
    return $parts ? implode(' · ', $parts) : '0 篇';
};
?>
<main id="main-content" class="flex-1 tex-paper p-6 md:p-12 shadow-[inset_15px_0_20px_-10px_rgba(0,0,0,0.1)] relative">
  <span class="watermark watermark-tl" aria-hidden="true">岁</span>
  <span class="watermark watermark-br" aria-hidden="true">历</span>
  <header class="page-header relative z-10"><div class="page-header-title"><h1><?= e(module_name('archive')) ?></h1><p><?= e(module_subtitle('archive')) ?></p></div><div class="page-header-seal"><span class="seal-bg-text">Archive</span><div class="seal-icon" style="transform:rotate(-6deg)">年</div></div></header>

  <div class="filter-bar archive-bar relative z-10">
    <div class="archive-summary flex items-center gap-3 flex-wrap">
      <?php if ($totalAll > 0): ?>
        <span class="archive-stat-item">共 <strong><?= (int) $totalPosts ?></strong> 篇日志</span>
        <?php if ($totalAlbums > 0): ?>
          <span class="filter-separator">·</span>
          <span class="archive-stat-item"><strong><?= (int) $totalAlbums ?></strong> 册相册</span>
        <?php endif; ?>
        <span class="filter-separator">·</span>
        <span class="archive-stat-item">历经 <strong><?= $spanYears ?></strong> 载</span>
        <?php if ($totalAlbums > 0 && $totalPosts > 0): ?>
          <span class="archive-kind-filter" role="group" aria-label="类型筛选">
            <button type="button" class="index-link active" data-archive-kind="all">全部</button>
            <span class="filter-separator">/</span>
            <button type="button" class="index-link" data-archive-kind="post">志</button>
            <span class="filter-separator">/</span>
            <button type="button" class="index-link" data-archive-kind="album">影</button>
          </span>
        <?php endif; ?>
      <?php else: ?>
        <span class="archive-stat-item"><?= e(module_name('archive')) ?>尚空</span>
      <?php endif; ?>
    </div>
    <?php if ($spanYears > 1): ?>
      <div class="archive-year-jump">
        <span class="filter-label">岁次：</span>
        <div class="archive-dropdown" id="archive-dropdown">
          <button type="button" class="archive-dropdown-btn" id="archive-dropdown-btn" aria-haspopup="listbox" aria-expanded="false" aria-controls="archive-year-menu">
            <span id="archive-dropdown-label">直达年份…</span>
            <i class="ph ph-caret-down archive-dd-arrow" aria-hidden="true"></i>
          </button>
          <div class="archive-dropdown-menu" id="archive-year-menu" role="listbox" tabindex="-1">
            <?php foreach ($yearKeys as $yk): ?>
              <?php $statTxt = $yearStatText($yearStats[$yk] ?? []); ?>
              <button type="button" class="archive-dropdown-opt" role="option" aria-selected="false" data-year="<?= (int) $yk ?>" data-target="year-<?= (int) $yk ?>" data-label="<?= (int) $yk ?>年 · <?= e(CnDate::ganzhi((int) $yk)) ?>">
                <span class="dd-opt-year"><strong><?= (int) $yk ?></strong> <span class="dd-opt-gz">· <?= CnDate::ganzhi((int) $yk) ?></span></span>
                <span class="dd-opt-stat"><?= e($statTxt) ?></span>
              </button>
            <?php endforeach; ?>
          </div>
        </div>
      </div>
    <?php endif; ?>
  </div>

  <div class="timeline relative z-10" id="archive-timeline">
    <?php if ($firstYear <= 0 || !$firstDays): ?>
      <div class="empty-state font-hand text-hint py-16 text-center">长卷尚空。</div>
    <?php else: ?>
      <?php View::partial('archive-year', [
          'year'  => $firstYear,
          'days'  => $firstDays,
          'stat'  => $firstStat,
          'today' => $today,
      ]); ?>
    <?php endif; ?>
  </div>

  <?php if ($totalAll > 0): ?>
    <div id="archive-sentinel" class="archive-scroll-status relative z-10" role="status" aria-live="polite"
         data-loaded="<?= $firstLoaded ?>" data-total="<?= $totalAll ?>"
         data-year-url="<?= e(url('archive')) ?>"
         data-years="<?= e(implode(',', $pendingYears)) ?>">
      <?php if ($pendingYears): ?>
        <i class="ph ph-scroll"></i> <span>向下滚动继续展卷（已展 <?= $firstLoaded ?> / <?= $totalAll ?> 项）</span>
      <?php else: ?>
        <i class="ph ph-seal-check"></i> <span>已展至长卷尽头（共 <?= $totalAll ?> 项）</span>
      <?php endif; ?>
    </div>
  <?php endif; ?>
</main>
