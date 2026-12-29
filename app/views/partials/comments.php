<?php
/**
 * 通用评论 / 留言区（日志 / 相册 / 网盘 / 留言板共用）
 * @var string      $type          post / album / drive / guestbook
 * @var int         $id            目标 id（留言板为 0）
 * @var string      $heading       标题，如「书后留笺」/「雁过留声」
 * @var string      $placeholder   输入占位语
 * @var array|null  $thread        可选：已查询的留言树（留言板分页用）
 * @var int|null    $total         可选：总数
 * @var bool        $splitCards    可选：留言板拆分为表单卡 + 列表卡
 * @var string      $listHeading   可选：列表卡标题
 * @var bool        $showWhisper   可选：是否支持悄悄话
 * @var bool        $showFloors    可选：是否显示楼层号
 * @var string      $emptyText     可选：空态文案
 * @var string      $sectionClass  可选：外层附加 class
 * @var string      $formClass     可选：表单附加 class
 * @var string      $textareaClass 可选：输入框附加 class
 * @var string      $hostLabel     可选：管理员提示文案
 */
if (!isset($thread) || $thread === null || !isset($total) || $total === null) {
    list($thread, $total) = Comment::thread($type, $id);
}
$splitCards = !empty($splitCards);
$showWhisper = !empty($showWhisper);
$showFloors = !empty($showFloors);
$emptyText = (string) ($emptyText ?? '尚无留笺，来做第一个写信的人吧。');
$hostLabel = (string) ($hostLabel ?? '以博主身份留笺');
$sectionClass = trim((string) ($sectionClass ?? ''));
$formClass = trim((string) ($formClass ?? ''));
$textareaClass = trim((string) ($textareaClass ?? ''));
$listHeading = (string) ($listHeading ?? '鸿雁清册');
$guest = $_SESSION['guest'] ?? ['author' => '', 'email' => ''];
$spam = AntiSpam::issue();
$capId = 'cmt-cap-' . preg_replace('/[^a-z0-9]/i', '', $type) . '-' . (int) $id;

$renderForm = static function () use ($type, $id, $spam, $placeholder, $guest, $showWhisper, $formClass, $textareaClass, $hostLabel, $capId): void {
    ?>
  <form class="cmt-form<?= $formClass !== '' ? ' ' . e($formClass) : '' ?>" data-submit="submit-comment">
    <input type="hidden" name="target_type" value="<?= e($type) ?>">
    <input type="hidden" name="target_id" value="<?= (int) $id ?>">
    <input type="hidden" name="ts" value="<?= e($spam['ts']) ?>">
    <textarea rows="3" name="content" class="letter-paper<?= $textareaClass !== '' ? ' ' . e($textareaClass) : '' ?>" placeholder="<?= e($placeholder) ?>" aria-label="<?= e($placeholder) ?>" required maxlength="<?= Comment::MAX_LEN ?>"></textarea>
    <input type="text" name="website" class="cmt-trap" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="cmt-form-foot">
      <div class="cmt-fields">
        <?php if (is_admin()): ?>
          <span class="cmt-as-host font-hand"><i class="ph ph-seal-check"></i> <?= e($hostLabel) ?></span>
        <?php else: ?>
          <input type="text" name="author" class="cmt-field" placeholder="署名 *" aria-label="署名" required maxlength="20" value="<?= e($guest['author']) ?>">
          <input type="email" name="email" class="cmt-field cmt-field-wide" placeholder="邮箱（选填，保密）" aria-label="邮箱" maxlength="150" value="<?= e($guest['email']) ?>">
          <?php if ($spam['question'] !== ''): ?>
            <span class="cmt-captcha-wrap">
              <label for="<?= e($capId) ?>" class="cmt-captcha-label"><?= e($spam['question']) ?></label>
              <input type="text" id="<?= e($capId) ?>" name="captcha" class="cmt-field cmt-captcha-input" placeholder="答案" required inputmode="numeric" maxlength="3" autocomplete="off">
            </span>
          <?php endif; ?>
          <?php if ($showWhisper): ?>
            <label class="checkbox-wrapper cmt-whisper"><input type="checkbox" name="is_private" value="1"><span>悄悄话，仅博主可见</span></label>
          <?php endif; ?>
        <?php endif; ?>
      </div>
      <button type="submit" class="btn-post" title="投递信件" aria-label="投递信件"></button>
    </div>
  </form>
    <?php
};

