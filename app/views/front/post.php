<?php
/**
 * 日志详情
 * @var array      $post
 * @var array|null $cat
 * @var bool       $unlocked
 * @var string     $html
 * @var array      $toc
 * @var int        $words
 * @var int        $minutes
 * @var bool       $dropcap
 * @var array|null $prev
 * @var array|null $next
 */
$toc = $toc ?? [];
$words = (int) ($words ?? 0);
$minutes = (int) ($minutes ?? 0);
$dropcap = $dropcap ?? true;
$showToc = $unlocked && count($toc) >= 2;
View::start('after');
View::partial('post-lightbox');
View::partial('encrypt-modal');
View::end();
?>
<main id="main-content" class="flex-1 tex-paper p-6 md:p-12 shadow-[inset_15px_0_20px_-10px_rgba(0,0,0,0.1)] relative">
  <header class="post-header mb-10 border-b border-theme-line pb-6 relative">
    <div class="post-top-bar">
      <a href="<?= url('posts') ?>" class="back-link"><i class="ph ph-arrow-left"></i> 返回<?= e(module_name('posts')) ?></a>
      <div class="post-top-actions">
        <?php if ($unlocked): ?>
        <div class="article-font-ctrl" role="group" aria-label="正文字号调节">
          <button type="button" class="article-font-btn" data-action="article-font-dec" aria-label="减小正文字号" title="减小正文字号">A-</button>
          <span class="article-font-sep" aria-hidden="true"></span>
          <button type="button" class="article-font-btn" data-action="article-font-inc" aria-label="增大正文字号" title="增大正文字号">A+</button>
        </div>
        <?php endif; ?>
        <a href="<?= url('admin/post-edit', [], 'id=' . (int) $post['id']) ?>" class="admin-only post-admin-edit text-xs text-hint hover:text-theme-red transition-colors font-serif flex items-center gap-1"><i class="ph ph-pencil-simple"></i> 编辑</a>
      </div>
    </div>
    <?php
      $cnParts = explode(' ', Time::cn($post['published_at']), 2);
      $postDateText = $cnParts[0] ?? '';
      $postShichen = $cnParts[1] ?? '';
    ?>
    <h1 class="post-title text-3xl font-bold text-theme-ink mb-3 font-serif"><?= e($post['title']) ?></h1>
    <div class="post-meta-row flex items-center flex-wrap gap-6 text-sm text-hint font-hand">
      <span class="post-meta-main">
        <span class="post-meta-date flex items-center gap-1"><i class="ph ph-calendar-blank"></i> <span><?= e($postDateText) ?><?php if ($postShichen !== ''): ?><span class="post-meta-shichen"> <?= e($postShichen) ?></span><?php endif; ?></span></span>
        <?php if ($cat): ?>
          <a href="<?= url('posts.cat', ['slug' => $cat['slug']]) ?>" class="post-cat-link post-meta-cat flex items-center gap-1"><i class="ph ph-folder"></i> <?= e($cat['name']) ?></a>
        <?php else: ?>
          <span class="post-meta-cat flex items-center gap-1"><i class="ph ph-folder"></i> 未分类</span>
        <?php endif; ?>
        <span class="post-meta-views flex items-center gap-1"><i class="ph ph-eye"></i> <?= (int) $post['views'] ?> 阅</span>
        <?php if ($unlocked && $words > 0): ?><span class="post-meta-readtime flex items-center gap-1"><i class="ph ph-book-open-text"></i> 约 <?= number_format($words) ?> 字 · 阅读约 <?= $minutes ?> 分钟</span><?php endif; ?>
        <?php if ($post['visibility'] === 'password'): ?><span class="post-meta-flag flex items-center gap-1 text-theme-red"><i class="ph ph-lock-key"></i> 加密</span><?php endif; ?>
        <?php if ($post['visibility'] === 'private'): ?><span class="post-meta-flag flex items-center gap-1 text-theme-red"><i class="ph ph-eye-slash"></i> 仅自己可见</span><?php endif; ?>
        <?php if ($post['status'] === 'draft'): ?><span class="post-meta-flag tag tag-gray">草稿预览</span><?php endif; ?>
      </span>
      <?php if ((string) $post['weather'] !== '' || (string) $post['mood'] !== ''): ?>
      <span class="post-seals flex items-center gap-4 ml-auto">
        <?php if ((string) $post['weather'] !== ''): ?><span class="post-seal-item flex items-center gap-1 text-xs"><span class="article-seal article-seal-weather"><?= e($post['weather']) ?></span><span class="post-seal-label text-hint font-hand text-xs ml-1">天气</span></span><?php endif; ?>
        <?php if ((string) $post['mood'] !== ''): ?><span class="post-seal-item flex items-center gap-1 text-xs"><span class="article-seal article-seal-mood"><?= e($post['mood']) ?></span><span class="post-seal-label text-hint font-hand text-xs ml-1">心情</span></span><?php endif; ?>
      </span>
      <?php endif; ?>
    </div>
  </header>

  <?php if ($unlocked): ?>
    <div class="post-layout<?= $showToc ? ' has-toc' : '' ?>">
      <?php if ($showToc): ?>
      <aside class="article-toc-aside" id="article-toc" aria-label="章节目次">
        <button type="button" class="toc-head" id="article-toc-toggle" aria-expanded="true">
          <span><i class="ph ph-list-dashes"></i> 章节目次</span>
          <i class="ph ph-caret-down toc-caret"></i>
        </button>
        <ol class="toc-list">
          <?php foreach ($toc as $item): ?>
            <li class="toc-item toc-lv-<?= (int) $item['level'] ?>"><a href="#<?= e($item['id']) ?>" data-toc-id="<?= e($item['id']) ?>"><?= e($item['text']) ?></a></li>
          <?php endforeach; ?>
        </ol>
      </aside>
      <?php endif; ?>
      <article class="article-body mb-10"><?= $html ?><p class="article-end-mark" aria-hidden="true">— 终 —</p></article>
    </div>
    <?php $postTags = Post::parseTags((string) ($post['tags'] ?? '')); if ($postTags): ?>
      <div class="post-detail-tags">
        <span class="post-detail-tags-label"><i class="ph ph-tag text-[#8b3a3a]"></i> 文章标签：</span>
        <?php foreach ($postTags as $t): ?>
          <a href="<?= url('posts', [], 'tag=' . rawurlencode($t)) ?>" class="post-tag-chip"><i class="ph ph-tag"></i> <?= e($t) ?></a>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  <?php else: ?>
    <div class="locked-article text-center py-16 mb-16">
      <div class="hero-seal inline-flex mb-6">密</div>
      <p class="font-hand text-[#5d5d5d] mb-6">此篇已封缄，需凭口令启阅。</p>
      <button type="button" class="btn btn-primary" data-action="open-encrypt-modal" data-title="<?= e($post['title']) ?>" data-unlock-url="<?= e(url('post.unlock', ['id' => $post['id']])) ?>"><i class="ph ph-lock-key-open"></i> 输入口令</button>
    </div>
  <?php endif; ?>

  <?php if ($prev || $next): ?>
  <nav class="post-prev-next flex justify-between items-center font-serif text-sm mb-16 px-4 gap-4">
    <?php if ($prev): ?><a href="<?= url('post', ['id' => $prev['id']]) ?>" class="post-nav-link post-nav-prev flex flex-col items-start gap-1 no-underline"><span class="post-nav-label text-xs text-hint">← 前尘</span><span class="post-nav-title"><span class="post-nav-prefix">上一篇：</span><?= e($prev['title']) ?></span></a><?php else: ?><span class="post-nav-spacer" aria-hidden="true"></span><?php endif; ?>
    <?php if ($next): ?><a href="<?= url('post', ['id' => $next['id']]) ?>" class="post-nav-link post-nav-next flex flex-col items-end gap-1 no-underline"><span class="post-nav-label text-xs text-hint">后记 →</span><span class="post-nav-title"><span class="post-nav-prefix">下一篇：</span><?= e($next['title']) ?></span></a><?php endif; ?>
  </nav>
  <?php endif; ?>

  <?php if ($unlocked): ?>
  <?php View::partial('comments', ['type' => 'post', 'id' => (int) $post['id'], 'heading' => '书后留笺', 'placeholder' => '先生 / 女士若有感言，请在此挥毫...']); ?>
  <?php endif; ?>
</main>
