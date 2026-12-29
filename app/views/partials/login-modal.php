<?php
/** 印泥登录弹窗：用户名 + 密码（可选接入 Cloudflare Turnstile），服务器端验证 */
$turnstile = Auth::turnstileConfig();
?>
<div id="password-modal" class="modal-overlay hidden" role="dialog" aria-modal="true"><div class="modal-content modal-paper-bg">
  <h3 class="modal-title font-calli">加盖私印</h3><p class="modal-subtitle">请输入主人名号与印泥密码</p>
  <input id="login-username" type="text" class="modal-password-input modal-username-input" placeholder="名号（用户名）" autocomplete="username" maxlength="30">
  <input id="password-input" type="password" class="modal-password-input" placeholder="印泥（密码）" autocomplete="current-password">
  <div id="login-totp-wrap" class="login-totp-wrap hidden">
    <input id="login-totp-input" type="text" class="modal-password-input" placeholder="6 位动态验证码或恢复码" autocomplete="one-time-code" maxlength="12">
    <p id="login-totp-hint" class="login-totp-hint hidden"></p>
  </div>
  <?php if ($turnstile['active']): ?>
  <div class="login-turnstile-wrap">
    <div id="login-turnstile-widget" class="login-turnstile-box"></div>
    <p id="login-turnstile-hint" class="login-turnstile-hint hidden"></p>
  </div>
  <?php endif; ?>
  <div class="modal-actions"><button id="password-cancel" class="btn btn-outline">取消</button><button id="password-submit" class="btn btn-primary">盖印</button></div>
  <p class="modal-hint">如遗忘印泥密码，请联系站点管理员重置。</p>
</div></div>
