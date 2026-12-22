<!-- Tab 3: AI 写作助手 -->
            <?php
              $aiEnabled = ($s['ai_enabled'] ?? '0') === '1';
              $aiProvider = (string) ($s['ai_provider'] ?? 'gemini');
              if (!isset(AiClient::PROVIDERS[$aiProvider])) { $aiProvider = 'gemini'; }
              $aiKeySet = trim((string) ($s['ai_api_key_enc'] ?? '')) !== '';
              $aiReady = AiClient::isReady();
              $aiTagClass = $aiReady ? 'tag-green' : ($aiEnabled ? 'tag-yellow' : 'tag-gray');
              $aiTagText = $aiReady ? '已就绪' : ($aiEnabled ? '配置不完整' : '未启用');
            ?>
            <div class="tab-panel<?= $activeTab === 'ai' ? ' active' : '' ?>" id="tab-ai">
  <form id="ai-settings-form" data-groups="ai" data-dirty-hint="ai-dirty-hint" data-submit="settings-save" autocomplete="off">
  <div class="admin-panel mb-6">
    <div class="flex justify-between items-center mb-3 flex-wrap gap-3">
      <div class="flex items-center gap-2 flex-wrap">
        <h4 class="font-serif font-bold text-lg m-0"><i class="ph ph-sparkle text-[#8b3a3a] mr-1"></i> AI 写作助手配置</h4>
        <span id="ai-status-tag" class="tag <?= $aiTagClass ?>"><?= $aiTagText ?></span>
      </div>
      <select class="form-input max-w-[150px]" name="ai_enabled" id="ai-enabled">
        <option value="0"<?= !$aiEnabled ? ' selected' : '' ?>>已停用（默认）</option>
        <option value="1"<?= $aiEnabled ? ' selected' : '' ?>>已启用</option>
      </select>
    </div>
    <p class="text-sm text-hint font-hand mb-4">启用后，后台写文章工具栏将解锁「AI 写作助手」抽屉（智能 Markdown 排版、文风润色、段落改写、摘要与标签生成）。全部请求经由网站 PHP 后端代理发出，API Key 使用 AES-256-GCM 加密入库，前端永不暴露明文密钥。</p>

    <div class="form-group mb-4">
      <label>接口类型（三选一）</label>
      <div class="ai-provider-grid">
        <?php
          $aiProvDesc = [
              'gemini'     => ['ph-sparkle', 'Google Gemini', '免费额度高，适合中文长文排版与润色'],
              'cloudflare' => ['ph-cloud', 'Cloudflare Workers AI', 'CF 全球边缘免费推理 / AI Gateway'],
              'openai'     => ['ph-plugs-connected', 'OpenAI 兼容接口', '支持 DeepSeek、硅基流动、OneAPI、Ollama 等'],
          ];
        ?>
        <?php foreach ($aiProvDesc as $pk => $pInfo): ?>
          <label class="ai-provider-opt<?= $aiProvider === $pk ? ' active' : '' ?>">
            <input type="radio" name="ai_provider" value="<?= e($pk) ?>"<?= $aiProvider === $pk ? ' checked' : '' ?> data-change="settings-ai-provider">
            <span class="ai-provider-title"><i class="ph <?= $pInfo[0] ?>"></i> <?= e($pInfo[1]) ?></span>
            <span class="ai-provider-desc"><?= e($pInfo[2]) ?></span>
          </label>
        <?php endforeach; ?>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
      <div class="form-group mb-0">
        <label for="ai-base-url">自定义 Base URL / 代理地址（选填）</label>
        <input type="url" class="form-input" id="ai-base-url" name="ai_base_url" value="<?= e((string) ($s['ai_base_url'] ?? '')) ?>" placeholder="<?= e(AiClient::defaultBaseUrl($aiProvider)) ?>" maxlength="300" autocomplete="off">
        <p class="text-xs text-hint font-hand mt-1" id="ai-base-hint">留空使用官方默认地址；国内虚拟主机建议填写反向代理或 Cloudflare AI Gateway 地址。</p>
      </div>
      <div class="form-group mb-0">
        <label for="ai-model">模型名称（选填，留空用默认推荐）</label>
        <div class="flex gap-2">
          <input type="text" class="form-input" id="ai-model" name="ai_model" value="<?= e((string) ($s['ai_model'] ?? '')) ?>" placeholder="<?= e(AiClient::defaultModel($aiProvider)) ?>" maxlength="120" autocomplete="off">
          <button type="button" class="btn btn-outline whitespace-nowrap" id="ai-fetch-models-btn" data-action="settings-fetch-ai-models"><i class="ph ph-arrows-clockwise"></i> 获取模型</button>
        </div>
        <select class="form-input mt-2 hidden" id="ai-model-select" data-change="settings-ai-model-pick"></select>
        <p class="text-xs text-hint font-hand mt-1" id="ai-model-hint">默认推荐：<span class="path-badge" id="ai-default-model-badge"><?= e(AiClient::defaultModel($aiProvider)) ?></span></p>
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="form-group mb-0<?= $aiProvider === 'cloudflare' ? '' : ' hidden' ?>" id="ai-account-group">
        <label for="ai-account-id">Cloudflare Account ID <span class="text-[#a93226]">*</span></label>
        <input type="text" class="form-input" id="ai-account-id" name="ai_account_id" value="<?= e((string) ($s['ai_account_id'] ?? '')) ?>" placeholder="Cloudflare 控制台右侧复制的 32 位账户 ID" maxlength="100" autocomplete="off">
        <p class="text-xs text-hint font-hand mt-1">原生接口必填；若上面填写了带 <span class="path-badge">/v1</span> 的 OpenAI 兼容端点则可留空。</p>
      </div>

      <div class="form-group mb-0">
        <label for="ai-api-key">API Key / 令牌</label>
        <div class="secret-input-wrap">
          <input type="password" class="form-input" id="ai-api-key" name="ai_api_key_enc" value="" placeholder="<?= $aiKeySet ? '已加密保存，留空表示不修改' : '粘贴对应服务商的 API Key' ?>" maxlength="500" autocomplete="new-password">
          <button type="button" class="secret-eye-btn" data-action="settings-toggle-secret" aria-label="显示或隐藏密钥" title="显示/隐藏"><i class="ph ph-eye"></i></button>
        </div>
        <label class="check-inline text-xs font-hand text-hint mt-2<?= $aiKeySet ? '' : ' hidden' ?>" id="ai-key-clear-wrap">
          <input type="checkbox" name="ai_api_key_clear" id="ai-key-clear" value="1"> 清空已保存的 API Key
        </label>
      </div>
    </div>

    <div class="info-tip p-3 rounded mt-4 text-xs text-[#5d5d5d] font-hand leading-relaxed" id="ai-provider-guide"></div>
  </div>

  <div class="settings-save-bar">
    <div>
      <span class="settings-dirty-badge hidden" id="ai-dirty-hint"><i class="ph ph-warning-circle"></i> 有尚未保存的改动</span>
    </div>
    <div class="flex gap-2 flex-wrap">
      <button type="button" class="btn btn-outline" id="ai-test-btn" data-action="settings-test-ai"><i class="ph ph-plugs-connected"></i> 连通性测试</button>
      <button class="btn btn-primary" type="submit"><i class="ph ph-floppy-disk"></i> 保存 AI 设置</button>
    </div>
  </div>
  </form>
</div>
