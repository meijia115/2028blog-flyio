<!-- Tab 4: 安全设置 -->
            <div class="tab-panel<?= $activeTab === 'security' ? ' active' : '' ?>" id="tab-security">
  <?php
    $ipMode = (string) ($s['ip_header_mode'] ?? 'direct');
    $ipModeNames = ['direct' => '直连默认', 'cloudflare' => 'Cloudflare', 'nginx' => 'Nginx 反代', 'xff' => '多级 XFF'];
    $ipSummary = $ipModeNames[$ipMode] ?? '直连默认';
    $tsCfg = Auth::turnstileConfig();
    $tsEnabled = $tsCfg['enabled'];
    $tsReady = $tsCfg['active'];
    $tsSecretSet = $tsCfg['secret_set'];
    $tsTagClass = $tsReady ? 'tag-green' : ($tsEnabled ? 'tag-yellow' : 'tag-gray');
    $tsTagText = $tsReady ? '已生效' : ($tsEnabled ? '未配齐密钥，暂未生效' : '未启用');
    $tsSummary = $tsReady ? '已生效' : ($tsEnabled ? '未配齐密钥' : '未启用');
  ?>
  <form id="security-settings-form" data-groups="turnstile,session" data-dirty-hint="security-dirty-hint" data-submit="settings-save">
  <input type="hidden" name="force" id="turnstile-force" value="">
  <div class="admin-panel mb-6">
    <h4 class="font-serif font-bold text-lg mb-4">会话与公开开关</h4>
    <div class="space-y-4">
      <div class="flex items-center justify-between gap-4">
        <div><div class="font-serif font-bold">记住登录状态</div><div class="text-sm text-hint font-hand">关闭浏览器后仍保持登录</div></div>
        <select class="form-input max-w-[150px]" name="remember_login">
          <option value="1"<?= $s['remember_login'] === '1' ? ' selected' : '' ?>>已启用</option>
          <option value="0"<?= $s['remember_login'] === '0' ? ' selected' : '' ?>>已禁用</option>
        </select>
      </div>
      <div class="flex items-center justify-between gap-4">
        <div><div class="font-serif font-bold">待办公开</div><div class="text-sm text-hint font-hand">访客能否查看「我的待办」（只能看，不能改）</div></div>
        <select class="form-input max-w-[150px]" name="todo_public">
          <option value="0"<?= $s['todo_public'] !== '1' ? ' selected' : '' ?>>仅自己</option>
          <option value="1"<?= $s['todo_public'] === '1' ? ' selected' : '' ?>>公开只读</option>
        </select>
      </div>
      <div class="flex items-center justify-between gap-4">
        <div><div class="font-serif font-bold">会话超时</div><div class="text-sm text-hint font-hand">超过这段时间无操作自动退出</div></div>
        <select class="form-input max-w-[150px]" name="session_days">
          <?php foreach (['3' => '3天', '7' => '7天', '30' => '30天', '0' => '永不'] as $v => $n): ?>
            <option value="<?= $v ?>"<?= $s['session_days'] === (string) $v ? ' selected' : '' ?>><?= $n ?></option>
          <?php endforeach; ?>
        </select>
      </div>
    </div>
  </div>

  <details class="sy-accordion mb-6" id="security-ip-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-shield-check"></i><span>访客真实 IP 与可信反向代理</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta" id="meta-security-ip"><?= e($ipSummary) ?></span>
        <span class="sy-accordion-dirty" title="有未保存改动"></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body space-y-4">
      <div class="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div class="font-serif font-bold">访客真实 IP 来源</div>
          <div class="text-sm text-hint font-hand">决定防爆破与留言限流读取哪种请求头，切勿乱开防伪造</div>
        </div>
        <select class="form-input max-w-[260px]" id="ip-header-mode" name="ip_header_mode">
          <option value="direct"<?= $ipMode === 'direct' ? ' selected' : '' ?>>直连服务器 / Nginx 已还原真实 IP（默认，防伪造）</option>
          <option value="cloudflare"<?= $ipMode === 'cloudflare' ? ' selected' : '' ?>>已接入 Cloudflare（仅信任 CF-Connecting-IP）</option>
          <option value="nginx"<?= $ipMode === 'nginx' ? ' selected' : '' ?>>Nginx 反向代理（仅信任 X-Real-IP / XFF）</option>
          <option value="xff"<?= $ipMode === 'xff' ? ' selected' : '' ?>>通用多级反代（仅信任 X-Forwarded-For）</option>
        </select>
      </div>
      <div class="form-group mb-0">
        <label for="trusted-proxies">可信反向代理 IP / CIDR 网段（选填）</label>
        <input type="text" class="form-input" id="trusted-proxies" name="trusted_proxies" value="<?= e((string) ($s['trusted_proxies'] ?? '')) ?>" placeholder="例如：103.21.244.0/22 或 *" maxlength="500">
        <p class="text-xs text-hint font-hand mt-2 mb-0">本机回环（<span class="path-badge">127.0.0.1</span> / <span class="path-badge">::1</span>）与常见内网代理网关已默认自动信任；若网站直接套了 Cloudflare 回源且未在 Nginx 还原真实 IP，选「已接入 Cloudflare」并在上方补充 Cloudflare 回源网段（见 <span class="path-badge">cloudflare.com/ips</span>）。</p>
      </div>
    </div>
  </details>

  <details class="sy-accordion mb-6" id="security-turnstile-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-robot"></i><span>登录人机验证（Cloudflare Turnstile）</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta" id="meta-security-turnstile"><?= e($tsSummary) ?></span>
        <span class="sy-accordion-dirty" title="有未保存改动"></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <div class="flex justify-between items-center mb-3 flex-wrap gap-3">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-serif font-bold text-sm text-[#2c2c2c]">当前状态</span>
          <span id="turnstile-status-tag" class="tag <?= $tsTagClass ?>"><?= $tsTagText ?></span>
        </div>
        <select class="form-input max-w-[150px]" name="turnstile_enabled" id="turnstile-enabled">
          <option value="0"<?= !$tsEnabled ? ' selected' : '' ?>>已禁用（默认）</option>
          <option value="1"<?= $tsEnabled ? ' selected' : '' ?>>已启用</option>
        </select>
      </div>
      <p class="text-sm text-hint font-hand mb-4">仅在设为「已启用」且 Site Key 与 Secret Key 均填写完整时生效；Secret Key 使用 AES-256-GCM 加密入库、留空表示保持原有密钥。</p>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="form-group mb-0">
          <label for="turnstile-site-key">Site Key（站点密钥）</label>
          <input type="text" class="form-input" id="turnstile-site-key" name="turnstile_site_key" value="<?= e((string) ($s['turnstile_site_key'] ?? '')) ?>" placeholder="例如 0x4AAAAAAA..." maxlength="200" autocomplete="off">
        </div>
        <div class="form-group mb-0">
          <label for="turnstile-secret-key">Secret Key（通信密钥）</label>
          <div class="secret-input-wrap">
            <input type="password" class="form-input" id="turnstile-secret-key" name="turnstile_secret_key" value="" placeholder="<?= $tsSecretSet ? '已加密保存，留空表示不修改' : '例如 0x4AAAAAAA...' ?>" maxlength="200" autocomplete="new-password">
            <button type="button" class="secret-eye-btn" data-action="settings-toggle-secret" aria-label="显示或隐藏密钥" title="显示/隐藏"><i class="ph ph-eye"></i></button>
          </div>
          <label class="check-inline text-xs font-hand text-hint mt-2<?= $tsSecretSet ? '' : ' hidden' ?>" id="turnstile-clear-wrap">
            <input type="checkbox" name="turnstile_secret_clear" id="turnstile-secret-clear" value="1"> 清空已保存的 Secret Key
          </label>
        </div>
      </div>
    </div>
  </details>

  <div class="settings-save-bar">
    <div>
      <span class="settings-dirty-badge hidden" id="security-dirty-hint"><i class="ph ph-warning-circle"></i> 有尚未保存的改动</span>
    </div>
    <button class="btn btn-primary" type="submit"><i class="ph ph-floppy-disk"></i> 保存安全设置</button>
  </div>
  </form>

  <details class="sy-accordion mt-6 mb-6" id="security-password-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-key"></i><span>修改管理员密码</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta">账号：<?= e($username) ?></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <div class="text-sm text-[#5d5d5d] font-hand mb-4">这是一个单用户博客系统，请妥善保管您的登录信息。修改密码后需要重新登录。</div>
      <form id="password-form" data-submit="settings-change-password" autocomplete="off">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="form-group"><label>用户名</label><input type="text" class="form-input input-readonly" value="<?= e($username) ?>" readonly></div>
          <div class="form-group"><label for="security-current-pwd">当前密码</label><input type="password" class="form-input" id="security-current-pwd" placeholder="输入当前密码" autocomplete="current-password"></div>
          <div class="form-group"><label for="security-new-pwd">新密码</label><input type="password" class="form-input" id="security-new-pwd" placeholder="至少 8 位" autocomplete="new-password"></div>
          <div class="form-group"><label for="security-confirm-pwd">确认新密码</label><input type="password" class="form-input" id="security-confirm-pwd" placeholder="再次输入新密码" autocomplete="new-password"></div>
        </div>
        <button type="submit" class="btn btn-danger mt-4" id="change-password-btn"><i class="ph ph-key"></i> 修改密码</button>
      </form>
    </div>
  </details>

  <?php
    $totpOn = !empty($totp['enabled']);
    $recoveryLeft = (int) ($totp['recovery_count'] ?? 0);
    $sessList = is_array($sessions ?? null) ? $sessions : [];
  ?>
  <details class="sy-accordion mb-6" id="security-totp-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-shield-star"></i><span>双因素认证（TOTP 2FA）</span></span>
      <span class="sy-accordion-side">
        <span class="tag <?= $totpOn ? 'tag-green' : 'tag-gray' ?>" id="totp-status-badge"><?= $totpOn ? '已启用' : '未启用' ?></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <p class="text-sm text-hint font-hand mb-3">基于 RFC 6238 标准，零外部依赖本地生成二维码，兼容 Google Authenticator、1Password、Bitwarden 等验证器应用，并配备 8 组一次性恢复码。</p>

      <?php if (!$totpOn): ?>
        <div id="totp-disabled-panel">
          <button type="button" class="btn btn-primary" data-action="settings-totp-setup" id="totp-setup-btn"><i class="ph ph-qr-code"></i> 生成绑定二维码</button>
          <div id="totp-setup-box" class="totp-setup-box hidden">
            <div class="totp-qr-frame"><img id="totp-qr-img" src="" alt="TOTP 绑定二维码" width="168" height="168" decoding="async"></div>
            <div class="flex-1 min-w-[220px] space-y-3">
              <div>
                <div class="text-xs text-hint font-hand mb-1">无法扫码时可手动录入密钥：</div>
                <code id="totp-secret-text" class="path-badge break-all"></code>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div class="form-group mb-0"><label for="totp-enable-pwd">当前密码</label><input type="password" class="form-input" id="totp-enable-pwd" autocomplete="current-password" placeholder="验证身份"></div>
                <div class="form-group mb-0"><label for="totp-enable-code">6 位动态码</label><input type="text" class="form-input" id="totp-enable-code" inputmode="numeric" maxlength="6" placeholder="如 123456"></div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-action="settings-totp-enable"><i class="ph ph-check"></i> 确认启用 2FA</button>
            </div>
          </div>
        </div>
      <?php else: ?>
        <div id="totp-enabled-panel" class="space-y-4">
          <div class="flex items-center gap-2 flex-wrap text-sm font-hand">
            <span class="tag tag-green">已保护账号</span>
            <span class="text-hint">当前剩余可用恢复码：<strong id="totp-recovery-count"><?= $recoveryLeft ?></strong> / 8</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-[520px]">
            <div class="form-group mb-0"><label for="totp-manage-pwd">当前密码</label><input type="password" class="form-input" id="totp-manage-pwd" autocomplete="current-password" placeholder="管理 2FA 需确认密码"></div>
            <div class="form-group mb-0"><label for="totp-manage-code">6 位动态码 / 恢复码</label><input type="text" class="form-input" id="totp-manage-code" maxlength="12" placeholder="动态码或恢复码"></div>
          </div>
          <div class="flex gap-2 flex-wrap">
            <button type="button" class="btn btn-outline btn-sm" data-action="settings-totp-recovery"><i class="ph ph-arrows-clockwise"></i> 重新生成 8 组恢复码</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="settings-totp-disable"><i class="ph ph-shield-slash"></i> 关闭双因素认证</button>
          </div>
        </div>
      <?php endif; ?>

      <div id="totp-recovery-box" class="hidden mt-4 p-4 border border-dashed border-[#dcd3b2] rounded">
        <div class="font-serif font-bold text-sm text-[#c4493c] mb-1">请立即离线保存这 8 组一次性恢复码（关闭页面后不再显示）：</div>
        <div id="totp-recovery-grid" class="totp-recovery-grid"></div>
      </div>
    </div>
  </details>

  <details class="sy-accordion mb-6" id="security-sessions-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-devices"></i><span>活跃登录会话</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta"><?= count($sessList) ?> 个终端</span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <div class="flex items-center justify-between gap-2 flex-wrap mb-3">
        <p class="text-xs text-hint font-hand m-0">若发现陌生 IP 或设备，可立即撤销对应会话强制其下线。</p>
        <?php if (count($sessList) > 1): ?>
          <button type="button" class="btn btn-outline btn-sm" data-action="settings-session-revoke-others"><i class="ph ph-sign-out"></i> 下线其他全部终端</button>
        <?php endif; ?>
      </div>
      <div class="overflow-x-auto">
        <table class="admin-table">
          <thead><tr><th>IP 地址</th><th>客户端</th><th>最近活跃</th><th>操作</th></tr></thead>
          <tbody>
          <?php if (!$sessList): ?>
            <tr><td colspan="4" class="text-center text-hint font-hand py-4">暂无记录（重新登录后自动记录当前会话）</td></tr>
          <?php else: ?>
            <?php foreach ($sessList as $sr): ?>
              <tr class="<?= !empty($sr['is_current']) ? 'session-row-current' : '' ?>">
                <td class="whitespace-nowrap font-serif"><?= e((string) ($sr['ip'] ?: '—')) ?><?php if (!empty($sr['is_current'])): ?> <span class="tag tag-green ml-1">当前</span><?php endif; ?></td>
                <td class="text-xs text-hint font-hand" style="max-width:340px;word-break:break-all;"><?= e(mb_substr((string) ($sr['ua'] ?: '未知客户端'), 0, 120)) ?></td>
                <td class="whitespace-nowrap text-xs text-hint"><?= e(Time::date((string) ($sr['last_seen_at'] ?? ''), true)) ?></td>
                <td class="whitespace-nowrap">
                  <?php if (!empty($sr['is_current'])): ?>
                    <span class="text-xs text-hint font-hand">本机</span>
                  <?php else: ?>
                    <button type="button" class="btn btn-danger btn-sm" data-action="settings-session-revoke" data-id="<?= (int) $sr['id'] ?>">下线</button>
                  <?php endif; ?>
                </td>
              </tr>
            <?php endforeach; ?>
          <?php endif; ?>
          </tbody>
        </table>
      </div>
    </div>
  </details>
</div>
