<!-- Tab 2: 存储设置 -->
            <div class="tab-panel<?= $activeTab === 'storage' ? ' active' : '' ?>" id="tab-storage">
  <div class="sub-tab-bar">
    <button type="button" class="sub-tab-btn<?= $activeSub === 'business' ? ' active' : '' ?>" data-action="settings-switch-subtab" data-target="subtab-business"><i class="ph ph-folder-open mr-1"></i> 存放目录</button>
    <button type="button" class="sub-tab-btn<?= $activeSub === 'media' ? ' active' : '' ?>" data-action="settings-switch-subtab" data-target="subtab-media"><i class="ph ph-hard-drives mr-1"></i> 存储空间</button>
  </div>

  <!-- 子Tab 1: 存放目录（业务绑定） -->
  <div class="sub-tab-panel<?= $activeSub === 'business' ? ' active' : '' ?>" id="subtab-business">
    <div class="flex justify-between items-center mb-4 gap-3 flex-wrap">
      <div class="admin-section-title m-0 border-0 p-0">各业务存放目录 — 分别指定文章、相册、网盘与备份的位置</div>
      <button type="button" class="btn btn-outline btn-sm" data-action="settings-to-storage-space"><i class="ph ph-cloud-arrow-up"></i> 管理存储空间</button>
    </div>
    <form id="binding-form" data-dirty-hint="binding-dirty-hint" data-submit="settings-save-bindings">
    <?php
      $bizInfo = [
          'post'   => ['ph-pen-nib', '文章附件', '存放子目录', '按 年/月/日 归档', '文章插图与附件自动按日期归类；非公开/定时文章附件自动走私有隔离。', '/uploads/posts/2026/11/27/notes.pdf'],
          'album'  => ['ph-image', '相册照片', '存放子目录', '', '照片与缩略图存入“子目录 / 分类目录 / 相册目录”；私密/加密相册自动隔离保护。', '/uploads/albums/travel/2024-italy/photo1.jpg'],
          'drive'  => ['ph-hard-drives', '个人网盘', '存放子目录', '', '网盘文件存入“子目录 / 分类目录”；私有分类下的文件自动隔离保护。', '/uploads/drive/documents/report.pdf'],
          'backup' => ['ph-cloud-arrow-up', '站点备份', '存放子目录', '默认隔离', '数据库导出与本地附件打包；选用本机存储时统一隔离保存于 data/vault/，禁止外部直访。', 'data/vault/uploads/backup/suiyue-20261127-030000.json.gz'],
      ];
    ?>
    <?php foreach ($bizInfo as $biz => $info): ?>
      <?php $b = $bindings[$biz] ?? null; ?>
      <div class="admin-panel mb-6">
        <div class="flex justify-between items-center mb-4">
          <h4 class="font-serif font-bold text-lg flex items-center gap-2"><i class="ph <?= $info[0] ?> text-[#8b3a3a]"></i> <?= $info[1] ?></h4>
          <?php if ($info[3] !== ''): ?><span class="tag tag-green"><?= $info[3] ?></span><?php endif; ?>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div class="form-group"><label>目标存储空间</label>
            <select class="form-input" name="<?= $biz ?>_storage" id="storage-<?= $biz ?>-instance" data-change="settings-binding-storage" data-biz="<?= $biz ?>">
              <?php foreach ($storages as $st): ?>
                <?php $cur = $b && (int) $b['storage_id'] === (int) $st['id']; ?>
                <option value="<?= (int) $st['id'] ?>"<?= $cur ? ' selected' : '' ?><?= $st['status'] !== 'online' && !$cur ? ' disabled class="opt-disabled"' : '' ?>><?= e($st['name']) ?>（<?= e(Storage::TYPES[$st['type']] ?? '') ?><?= $st['status'] !== 'online' ? ' · ' . ($st['status'] === 'disabled' ? '已禁用' : '离线') : '' ?>）</option>
              <?php endforeach; ?>
            </select></div>
          <div class="form-group"><label><?= $info[2] ?></label>
            <div class="flex gap-2">
              <input type="text" class="form-input" name="<?= $biz ?>_root" id="storage-<?= $biz ?>-path" value="<?= e($b['root'] ?? '/') ?>" placeholder="默认 /，可点右侧「选目录」浏览">
              <button type="button" class="btn btn-outline" data-action="settings-open-path-browser" data-biz="<?= $biz ?>"><i class="ph ph-folder-open"></i> 选目录</button>
            </div></div>
        </div>
        <div class="text-sm text-[#5d5d5d] font-hand info-tip p-3 rounded">
          <p class="m-0"><i class="ph ph-info text-[#4a6b65] mr-1"></i> <?= $info[4] ?> 示例：<span class="path-badge"><?= $info[5] ?></span></p>
        </div>
      </div>
    <?php endforeach; ?>
    <p class="text-sm text-hint font-hand mb-4"><i class="ph ph-info text-[#4a6b65]"></i> 调整目录后仅对后续新上传文件生效，历史文件仍按原路径读取，不会丢失。</p>
    <div class="settings-save-bar">
      <div>
        <span class="settings-dirty-badge hidden" id="binding-dirty-hint"><i class="ph ph-warning-circle"></i> 有尚未保存的改动</span>
      </div>
      <button class="btn btn-primary" type="submit"><i class="ph ph-floppy-disk"></i> 保存存放目录</button>
    </div>
    </form>
  </div>

  <!-- 子Tab 2: 存储空间（本机 / OpenList / S3） -->
  <div class="sub-tab-panel<?= $activeSub === 'media' ? ' active' : '' ?>" id="subtab-media">
    <div class="flex justify-between items-center mb-4 gap-3 flex-wrap">
      <div class="admin-section-title m-0 border-0 p-0">已接入的存储空间（本机 / OpenList / S3）</div>
      <button type="button" class="btn btn-primary" data-action="settings-open-instance"><i class="ph ph-plus"></i> 接入新存储空间</button>
    </div>
    <div class="space-y-4 mb-8" id="instance-list">
      <?php if (!$storages): ?><div class="admin-panel text-center font-hand text-hint">还没有存储空间。</div><?php endif; ?>
      <?php foreach ($storages as $st): ?>
        <?php
          $status = $st['status'];
          $badge = ['online' => ['#4a6b65', 'ph-check-circle', '在线'], 'disabled' => ['var(--text-hint)', 'ph-pause-circle', '已禁用'], 'offline' => ['#c4493c', 'ph-x-circle', '离线']][$status] ?? ['var(--text-hint)', 'ph-question', $status];
          $cfg = Storage::publicConfig($st);
          $addr = $st['type'] === 'local' ? '网站所在服务器目录 ' . $st['root'] : ($st['type'] === 'openlist' ? ($cfg['url'] ?? '') : (($cfg['endpoint'] ?? '') . ' · ' . ($cfg['bucket'] ?? '')));
          $used = Storage::usedBy((int) $st['id']);
        ?>
        <div class="stat-card instance-card <?= $status === 'online' ? 'active' : 'disabled' ?>" data-id="<?= (int) $st['id'] ?>" data-status="<?= e($status) ?>"
             data-json="<?= e(json_encode(['id' => (int) $st['id'], 'type' => $st['type'], 'name' => $st['name'], 'root' => $st['root'], 'remark' => $st['remark']] + $cfg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) ?>">
          <div class="flex justify-between items-start mb-3 gap-3 flex-wrap">
            <div>
              <div class="flex items-center gap-2 mb-1 flex-wrap">
                <h4 class="font-serif font-bold text-lg<?= $status === 'offline' ? ' text-[#c4493c]' : '' ?>"><?= e($st['name']) ?><?= $status === 'offline' ? ' <i class="ph ph-warning-circle instance-warn-ico ml-1"></i>' : '' ?></h4>
                <span class="tag tag-gray"><?= e(Storage::TYPES[$st['type']] ?? $st['type']) ?></span>
                <span class="status-badge" style="background:<?= $badge[0] ?>;color:white"><i class="ph <?= $badge[1] ?>"></i> <?= $badge[2] ?></span>
              </div>
              <p class="text-sm text-[#5d5d5d] font-hand break-all"><?= e($addr) ?></p>
            </div>
            <div class="flex gap-2 flex-wrap">
              <button type="button" class="btn btn-outline btn-sm instance-test-btn" data-action="settings-test-conn" data-id="<?= (int) $st['id'] ?>"><i class="ph ph-arrows-clockwise"></i> <?= $status === 'offline' ? '重连' : '测试连接' ?></button>
              <button type="button" class="btn btn-outline btn-sm" data-action="settings-edit-instance" data-id="<?= (int) $st['id'] ?>"><i class="ph ph-pencil"></i> 编辑</button>
              <button type="button" class="btn btn-outline btn-sm" data-action="settings-toggle-instance" data-id="<?= (int) $st['id'] ?>" data-status="<?= $status ?>"><i class="ph ph-power"></i> <?= $status === 'disabled' ? '启用' : '停用' ?></button>
              <?php if (!$used): ?><button type="button" class="btn btn-danger btn-sm" data-action="settings-delete-instance" data-id="<?= (int) $st['id'] ?>"><i class="ph ph-trash"></i> 删除</button><?php endif; ?>
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div><span class="text-hint font-hand">默认目录：</span><span class="path-badge"><?= e($st['root']) ?></span></div>
            <div><span class="text-hint font-hand">已占用：</span><span><?= e(Storage::human(Storage::usage((int) $st['id']))) ?></span></div>
            <div><span class="text-hint font-hand">正在存放：</span><?php if ($used): foreach ($used as $u): ?><span class="tag tag-red"><?= e($u) ?></span> <?php endforeach; else: ?><span class="text-hint">暂未使用</span><?php endif; ?></div>
          </div>
          <?php if ($status !== 'online'): ?><p class="text-xs font-hand text-[#c4493c] mt-2 instance-status-note"><?= $status === 'disabled' ? '已停用：以前存的文件还能看，但新上传不能选这里' : '连接异常：以前的文件可能打不开，请检查账号或点「重连」' ?></p><?php endif; ?>
          <?php if ((string) $st['remark'] !== ''): ?><p class="text-xs font-hand text-hint mt-2">备注：<?= e($st['remark']) ?></p><?php endif; ?>
        </div>
      <?php endforeach; ?>
    </div>

    <div class="admin-panel">
      <h4 class="font-serif font-bold text-sm mb-3">存储小常识（放心不丢文件）</h4>
      <div class="text-sm text-[#5d5d5d] font-hand leading-relaxed space-y-2">
        <p><strong>文字和图片分开存：</strong>文章正文、标题、评论都留在网站自己的数据库里；照片、大文件和备份才放在你选好的存储空间里。</p>
        <p><strong>误删保护：</strong>在后台删除一篇文章或相册时，网盘/服务器里的原始照片文件会替你保留，不会连带着物理删除。</p>
        <p><strong>账号保密：</strong>填入的密钥、令牌都会加密保存在数据库里，再次点编辑时为了安全不会明文显示，留空就表示保持原密码。</p>
      </div>
    </div>
  </div>
</div>
