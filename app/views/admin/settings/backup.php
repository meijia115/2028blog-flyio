<!-- Tab 5: 备份还原 -->
<?php
  $bk = $bindings['backup'] ?? null;
  $bkStore = null;
  foreach ($storages as $st) {
      if ($bk && (int) $st['id'] === (int) $bk['storage_id']) {
          $bkStore = $st;
          break;
      }
  }
  $bkReady = $bkStore && ($bkStore['status'] ?? '') === 'online';
  $bkFail = ($s['backup_last_at'] !== '' && $s['backup_last_msg'] !== 'ok');
  $bkNeedsWarn = !$bkReady || $bkFail;
  $bkPathDisplay = $s['backup_remote_path'] !== '' ? $s['backup_remote_path'] : ($bk['root'] ?? '/backup/');
  $bkStoreLabel = $bkStore
      ? ($bkStore['name'] . ($bkStore['status'] === 'online' ? '' : ($bkStore['status'] === 'disabled' ? '（已停用）' : '（离线）')))
      : '未配置';
  $bkFreqNames = ['daily' => '每天', 'weekly' => '每周一', 'monthly' => '每月1日', 'manual' => '仅手动'];
  $bkEnabled = ($s['backup_enabled'] ?? '0') === '1';
  $bkFreqLabel = $bkFreqNames[$s['backup_frequency']] ?? (string) $s['backup_frequency'];
  $bkPolicySummary = $bkEnabled
      ? ('已启用 · ' . $bkFreqLabel . ($s['backup_frequency'] === 'manual' ? '' : ' ' . $s['backup_time']))
      : '已停用';
