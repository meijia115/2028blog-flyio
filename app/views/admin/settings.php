<?php
/**
 * 系统设置
 * 全部设置均已接入
 * @var array  $s 全部设置
 * @var array  $storages
 * @var array  $bindings
 * @var array  $backups
 * @var string $username
 * @var string $tab
 * @var string $sub
 */
$activeTab = in_array((string) ($tab ?? 'basic'), ['basic', 'storage', 'ai', 'security', 'backup'], true) ? (string) $tab : 'basic';
$activeSub = in_array((string) ($sub ?? 'business'), ['business', 'media'], true) ? (string) $sub : 'business';
?>
<?php View::start('after'); ?>
<!-- 实例编辑/新增 弹窗 -->
<div class="modal-overlay" id="instance-modal" role="dialog" aria-modal="true">
  <div class="modal-content max-w-[680px]">
    <div class="modal-head">
      <h3 id="instance-modal-title">添加存储实例</h3>
      <button type="button" class="btn btn-outline btn-sm" data-action="settings-close-instance"><i class="ph ph-x"></i></button>
    </div>
    <form id="instance-form" data-submit="noop" autocomplete="off">
      <input type="hidden" name="id">
      <div class="space-y-4">
        <div class="form-group"><label>存储类型</label>
          <select class="form-input" name="type" data-change="settings-instance-type">
            <option value="local">本机存储（网站所在服务器）</option>
            <option value="openlist">OpenList / AList</option>
            <option value="s3">S3 兼容（Cloudflare R2 / 阿里云 OSS / 腾讯云 COS / MinIO …）</option>
          </select></div>
        <div class="form-group"><label>实例名称</label><input type="text" class="form-input" name="name" placeholder="如：主力存储" maxlength="30"></div>

        <div data-type="local" class="type-fields text-sm font-hand text-[#5d5d5d] info-tip p-3 rounded">
          公开文件存放在网站目录（建议根目录 <span class="path-badge">/uploads/</span>，已禁止执行脚本）；私有/加密文件与站点备份自动隔离至 <span class="path-badge">data/vault/</span> 并由后台鉴权输出。
        </div>

        <div data-type="openlist" class="type-fields space-y-4 hidden">
          <div class="form-group"><label>网盘访问网址（OpenList 地址）</label><input type="text" class="form-input" name="url" placeholder="https://pan.example.com（末尾不要带 /api）"></div>
          <div class="form-group"><label>访问令牌 Token（推荐）</label><input type="password" class="form-input" name="token" placeholder="OpenList 后台「设置 → 其他 → 令牌」里复制" autocomplete="new-password"></div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="form-group"><label>或：登录账号</label><input type="text" class="form-input" name="username" placeholder="不填令牌时使用"></div>
            <div class="form-group"><label>登录密码</label><input type="password" class="form-input" name="password" autocomplete="new-password"></div>
          </div>
          <p class="text-xs text-hint font-hand">建议在 OpenList 里专门新建一个只看博客目录的账号；链接有效期可在 OpenList 后台「签名有效期」里设置。</p>
        </div>

        <div data-type="s3" class="type-fields space-y-4 hidden">
          <div class="form-group"><label>云服务商（选了会帮你自动填好默认地址并提示去哪找密钥）</label>
            <select class="form-input" id="s3-preset" data-change="settings-s3-preset">
              <option value="">— 选择你用的云存储 —</option>
              <option value="r2">Cloudflare R2（推荐 · 免下行流量费）</option>
              <option value="oss">阿里云 OSS</option>
              <option value="cos">腾讯云 COS</option>
              <option value="kodo">七牛云 Kodo</option>
              <option value="minio">MinIO / 自建对象存储</option>
              <option value="aws">AWS S3</option>
            </select></div>
          <div id="s3-guide-box" class="s3-guide-box hidden"></div>
          <div class="form-group"><label>服务器接入地址（Endpoint）</label><input type="text" class="form-input" name="endpoint" placeholder="https://<账号ID>.r2.cloudflarestorage.com"></div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="form-group"><label>所在区域（Region）</label><input type="text" class="form-input" name="region" placeholder="Cloudflare R2 填 auto"></div>
            <div class="form-group"><label>存储空间名字（Bucket）</label><input type="text" class="form-input" name="bucket" placeholder="例如 my-blog"></div>
            <div class="form-group"><label>身份编号（AccessKey ID）</label><input type="text" class="form-input" name="access_key"></div>
            <div class="form-group"><label>密钥（SecretKey）</label><input type="password" class="form-input" name="secret_key" autocomplete="new-password"></div>
          </div>
          <details class="mt-2">
            <summary class="cursor-pointer text-xs font-serif text-[#8b3a3a]"><i class="ph ph-sliders-horizontal mr-1"></i> 进阶选项：访问域名与连接方式（一般保持默认即可）</summary>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
              <div class="form-group"><label>连接格式（已选预设会自动调好）</label>
                <select class="form-input" name="path_style">
                  <option value="1">路径风格 endpoint/桶名（R2、MinIO 默认）</option>
                  <option value="0">域名风格 桶名.endpoint（阿里云、腾讯云、七牛默认）</option>
                </select></div>
              <div class="form-group"><label>公开图片直链域名（选填）</label><input type="text" class="form-input" name="public_url" placeholder="https://img.example.com"></div>
            </div>
            <p class="text-xs text-hint font-hand mt-2">如果在云后台绑了自己的 CDN / 公开域名，填在这里能让公开图片加载更快；留空也能正常使用。加密与私有文件始终受保护，不会公开直链。</p>
          </details>
        </div>

        <div class="form-group"><label>根目录路径</label><input type="text" class="form-input" name="root" value="/" placeholder="默认 /（本机存储留 / 将自动使用 /uploads/）"></div>
        <div class="form-group"><label>备注说明</label><textarea class="form-input" name="remark" rows="2" placeholder="选填" maxlength="200"></textarea></div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-outline" data-action="settings-close-instance">取消</button>
        <button type="button" class="btn btn-primary" data-action="settings-save-instance" data-test="1"><i class="ph ph-arrows-clockwise"></i> 先测试连通性再保存</button>
        <button type="button" class="btn btn-outline" data-action="settings-save-instance" data-test="0"><i class="ph ph-floppy-disk"></i> 直接保存</button>
      </div>
    </form>
  </div>