$renderList = static function () use ($thread, $type, $id, $showFloors, $emptyText): void {
    ?>
  <div class="cmt-list">
    <?php if (!$thread): ?><p class="font-hand text-sm text-hint"><?= e($emptyText) ?></p><?php endif; ?>
    <?php foreach ($thread as $c): ?>
      <?php $see = Comment::canSee($c); $replies = $see ? ($c['replies'] ?? []) : []; ?>
      <div class="cmt-thread">
        <div class="cmt-item<?= !empty($c['is_admin']) ? ' cmt-item-host' : '' ?>" id="c<?= (int) $c['id'] ?>">
          <div class="cmt-avatar<?= !empty($c['is_admin']) ? ' cmt-avatar-host' : '' ?>"><?= e(!empty($c['is_admin']) ? '博' : Comment::avatar($c['author'])) ?></div>
          <div class="cmt-body">
            <div class="cmt-head">
              <span class="cmt-author"><?= e($c['author']) ?></span>
              <span class="cmt-time"><?= e(Comment::cnDate($c['created_at'])) ?><?php if ($showFloors && isset($c['floor'])): ?><span class="floor-tag">#<?= (int) $c['floor'] ?></span><?php endif; ?></span>
            </div>
            <?php if (!empty($c['is_private'])): ?>
              <div class="secret-message">
                <?php if ($see): ?><span class="secret-shown"><i class="ph ph-lock text-[#bfa57d]"></i> <?= nl2br(e($c['content'])) ?> <span class="secret-note">（<?= is_admin() ? '悄悄话 · 仅博主与留言者可见，其他访客无法查看' : '仅博主与您本人可见，其他访客无法查看' ?>）</span></span>
                <?php else: ?><span class="secret-locked"><i class="ph ph-lock"></i> 这是一条悄悄话，仅博主可见</span><?php endif; ?>
              </div>
            <?php else: ?>
              <p class="cmt-text"><?= nl2br(e($c['content'])) ?></p>
            <?php endif; ?>
            <?php if (is_admin() && empty($c['is_admin'])): ?>
              <div class="cmt-actions"><button type="button" class="cmt-reply-btn" data-action="toggle-reply"><i class="ph ph-arrow-bend-up-left"></i> 回信</button></div>
              <form class="cmt-reply-form hidden" data-submit="submit-reply">
                <input type="hidden" name="target_type" value="<?= e($type) ?>">
                <input type="hidden" name="target_id" value="<?= (int) $id ?>">
                <input type="hidden" name="parent_id" value="<?= (int) $c['id'] ?>">
                <textarea rows="3" name="content" class="letter-paper" placeholder="回复<?= e($c['author']) ?>..." aria-label="回复内容" maxlength="<?= Comment::MAX_LEN ?>"></textarea>
                <div class="text-right mt-2"><button type="submit" class="cmt-reply-submit">寄出回信</button></div>
              </form>
            <?php endif; ?>
          </div>
        </div>
        <?php if ($replies): ?>
          <div class="cmt-replies">
            <?php foreach ($replies as $r): ?>
              <div class="cmt-item cmt-item-reply<?= !empty($r['is_admin']) ? ' cmt-item-host' : '' ?>" id="c<?= (int) $r['id'] ?>">
                <div class="cmt-avatar<?= !empty($r['is_admin']) ? ' cmt-avatar-host' : '' ?>"><?= e(!empty($r['is_admin']) ? '博' : Comment::avatar($r['author'])) ?></div>
                <div class="cmt-body">
                  <div class="cmt-head"><span class="cmt-author"><?= e(!empty($r['is_admin']) ? '博主回复' : $r['author']) ?></span><span class="cmt-time"><?= e(Comment::cnDate($r['created_at'])) ?></span></div>
                  <p class="cmt-text"><?= nl2br(e($r['content'])) ?></p>
                </div>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    <?php endforeach; ?>
  </div>
    <?php
};
?>
<?php if ($splitCards): ?>
<section class="cmt-section<?= $sectionClass !== '' ? ' ' . e($sectionClass) : '' ?>">
  <span class="cmt-corner cmt-corner-tl" aria-hidden="true"></span><span class="cmt-corner cmt-corner-br" aria-hidden="true"></span>
  <h3 class="cmt-title"><i class="ph ph-scroll"></i> <?= e($heading) ?></h3>
  <?php $renderForm(); ?>
</section>
<section class="cmt-section cmt-section-guestlist">
  <span class="cmt-corner cmt-corner-tl" aria-hidden="true"></span><span class="cmt-corner cmt-corner-br" aria-hidden="true"></span>
  <h3 class="cmt-title"><i class="ph ph-envelope-open"></i> <?= e($listHeading) ?> <span class="cmt-count">（<?= (int) $total ?>）</span></h3>
  <?php $renderList(); ?>
</section>
<?php else: ?>
<section class="cmt-section<?= $sectionClass !== '' ? ' ' . e($sectionClass) : '' ?>" id="comments">
  <span class="cmt-corner cmt-corner-tl" aria-hidden="true"></span><span class="cmt-corner cmt-corner-br" aria-hidden="true"></span>
  <h3 class="cmt-title"><i class="ph ph-scroll"></i> <?= e($heading) ?> <span class="cmt-count">（<?= (int) $total ?>）</span></h3>
  <?php $renderForm(); ?>
  <?php $renderList(); ?>
</section>
<?php endif; ?>
