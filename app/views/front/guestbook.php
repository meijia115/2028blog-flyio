<?php
/**
 * 访客留言（鸿雁传书）
 * @var array $thread  顶层留言（带 replies、floor）
 * @var int   $total
 * @var array $pager   page / pages
 */
$hostLines = array_values(array_filter(array_map('trim', explode("\n", (string) setting('host_message'))), 'strlen'));
?>
<main id="main-content" class="flex-1 tex-paper flex flex-col shadow-[inset_15px_0_20px_-10px_rgba(0,0,0,0.1)] relative">
  <span class="watermark watermark-tl" aria-hidden="true">客</span>
  <span class="watermark watermark-br" aria-hidden="true">语</span>
  <div class="flex-1 p-6 md:p-12 relative z-10">
  <header class="page-header"><div class="page-header-title"><h1><?= e(module_name('guestbook')) ?></h1><p><?= e(module_subtitle('guestbook')) ?></p></div><div class="page-header-seal"><span class="seal-bg-text">Letters</span><div class="seal-icon" style="transform:rotate(6deg)">笺</div></div></header>

  <?php if ($hostLines): ?>
  <div class="host-message"><div class="host-content"><?php foreach ($hostLines as $l): ?><p><?= e($l) ?></p><?php endforeach; ?></div><div class="host-signature">—— <?= e(setting('host_signature', '博主敬上')) ?></div></div>
  <?php endif; ?>

  <?php View::partial('comments', [
      'type'          => 'guestbook',
      'id'            => 0,
      'heading'       => '雁过留声',
      'listHeading'   => '鸿雁清册',
      'placeholder'   => '雁过留声，人过留名...',
      'thread'        => $thread,
      'total'         => (int) $total,
      'splitCards'    => true,
      'showWhisper'   => true,
      'showFloors'    => true,
      'emptyText'     => '信笺尚空，等你来写第一封。',
      'hostLabel'     => '以博主身份留言',
      'sectionClass'  => 'cmt-section-guestbook',
      'formClass'     => 'cmt-form-last',
      'textareaClass' => 'guestbook-textarea',
  ]); ?>
  </div>
  <?php View::partial('pagination', ['page' => $pager['page'], 'pages' => $pager['pages'], 'route' => 'guestbook', 'query' => []]); ?>
</main>
