<?php
/**
 * 岁月长卷 · 单年区块（供首屏 SSR 与按年懒加载 JSON 接口共用）
 * @var int    $year
 * @var array  $days      [sortKey => [type, month, day, items, solar_date?, lunar_day?, lunar_month?]]
 * @var array  $stat      ['posts' => int, 'albums' => int]
 * @var string $today     Y-m-d
 */
$statParts = [];
if (($stat['posts'] ?? 0) > 0) {
    $statParts[] = (int) $stat['posts'] . ' 篇';
}
if (($stat['albums'] ?? 0) > 0) {
    $statParts[] = (int) $stat['albums'] . ' 册';
}
$statTxt = $statParts ? implode(' · ', $statParts) : '0 篇';
?>
<section class="year-block" id="year-<?= (int) $year ?>" data-year="<?= (int) $year ?>">
  <div class="year-marker">
    <div class="year-marker-inner">
      <span class="year-cn"><?= CnDate::year((int) $year) ?>年</span>
      <span class="year-ganzhi">· <?= CnDate::ganzhi((int) $year) ?></span>
      <span class="year-count">（<?= e($statTxt) ?>）</span>
    </div>
  </div>
  <div class="year-entries">
    <?php foreach ($days as $d): ?>
      <?php
        $isMonthOnly = ($d['type'] ?? 'dated') === 'month_only';
        $isToday = !$isMonthOnly && sprintf('%04d-%02d-%02d', (int) $year, (int) $d['month'], (int) $d['day']) === $today;
      ?>
      <div class="day-group<?= $isMonthOnly ? ' day-group-month-only' : '' ?><?= $isToday ? ' today' : '' ?>">
        <?php if ($isMonthOnly): ?>
          <div class="date-col">
            <span class="month-label month-only"><?= (int) $d['month'] ?>月</span>
          </div>
        <?php else: ?>
          <?php
            $solarStr = (string) ($d['solar_date'] ?? sprintf('%04d-%02d-%02d', (int) $year, (int) $d['month'], (int) $d['day']));
            $lunarDay = (string) ($d['lunar_day'] ?? CnDate::day((int) $d['day']));
            $lunarMon = (string) ($d['lunar_month'] ?? CnDate::month((int) $d['month']));
          ?>
          <div class="date-col" title="<?= e($solarStr) ?>">
            <span class="day-num"><?= e($lunarDay) ?></span>
            <span class="month-label"><?= e($lunarMon) ?></span>
          </div>
        <?php endif; ?>
        <div class="day-entries">
          <?php foreach ($d['items'] as $it): ?>
            <?php
              $isAlbum = ($it['_type'] ?? 'post') === 'album';
              $isPrivate = ($it['visibility'] ?? '') === 'private';
              $isEnc = ($it['visibility'] ?? '') === 'password';
              $itemUrl = $isAlbum ? url('album', $it) : url('post', ['id' => $it['id']]);
              $hasTime = !$isAlbum || !empty($it['_has_time']);
            ?>
            <div class="archive-item<?= $isAlbum ? ' archive-item-album' : ' archive-item-post' ?><?= $isPrivate ? ' entry-private' : '' ?>" data-kind="<?= $isAlbum ? 'album' : 'post' ?>">
              <span class="kind-tag <?= $isAlbum ? 'kind-album' : 'kind-post' ?>"><?= $isAlbum ? '【影】' : '【志】' ?></span>
              <a href="<?= e($itemUrl) ?>" class="entry-title" title="<?= e($it['title']) ?>"><?= e($it['title']) ?></a>
              <span class="entry-meta">
                <?php if ($isPrivate): ?><span class="private-tag"><i class="ph ph-eye-slash"></i> 私密</span><?php endif; ?>
                <?php if ($isEnc): ?><span class="private-tag"><i class="ph ph-lock-key"></i> 加密</span><?php endif; ?>
                <?php if ($hasTime): ?>
                  <span class="time-tag" title="<?= e(CnDate::shichenTitle((int) ($it['_hour'] ?? 0), (string) ($it['_time'] ?? ''))) ?>"><?= e(CnDate::shichen((int) ($it['_hour'] ?? 0))) ?></span>
                <?php endif; ?>
              </span>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
</section>