?>
<div class="tab-panel<?= $activeTab === 'backup' ? ' active' : '' ?>" id="tab-backup">
  <div class="admin-panel mb-6">
    <div class="flex justify-between items-center mb-4 flex-wrap gap-3">
      <div class="flex items-center gap-2 flex-wrap">
        <h4 class="font-serif font-bold text-lg flex items-center gap-2 m-0"><i class="ph ph-list-bullets text-[#8b3a3a]"></i> 远程备份列表</h4>
        <?php if ($s['backup_last_at'] !== ''): ?>
          <?php if ($s['backup_last_msg'] === 'ok'): ?>
            <span class="tag tag-green">上次备份：<?= e(Time::date($s['backup_last_at'], true)) ?> · 成功</span>
          <?php else: ?>
            <span class="tag tag-red" title="<?= e($s['backup_last_msg']) ?>">上次备份：<?= e(Time::date($s['backup_last_at'], true)) ?> · 失败</span>
          <?php endif; ?>
        <?php else: ?>
          <span class="tag tag-gray">尚未备份</span>
        <?php endif; ?>
        <span class="tag <?= $bkEnabled ? 'tag-green' : 'tag-gray' ?>">自动备份：<?= $bkEnabled ? e($bkFreqLabel . ($s['backup_frequency'] === 'manual' ? '' : ' ' . $s['backup_time'])) : '已停用' ?></span>
        <span class="tag tag-gray">保留上限 <?= e($s['backup_keep']) ?> 份</span>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <button class="btn btn-primary btn-sm" type="button" data-action="settings-run-backup"><i class="ph ph-cloud-arrow-up"></i> 立即备份</button>
        <button type="button" class="btn btn-outline btn-sm" data-action="settings-reload-tab" data-tab="backup"><i class="ph ph-arrows-clockwise"></i> 刷新</button>
      </div>
    </div>
    <div class="overflow-x-auto backup-table-scroll">
      <table class="admin-table backup-table">
        <thead><tr><th>备份文件</th><th>时间</th><th>大小</th><th>方式</th><th>操作</th></tr></thead>
        <tbody>
        <?php if (!$backups): ?><tr><td colspan="5" class="text-center font-hand text-hint py-6">还没有备份。</td></tr><?php endif; ?>
        <?php foreach ($backups as $b): ?>
          <?php $isFailRow = $b['status'] === 'fail'; $fileLabel = (string) $b['file']; ?>
          <tr<?= $isFailRow ? ' class="backup-row-fail"' : '' ?>>
            <td class="font-hand break-all">
              <?php if ($isFailRow): ?>
                <div class="backup-fail-title"><i class="ph ph-warning-circle"></i> <?= ($fileLabel !== '' && $fileLabel !== '（失败）' && $fileLabel !== '(失败)') ? e($fileLabel) : '自动备份任务未完成' ?></div>
                <?php if ((string) $b['message'] !== ''): ?><div class="text-xs text-[#c4493c] mt-1"><?= e($b['message']) ?></div><?php endif; ?>
              <?php else: ?>
                <div><?= e($fileLabel) ?></div>
                <?php if ((string) $b['message'] !== ''): ?><div class="text-xs text-hint mt-1"><?= e($b['message']) ?></div><?php endif; ?>
              <?php endif; ?>
            </td>
            <td class="whitespace-nowrap"><?= e(Time::date($b['created_at'], true)) ?></td>
            <td class="whitespace-nowrap"><?= $b['status'] === 'ok' ? e(Storage::human((int) $b['size'])) : '—' ?></td>
            <td><?php if ($isFailRow): ?><span class="tag tag-red">失败</span><?php elseif ($b['type'] === 'auto'): ?><span class="tag tag-green">自动</span><?php elseif ($b['type'] === 'before-restore'): ?><span class="tag tag-gray">还原前</span><?php else: ?><span class="tag tag-yellow">手动</span><?php endif; ?></td>
            <td class="admin-actions-cell">
              <?php if ($isFailRow): ?>
                <button type="button" class="btn btn-outline btn-sm" data-action="settings-jump-backup-storage"><i class="ph ph-wrench"></i> 去配置</button>
              <?php elseif ($b['status'] === 'ok' && substr($fileLabel, -8) === '.json.gz'): ?><button type="button" class="btn btn-outline btn-sm" data-action="settings-restore-backup" data-id="<?= (int) $b['id'] ?>" data-file="<?= e($b['file']) ?>"><i class="ph ph-clock-counter-clockwise"></i> 还原</button>
              <?php elseif ($b['status'] === 'ok' && substr($fileLabel, -4) === '.zip'): ?><button type="button" class="btn btn-outline btn-sm" data-action="settings-restore-backup" data-id="<?= (int) $b['id'] ?>" data-file="<?= e($b['file']) ?>"><i class="ph ph-clock-counter-clockwise"></i> 还原附件</button><?php endif; ?>
              <?php if ($b['status'] === 'ok'): ?><a class="btn btn-outline btn-sm" href="<?= url('backup.download', ['id' => $b['id']]) ?>" title="下载"><i class="ph ph-download-simple"></i></a><?php endif; ?>
              <button type="button" class="btn btn-danger btn-sm" data-action="settings-delete-backup" data-id="<?= (int) $b['id'] ?>" title="删除"><i class="ph ph-trash"></i></button>
            </td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>

  <form id="backup-form" data-dirty-hint="backup-dirty-hint" data-submit="settings-save-backup">
  <details class="sy-accordion mb-6" id="backup-policy-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-clock-clockwise"></i><span>自动备份策略与范围设置</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta" id="meta-backup-policy"><?= e($bkPolicySummary) ?></span>
        <span class="sy-accordion-dirty" title="有未保存改动"></span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <div class="flex justify-between items-center mb-4 flex-wrap gap-3">
        <span class="font-serif font-bold text-sm text-[#2c2c2c]">定时自动备份开关</span>
        <select class="form-input max-w-[150px]" name="backup_enabled" id="backup-enabled"><option value="1"<?= $bkEnabled ? ' selected' : '' ?>>已启用</option><option value="0"<?= !$bkEnabled ? ' selected' : '' ?>>已停用</option></select>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <div class="form-group"><label>备份频率</label>
          <select class="form-input" name="backup_frequency" id="backup-frequency" data-change="settings-backup-preview">
            <?php foreach (['daily' => '每天', 'weekly' => '每周（周一）', 'monthly' => '每月（1 日）', 'manual' => '仅手动'] as $v => $n): ?><option value="<?= $v ?>"<?= $s['backup_frequency'] === $v ? ' selected' : '' ?>><?= $n ?></option><?php endforeach; ?>
          </select></div>
        <div class="form-group"><label>执行时间</label><input type="time" class="form-input" name="backup_time" id="backup-time" value="<?= e($s['backup_time']) ?>" data-change="settings-backup-preview"></div>
        <div class="form-group"><label>保留份数</label><input type="number" class="form-input" name="backup_keep" id="backup-keep" value="<?= e($s['backup_keep']) ?>" min="1" max="365" data-change="settings-backup-preview"></div>
      </div>
      <div class="form-group mb-4">
        <label>远程备份路径（留空则使用「备份存储」的根目录）</label>
        <div class="flex gap-2">
          <input type="text" class="form-input" name="backup_remote_path" id="backup-remote-path" value="<?= e($s['backup_remote_path']) ?>" placeholder="留空则默认 <?= e($bindings['backup']['root'] ?? '/') ?>">
          <button type="button" class="btn btn-outline" data-action="settings-open-path-browser" data-biz="backup-remote"><i class="ph ph-folder-open"></i> 浏览</button>
        </div>
      </div>
      <div class="form-group mb-4">
        <label>备份内容</label>
        <div class="backup-content-grid">
          <label class="backup-check-opt"><input type="checkbox" checked disabled><span>文章、相册、评论等全部数据（必选）</span></label>
          <label class="backup-check-opt"><input type="checkbox" name="backup_with_config" value="1"<?= $s['backup_with_config'] === '1' ? ' checked' : '' ?>><span>存储实例与全部加密密钥配置<strong class="text-[#c4493c]">（高危警示）</strong></span></label>
          <label class="backup-check-opt"><input type="checkbox" name="backup_with_local" value="1"<?= $s['backup_with_local'] === '1' ? ' checked' : '' ?>><span>本机 uploads/ 附件文件</span></label>
        </div>
        <p class="text-xs font-hand text-[#c4493c] mt-2 mb-0" role="alert"><i class="ph ph-warning-circle"></i> 安全警示：勾选「存储实例与全部加密密钥配置」会将密钥配置与数据库一同上传至远程备份存储，削弱 <code>Secret.php</code> 库密分离保护。若远程存储泄露，备份中的密文配置可能被一并读取；如非搬家迁移，建议仅本地妥善保存或取消勾选。</p>
      </div>
      <div class="backup-dest-bar<?= $bkNeedsWarn ? ' is-warn' : '' ?>">
        <div class="backup-dest-main">
          <i class="ph <?= $bkNeedsWarn ? 'ph-warning-circle' : 'ph-hard-drives' ?>"></i>
          <span><?= $bkReady ? '备份将存入：' : '备份存储未就绪：' ?></span>
          <span class="path-badge"><?= e($bkStoreLabel . ' · ' . $bkPathDisplay) ?></span>
          <?php if ($bkReady && $bkFail): ?>
            <span class="backup-dest-note">上次自动备份失败，请检查存储连通性或空间配置</span>
          <?php elseif (!$bkReady): ?>
            <span class="backup-dest-note">请先绑定一个在线存储空间，否则自动/立即备份都会失败</span>
          <?php endif; ?>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-action="settings-jump-backup-storage">
          <i class="ph ph-sliders-horizontal"></i> <?= $bkReady ? '更换存储空间' : '前往「存储设置 → 存放目录」绑定' ?>
        </button>
      </div>
      <div class="backup-info-box">
        <div class="backup-preview-line">
          <i class="ph ph-info text-[#4a6b65]"></i>
          <span id="backup-preview"></span>
        </div>
        <?php if ($s['backup_cron_key'] !== ''): ?>
        <div class="backup-cron-row">
          <span class="backup-cron-label">计划任务 URL（宝塔 / 主机每小时访问一次）：</span>
          <span class="path-badge break-all" id="cron-url"><?= e((Request::isHttps() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '') . url('cron.backup', [], 'key=' . $s['backup_cron_key'])) ?></span>
          <button type="button" class="btn btn-outline btn-sm" data-action="copy-text" data-target="cron-url" data-msg="已复制" title="复制触发网址"><i class="ph ph-copy"></i> 复制</button>
        </div>
        <?php endif; ?>
        <details class="backup-principle-details">
          <summary><i class="ph ph-caret-right backup-details-caret"></i> 查看备份原理、跨库格式与密钥迁移说明</summary>
          <div class="backup-principle-body">
            <p>备份为通用格式（<span class="path-badge">.json.gz</span>），MySQL 与 SQLite 之间可以互相还原；勾选「存储实例与全部加密密钥配置」后，搬家或重装时系统会在还原过程中自动完成密文重新加密迁移，无需手工重填存储、邮件、Turnstile 或 AI 密钥。</p>
            <p>勾选「本机 uploads/ 附件文件」会同步打包 <span class="path-badge">-uploads.zip</span> 附件压缩包（含密钥信息，请妥善保管备份包）。为避免拖慢访客访问，自动备份仅通过上方专用网址触发，也可随时点击「立即备份」。</p>
          </div>
        </details>
      </div>
      <div class="backup-card-foot">
        <div>
          <span class="settings-dirty-badge hidden" id="backup-dirty-hint"><i class="ph ph-warning-circle"></i> 有尚未保存的改动</span>
        </div>
        <div class="flex gap-2 flex-wrap">
          <button class="btn btn-primary" type="submit"><i class="ph ph-floppy-disk"></i> 保存备份设置</button>
          <button class="btn btn-outline" type="button" data-action="settings-run-backup"><i class="ph ph-cloud-arrow-up"></i> 立即备份</button>
        </div>
      </div>
    </div>
  </details>
  </form>

  <details class="sy-accordion danger-zone mb-6" id="backup-restore-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-upload-simple"></i><span>从本地文件还原</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta">高危操作</span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <p class="text-sm text-[#5d5d5d] font-hand mb-3">支持上传数据库备份（<span class="path-badge">.json.gz</span>）或本机附件备份（<span class="path-badge">-uploads.zip</span>）。<strong class="text-[#8b3a3a]">还原数据库会覆盖当前全部数据并需重新登录；还原附件会覆盖同名本机文件</strong>（搬家建议先还原数据库，再还原附件）。</p>
      <div class="restore-picker-row">
        <input type="file" id="restore-file" accept=".gz,.zip" class="hidden" data-change="settings-restore-file">
        <button type="button" class="btn btn-outline" data-action="click-target" data-target="restore-file"><i class="ph ph-folder-open"></i> 选择备份文件</button>
        <span class="restore-file-name" id="restore-file-name">未选择文件（支持 .json.gz / .zip）</span>
        <button type="button" class="btn btn-danger" data-action="settings-restore-from-file"><i class="ph ph-clock-counter-clockwise"></i> 上传并还原</button>
      </div>
      <label class="check-inline text-xs font-hand text-hint mt-3"><input type="checkbox" id="restore-force"> 不备份当前数据，直接还原（只在备份存储不可用时勾选）</label>
      <details class="backup-legacy-details mt-3">
        <summary><i class="ph ph-caret-right backup-details-caret"></i> 仅兼容旧版备份：若还原早期版本备份且更换过 config.php，可点此填写源站 app_key</summary>
        <div class="mt-2 max-w-[460px]">
          <input type="text" class="form-input" id="restore-old-key" placeholder="留空自动使用新版备份内置迁移凭证" autocomplete="off">
        </div>
      </details>
    </div>
  </details>

  <details class="sy-accordion mb-6" id="backup-export-details">
    <summary class="sy-accordion-head">
      <span class="sy-accordion-title"><i class="ph ph-export"></i><span>长线数据便携 · 导出全部文章为 Markdown</span></span>
      <span class="sy-accordion-side">
        <span class="sy-accordion-meta">ZIP 导出</span>
        <i class="ph ph-caret-right sy-accordion-caret"></i>
      </span>
    </summary>
    <div class="sy-accordion-body">
      <div class="backup-export-row">
        <div class="backup-export-info">
          <p class="text-sm text-[#5d5d5d] font-hand m-0">按 <span class="path-badge">YYYY/YYYY-MM-DD-标题.md</span> 导出全部日志与草稿，附带标准 YAML FrontMatter（标题、日期、分类、标签、天气、心情、可见性）打包为 ZIP 下载，便于长期归档或迁移到本地笔记软件。</p>
        </div>
        <button type="button" class="btn btn-outline shrink-0" data-action="settings-export-md"><i class="ph ph-file-arrow-down"></i> 导出全部文章为 Markdown</button>
      </div>
    </div>
  </details>
</div>