</div>

<!-- 目录浏览器 弹窗 -->
<div class="modal-overlay" id="path-browser-modal" role="dialog" aria-modal="true">
  <div class="modal-content max-w-[680px]">
    <div class="modal-head">
      <h3>浏览目录</h3>
      <button type="button" class="btn btn-outline btn-sm" data-action="pb-close"><i class="ph ph-x"></i></button>
    </div>
    <div class="mb-4">
      <div class="text-sm text-[#5d5d5d] font-hand mb-2 flex items-center gap-2 flex-wrap">
        <i class="ph ph-folder-open text-[#bfa57d]"></i> 当前路径：<span id="browser-current-path" class="path-badge">/</span>
        <button type="button" class="btn btn-outline btn-sm" data-action="pb-up"><i class="ph ph-arrow-up"></i> 上一级</button>
      </div>
      <div class="file-browser file-browser-tall" id="browser-file-list"></div>
    </div>
    <div class="flex gap-2 mb-4">
      <input type="text" class="form-input" id="new-folder-name" placeholder="输入新文件夹名称" maxlength="60">
      <button type="button" class="btn btn-primary" data-action="pb-mkdir"><i class="ph ph-folder-plus"></i> 新建</button>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-outline" data-action="pb-close">取消</button>
      <button type="button" class="btn btn-primary" data-action="pb-select"><i class="ph ph-check"></i> 选择此目录</button>
    </div>
  </div>
</div>
<?php View::end(); ?>
<main id="main-content" class="content tex-paper">
            <header class="admin-page-head">
                <div>
                    <h1>系统设置</h1>
                    <p>博客基础配置、存储管理与安全设置</p>
                </div>
            </header>

            <div class="tab-bar" data-tab-url="query">
                <button type="button" class="tab-btn<?= $activeTab === 'basic' ? ' active' : '' ?>" data-action="switch-tab" data-target="tab-basic">
                    <i class="ph ph-gear mr-1"></i> 基础设置
                </button>
                <button type="button" class="tab-btn<?= $activeTab === 'storage' ? ' active' : '' ?>" data-action="switch-tab" data-target="tab-storage">
                    <i class="ph ph-database mr-1"></i> 存储设置
                </button>
                <button type="button" class="tab-btn<?= $activeTab === 'ai' ? ' active' : '' ?>" data-action="switch-tab" data-target="tab-ai">
                    <i class="ph ph-sparkle mr-1"></i> AI 助手
                </button>
                <button type="button" class="tab-btn<?= $activeTab === 'security' ? ' active' : '' ?>" data-action="switch-tab" data-target="tab-security">
                    <i class="ph ph-lock mr-1"></i> 安全设置
                </button>
                <button type="button" class="tab-btn<?= $activeTab === 'backup' ? ' active' : '' ?>" data-action="switch-tab" data-target="tab-backup">
                    <i class="ph ph-cloud-arrow-up mr-1"></i> 备份还原
                </button>
            </div>

<?php include __DIR__ . '/settings/basic.php'; ?>
<?php include __DIR__ . '/settings/storage.php'; ?>
<?php include __DIR__ . '/settings/ai.php'; ?>
<?php include __DIR__ . '/settings/security.php'; ?>
<?php include __DIR__ . '/settings/backup.php'; ?>
</main>
