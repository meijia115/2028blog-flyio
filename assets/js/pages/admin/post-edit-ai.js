/* 文章编辑模块：AI 写作助手抽屉 */
(function (global) {
  'use strict';
  var ctx = global.SYPostEdit;
  if (!ctx) return;
  var U = ctx.U, md = ctx.md, titleInput = ctx.titleInput;
  var content = ctx.content, markDirty = ctx.markDirty, saveCursor = ctx.saveCursor;

  /* ---------- AI 写作助手（配置驱动四合一：拟纲续写 / 润色改写 / 整理排版 / 提要摘签） ---------- */
  var AI_TASKS = {
    write: {
      desc: '结合标题或光标前后语境拟定写作提纲、自然续写段落或按提纲扩写，保持平实克制随笔口吻。',
      showScope: true,
      showInstr: true,
      instrLabel: '灵感方向 / 续写提示（选填）',
      placeholder: '例如：写傍晚归家途中遇雨的小细节 / 接着写读完这一章的感受',
      submodes: [
        { id: 'outline', label: '拟定提纲' },
        { id: 'continue', label: '光标处续写' },
        { id: 'expand', label: '按提纲扩写' }
      ],
      presets: ['生活随感口吻', '读书观影札记', '游记见闻白描', '先列 3–5 节提纲']
    },
    revise: {
      desc: '自动识别划词选区、光标所在自然段或全文，进行润色、精简与校对（支持插在原文下方对照）。',
      showScope: true,
      showInstr: true,
      instrLabel: '改写要求（选填，点上方预设快速填入）',
      placeholder: '例如：删掉冗余感叹，保留原本事实与口吻',
      submodes: [],
      presets: ['润色文气', '精简压缩', '错字标点校对', '转为平实随笔']
    },
    format: {
      desc: '梳理二级/三级标题（## / ###）、段落空行、列表引用与中文标点；代码、图片与链接由系统占位符严格保护。',
      showScope: false,
      showInstr: true,
      instrLabel: '补充排版要求（选填）',
      placeholder: '例如：保留口语短句分段，适当归纳二级小标题',
      submodes: [],
      presets: ['补全小标题与段落空行', '仅规范中文标点与中英文间距']
    },
    excerpt_tags: {
      desc: '提炼 60–120 字凝练摘要及 3–5 个标签（优先对齐站内已有常用标签），点选后写入文章设置。',
      showScope: false,
      showInstr: false,
      submodes: [],
      presets: []
    }
  };
  var aiState = {
    task: 'write',
    submode: 'outline',
    forceFull: false,
    busy: false,
    cursorPos: 0,
    scopeMode: 'full',
    rangeStart: 0,
    rangeEnd: 0,
    rangeText: '',
    ctxBefore: '',
    ctxAfter: '',
    sourceText: '',
    appliedScopeMode: 'full',
    lastAppliedBackup: null
  };

  function currentCursorPos() {
    if (document.activeElement === md && typeof md.selectionStart === 'number') return md.selectionStart;
    var _cp = ctx.getLastPos(); return _cp !== null ? _cp : (md.selectionStart || 0);
  }

  /** 按空行向外查找光标所在的完整自然段 */
  function findParagraphBounds(text, pos) {
    if (!text) return { start: 0, end: 0, text: '' };
    var p = Math.max(0, Math.min(pos, text.length));
    if (p > 0 && p === text.length) p--;
    while (p > 0 && (text[p] === '\n' || text[p] === '\r')) p--;
    var left = 0;
    var sepRe = /\n[ \t]*\n/g;
    var m;
    while ((m = sepRe.exec(text)) !== null) {
      if (m.index + m[0].length <= p) {
        left = m.index + m[0].length;
      } else {
        break;
      }
    }
    var right = text.length;
    sepRe.lastIndex = p;
    var next = sepRe.exec(text);
    if (next) right = next.index;
    while (left < right && /\s/.test(text[left])) left++;
    while (right > left && /\s/.test(text[right - 1])) right--;
    return { start: left, end: right, text: text.slice(left, right) };
  }

  /** 统一计算当前任务的作用范围与上下文 */
  function resolveAiScope() {
    var val = md.value;
    var selS = md.selectionStart || 0;
    var selE = md.selectionEnd || 0;
    var hasSel = selE > selS && val.slice(selS, selE).trim() !== '';
    var pos = hasSel ? selS : currentCursorPos();
    aiState.cursorPos = pos;

    if (aiState.task === 'write') {
      if (aiState.submode === 'continue') {
        aiState.scopeMode = 'cursor';
        aiState.rangeStart = pos;
        aiState.rangeEnd = pos;
        aiState.rangeText = '';
        aiState.ctxBefore = val.slice(Math.max(0, pos - 1500), pos);
        aiState.ctxAfter = val.slice(pos, pos + 600);
        return;
      }
      if (aiState.submode === 'expand' && hasSel) {
        aiState.scopeMode = 'selection';
        aiState.rangeStart = selS;
        aiState.rangeEnd = selE;
        aiState.rangeText = val.slice(selS, selE);
        aiState.ctxBefore = '';
        aiState.ctxAfter = '';
        return;
      }
      aiState.scopeMode = 'full';
      aiState.rangeStart = 0;
      aiState.rangeEnd = val.length;
      aiState.rangeText = val;
      aiState.ctxBefore = '';
      aiState.ctxAfter = '';
      return;
    }

    if (aiState.task === 'revise') {
      if (aiState.forceFull) {
        aiState.scopeMode = 'full';
        aiState.rangeStart = 0;
        aiState.rangeEnd = val.length;
        aiState.rangeText = val;
        aiState.ctxBefore = '';
        aiState.ctxAfter = '';
        return;
      }
      if (hasSel) {
        aiState.scopeMode = 'selection';
        aiState.rangeStart = selS;
        aiState.rangeEnd = selE;
        aiState.rangeText = val.slice(selS, selE);
        aiState.ctxBefore = val.slice(Math.max(0, selS - 1200), selS);
        aiState.ctxAfter = val.slice(selE, selE + 1200);
        return;
      }
      var para = findParagraphBounds(val, pos);
      var totalChars = val.replace(/\s+/g, '').length;
      if (para.text.trim() !== '' && (para.text.length < val.trim().length || totalChars > 1500)) {
        aiState.scopeMode = 'paragraph';
        aiState.rangeStart = para.start;
        aiState.rangeEnd = para.end;
        aiState.rangeText = para.text;
        aiState.ctxBefore = val.slice(Math.max(0, para.start - 1200), para.start);
        aiState.ctxAfter = val.slice(para.end, para.end + 1200);
        return;
      }
      aiState.scopeMode = 'full';
      aiState.rangeStart = 0;
      aiState.rangeEnd = val.length;
      aiState.rangeText = val;
      aiState.ctxBefore = '';
      aiState.ctxAfter = '';
      return;
    }

    aiState.scopeMode = 'full';
    aiState.rangeStart = 0;
    aiState.rangeEnd = val.length;
    aiState.rangeText = val;
    aiState.ctxBefore = '';
    aiState.ctxAfter = '';
  }

  function renderAiScopeCard() {
    resolveAiScope();
    var card = document.getElementById('ai-selection-card');
    var badge = document.getElementById('ai-selection-badge');
    var snip = document.getElementById('ai-selection-snippet');
    var fullBtn = document.getElementById('ai-scope-full-btn');
    if (!card) return;

    var cfg = AI_TASKS[aiState.task];
    var hideCard = !cfg || !cfg.showScope || (aiState.task === 'write' && aiState.submode === 'outline');
    card.classList.toggle('hidden', hideCard);
    if (hideCard) return;

    if (fullBtn) {
      var showFullToggle = aiState.task === 'revise' && md.value.trim() !== '';
      fullBtn.classList.toggle('hidden', !showFullToggle);
      fullBtn.textContent = aiState.forceFull ? '切回当前段' : '切换为全文';
    }

    var text = '';
    var html = '';
    if (aiState.scopeMode === 'cursor') {
      var tail = aiState.ctxBefore.trim();
      if (tail) {
        html = '<i class="ph ph-cursor-text text-[#4a6b65]"></i> 将在当前光标处接续写作（参考前文约 ' + tail.replace(/\s+/g, '').length + ' 字）';
        text = tail.length > 180 ? ('…' + tail.slice(-180)) : tail;
      } else {
        html = '<i class="ph ph-pen-nib text-[#4a6b65]"></i> 当前光标处尚未有前文，可先填写标题与灵感提示';
      }
    } else if (aiState.scopeMode === 'selection') {
      text = aiState.rangeText;
      html = '<i class="ph ph-check-circle text-[#4a6b65]"></i> 已锁定划词选区（约 ' + text.replace(/\s+/g, '').length + ' 字）';
    } else if (aiState.scopeMode === 'paragraph') {
      text = aiState.rangeText;
      html = '<i class="ph ph-paragraph text-[#4a6b65]"></i> 自动识别光标所在段落（约 ' + text.replace(/\s+/g, '').length + ' 字）';
    } else {
      text = aiState.rangeText;
      var cLen = text.replace(/\s+/g, '').length;
      html = cLen > 0
        ? ('<i class="ph ph-article text-[#4a6b65]"></i> 当前作用于全文（约 ' + cLen + ' 字）')
        : '<i class="ph ph-warning-circle text-[#a93226]"></i> 正文为空，请先输入内容';
    }

    if (badge) badge.innerHTML = html;
    if (snip) {
      if (text.trim()) {
        snip.textContent = text.length > 260 ? (text.slice(0, 260) + '…') : text;
        snip.classList.remove('hidden');
      } else {
        snip.textContent = '';
        snip.classList.add('hidden');
      }
    }
  }

  function renderAiTaskControls() {
    var cfg = AI_TASKS[aiState.task];
    var subBar = document.getElementById('ai-submode-bar');
    if (subBar) {
      if (cfg.submodes && cfg.submodes.length) {
        subBar.innerHTML = cfg.submodes.map(function (s) {
          var cls = s.id === aiState.submode ? 'ai-pill-btn active' : 'ai-pill-btn';
          return '<button type="button" class="' + cls + '" data-submode="' + s.id + '">' + escHtml(s.label) + '</button>';
        }).join('');
        subBar.classList.remove('hidden');
        subBar.querySelectorAll('.ai-pill-btn').forEach(function (b) {
          b.onclick = function () {
            aiState.submode = b.getAttribute('data-submode');
            renderAiTaskControls();
            renderAiScopeCard();
          };
        });
      } else {
        subBar.innerHTML = '';
        subBar.classList.add('hidden');
      }
    }

    var instrWrap = document.getElementById('ai-instruction-wrap');
    var instrLabel = document.getElementById('ai-instruction-label');
    var instrInput = document.getElementById('ai-instruction');
    var presetBar = document.getElementById('ai-preset-bar');
    if (instrWrap) instrWrap.classList.toggle('hidden', !cfg.showInstr);
    if (instrLabel && cfg.instrLabel) instrLabel.textContent = cfg.instrLabel;
    if (instrInput && cfg.placeholder) instrInput.placeholder = cfg.placeholder;
    if (presetBar) {
      if (cfg.presets && cfg.presets.length && cfg.showInstr) {
        presetBar.innerHTML = cfg.presets.map(function (p) {
          return '<button type="button" class="ai-pill-btn">' + escHtml(p) + '</button>';
        }).join('');
        presetBar.classList.remove('hidden');
        presetBar.querySelectorAll('.ai-pill-btn').forEach(function (b) {
          b.onclick = function () {
            if (instrInput) {
              instrInput.value = b.textContent;
              instrInput.focus();
            }
          };
        });
      } else {
        presetBar.innerHTML = '';
        presetBar.classList.add('hidden');
      }
    }
  }

  global.toggleAiReviseFull = function () {
    aiState.forceFull = !aiState.forceFull;
    renderAiScopeCard();
  };

  global.refreshAiSelection = function () {
    renderAiScopeCard();
    showToast('已刷新当前编辑器位置');
  };

  global.selectAiTask = function (task) {
    if (!AI_TASKS[task]) return;
    aiState.task = task;
    if (task !== 'revise') aiState.forceFull = false;
    if (task === 'write') {
      aiState.submode = content().trim() === '' ? 'outline' : 'continue';
    }
    document.querySelectorAll('.ai-mode-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-task') === task);
    });
    var descEl = document.getElementById('ai-task-desc');
    if (descEl) descEl.textContent = AI_TASKS[task].desc;
    renderAiTaskControls();
    renderAiScopeCard();
  };

  global.openAiDrawer = function () {
    saveCursor();
    var hasSel = (md.selectionEnd || 0) > (md.selectionStart || 0) && md.value.slice(md.selectionStart, md.selectionEnd).trim() !== '';
    if (hasSel) {
      aiState.forceFull = false;
      global.selectAiTask('revise');
    } else if (!AI_TASKS[aiState.task]) {
      global.selectAiTask(content().trim() === '' ? 'write' : 'revise');
    } else {
      if (aiState.task === 'write') {
        aiState.submode = content().trim() === '' ? 'outline' : 'continue';
      }
      renderAiTaskControls();
      renderAiScopeCard();
    }
    var undoBtn = document.getElementById('ai-undo-btn');
    if (undoBtn) undoBtn.classList.toggle('hidden', !aiState.lastAppliedBackup);
    var ov = document.getElementById('ai-drawer-overlay');
    if (ov) {
      ov.classList.add('active');
      ov.setAttribute('aria-hidden', 'false');
    }
  };

  global.closeAiDrawer = function () {
    var ov = document.getElementById('ai-drawer-overlay');
    if (ov) {
      ov.classList.remove('active');
      ov.setAttribute('aria-hidden', 'true');
    }
  };

  global.clearAiResult = function () {
    var panel = document.getElementById('ai-result-panel');
    var tw = document.getElementById('ai-text-result-wrap');
    var mw = document.getElementById('ai-meta-result-wrap');
    var st = document.getElementById('ai-status-msg');
    var warn = document.getElementById('ai-warning-banner');
    if (panel) panel.classList.add('hidden');
    if (tw) tw.classList.add('hidden');
    if (mw) mw.classList.add('hidden');
    if (warn) { warn.textContent = ''; warn.classList.add('hidden'); }
    if (st) { st.textContent = ''; st.classList.remove('is-error'); }
  };

  global.switchAiResultView = function (view) {
    document.querySelectorAll('.ai-view-tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-view') === view);
    });
    var cmp = document.getElementById('ai-compare-wrap');
    var rnd = document.getElementById('ai-rendered-preview');
    var txtEl = document.getElementById('ai-res-text');
    if (cmp) cmp.classList.toggle('hidden', view !== 'compare');
    if (rnd) rnd.classList.toggle('hidden', view !== 'rendered');
    if (view === 'rendered' && rnd && txtEl && U.postPreview) {
      rnd.innerHTML = '<p class="text-xs editor-hint-text font-hand">渲染预览中...</p>';
      apiPost(U.postPreview, { editor: 'md', content: txtEl.value }).then(function (r) {
        rnd.innerHTML = (r && r.ok && r.html) ? r.html : '<p class="text-xs editor-hint-text">无法预览渲染结果</p>';
      });
    }
  };

  function renderAiTagChips(rawTags, siteTags) {
    var box = document.getElementById('ai-tag-chips');
    var input = document.getElementById('ai-res-tags');
    if (!box || !input) return;
    var existingMap = {};
    (siteTags || []).forEach(function (t) { existingMap[String(t).toLowerCase()] = true; });
    var tags = String(rawTags || '').split(/[,，\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!tags.length) {
      box.innerHTML = '';
      box.classList.add('hidden');
      input.value = '';
      return;
    }
    var state = tags.map(function (t) { return { name: t, on: true, known: !!existingMap[t.toLowerCase()] }; });
    function syncInput() {
      input.value = state.filter(function (x) { return x.on; }).map(function (x) { return x.name; }).join(', ');
    }
    box.innerHTML = '';
    state.forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-tag-chip is-selected';
      btn.innerHTML = '<i class="ph ph-check"></i><span>' + escHtml(item.name) + '</span><em>' + (item.known ? '已有' : '新词') + '</em>';
      btn.onclick = function () {
        item.on = !item.on;
        btn.classList.toggle('is-selected', item.on);
        var ic = btn.querySelector('i');
        if (ic) ic.className = item.on ? 'ph ph-check' : 'ph ph-plus';
        syncInput();
      };
      box.appendChild(btn);
    });
    box.classList.remove('hidden');
    syncInput();
  }

  global.runAiAssist = function () {
    if (aiState.busy) return;
    renderAiScopeCard();
    var task = aiState.task;
    var instrEl = document.getElementById('ai-instruction');
    var instr = instrEl ? instrEl.value.trim() : '';

    if (task === 'format' && !content().trim()) {
      showToast('请先输入正文内容再整理排版');
      return;
    }
    if (task === 'revise' && !aiState.rangeText.trim()) {
      showToast('请先撰写一些正文或选中要改写的段落');
      return;
    }
    if (task === 'excerpt_tags' && !content().trim() && !titleInput.value.trim()) {
      showToast('请先填写标题或正文');
      return;
    }
    if (task === 'write') {
      if (aiState.submode === 'outline' && !titleInput.value.trim() && !instr && !content().trim()) {
        showToast('请先填写标题或补充灵感方向');
        return;
      }
      if (aiState.submode === 'continue' && !aiState.ctxBefore.trim() && !content().trim() && !titleInput.value.trim() && !instr) {
        showToast('请先写几句上文或填写标题再续写');
        return;
      }
      if (aiState.submode === 'expand' && !aiState.rangeText.trim() && !content().trim() && !titleInput.value.trim() && !instr) {
        showToast('请先输入提纲或选中要扩写的要点');
        return;
      }
    }

    var isPartialRange = (task === 'revise' && (aiState.scopeMode === 'selection' || aiState.scopeMode === 'paragraph'))
      || (task === 'write' && aiState.submode === 'expand' && aiState.scopeMode === 'selection');

    var payload = {
      task: task,
      submode: task === 'write' ? aiState.submode : aiState.scopeMode,
      title: titleInput.value,
      content: (task === 'write' && aiState.submode === 'continue') ? '' : (isPartialRange ? '' : content()),
      selection: isPartialRange ? aiState.rangeText : '',
      before: (task === 'write' && aiState.submode === 'continue') ? aiState.ctxBefore : (isPartialRange ? aiState.ctxBefore : ''),
      after: (task === 'write' && aiState.submode === 'continue') ? aiState.ctxAfter : (isPartialRange ? aiState.ctxAfter : ''),
      instruction: instr
    };

    var runBtn = document.getElementById('ai-run-btn');
    var stEl = document.getElementById('ai-status-msg');
    aiState.busy = true;
    aiState.appliedScopeMode = aiState.scopeMode;
    aiState.sourceText = (task === 'write' && aiState.submode === 'continue') ? aiState.ctxBefore : aiState.rangeText;

    if (runBtn) {
      runBtn.disabled = true;
      runBtn.innerHTML = '<i class="ph ph-spinner animate-spin"></i> <span>AI 思考生成中...</span>';
    }
    if (stEl) { stEl.textContent = '请求处理中（长文可能需要数秒）...'; stEl.classList.remove('is-error'); }

    apiPost(U.aiAssist, payload).then(function (res) {
      aiState.busy = false;
      if (runBtn) {
        runBtn.disabled = false;
        runBtn.innerHTML = '<i class="ph ph-sparkle"></i> <span>开始生成建议</span>';
      }
      if (!res || !res.ok) {
        if (stEl) { stEl.textContent = (res && res.msg) || '生成失败'; stEl.classList.add('is-error'); }
        showToast((res && res.msg) || 'AI 请求失败', 4000);
        return;
      }
      if (stEl) { stEl.textContent = '已生成对比预览，确认后再点击下方应用'; stEl.classList.remove('is-error'); }
      var panel = document.getElementById('ai-result-panel');
      var tw = document.getElementById('ai-text-result-wrap');
      var mw = document.getElementById('ai-meta-result-wrap');
      if (panel) panel.classList.remove('hidden');

      if (task === 'excerpt_tags') {
        if (tw) tw.classList.add('hidden');
        if (mw) mw.classList.remove('hidden');
        var re = document.getElementById('ai-res-excerpt');
        if (re) re.value = res.excerpt || '';
        renderAiTagChips(res.tags || '', res.site_tags || []);
        return;
      }

      if (mw) mw.classList.add('hidden');
      if (tw) tw.classList.remove('hidden');

      var warnEl = document.getElementById('ai-warning-banner');
      if (warnEl) {
        if (res.warning) {
          warnEl.textContent = res.warning;
          warnEl.classList.remove('hidden');
        } else {
          warnEl.textContent = '';
          warnEl.classList.add('hidden');
        }
      }

      var srcCol = document.getElementById('ai-source-col');
      var srcLbl = document.getElementById('ai-source-label');
      var srcPre = document.getElementById('ai-source-pre');
      var resTa = document.getElementById('ai-res-text');
      var diffStat = document.getElementById('ai-diff-stat');
      var outText = res.text || '';

      if (srcCol) srcCol.classList.toggle('hidden', !aiState.sourceText.trim());
      if (srcLbl) {
        srcLbl.textContent = (task === 'write' && aiState.submode === 'continue') ? '光标前文参考' : '当前原文参考';
      }
      if (srcPre) srcPre.textContent = aiState.sourceText;
      if (resTa) resTa.value = outText;
      if (diffStat) {
        var oLen = aiState.sourceText.replace(/\s+/g, '').length;
        var nLen = outText.replace(/\s+/g, '').length;
        var msg = (task === 'write' && aiState.submode === 'continue')
          ? ('续写建议 ' + nLen + ' 字')
          : ('原文 ' + oLen + ' 字 → 建议稿 ' + nLen + ' 字');
        if (res.protected_total > 0 && !res.missing_count) {
          msg += ' · 已保护 ' + res.protected_total + ' 处链接/代码';
        }
        diffStat.textContent = msg;
      }

      var targetBtn = document.getElementById('ai-apply-target-btn');
      var belowBtn = document.getElementById('ai-apply-below-btn');
      var cursorBtn = document.getElementById('ai-apply-cursor-btn');
      var isCursorContinue = task === 'write' && aiState.submode === 'continue';
      var isPartialApply = !isCursorContinue && (aiState.appliedScopeMode === 'selection' || aiState.appliedScopeMode === 'paragraph');
      var isFullApply = !isCursorContinue && !isPartialApply;

      if (targetBtn) {
        targetBtn.classList.toggle('hidden', isCursorContinue || (!isPartialApply && !aiState.sourceText.trim()));
        targetBtn.querySelector('span').textContent = isFullApply ? '替换全文' : '替换目标段落';
      }
      if (belowBtn) belowBtn.classList.toggle('hidden', !isPartialApply);
      if (cursorBtn) {
        cursorBtn.classList.toggle('btn-primary', isCursorContinue || (task === 'write' && !aiState.sourceText.trim()));
        cursorBtn.classList.toggle('btn-outline', !(isCursorContinue || (task === 'write' && !aiState.sourceText.trim())));
      }
      global.switchAiResultView('compare');
    });
  };

  /** 统一把字符串精确写入编辑器指定范围，同时记录可撤回快照 */
  function spliceEditorRange(start, end, replacement, selectMode) {
    aiState.lastAppliedBackup = {
      value: md.value,
      start: md.selectionStart || 0,
      end: md.selectionEnd || 0
    };
    var undoBtn = document.getElementById('ai-undo-btn');
    if (undoBtn) undoBtn.classList.remove('hidden');

    if (ctx.getPreviewMode() === 'full') global.toggleFullPreview();
    md.value = md.value.slice(0, start) + replacement + md.value.slice(end);
    var nextEnd = start + replacement.length;
    ctx.setLastPos(nextEnd);
    md.focus();
    if (selectMode === 'range') {
      md.selectionStart = start;
      md.selectionEnd = nextEnd;
    } else if (selectMode === 'start') {
      md.selectionStart = md.selectionEnd = 0;
    } else {
      md.selectionStart = md.selectionEnd = nextEnd;
    }
    markDirty();
  }

  function resolveAppliedBounds() {
    if (md.value.slice(aiState.rangeStart, aiState.rangeEnd) === aiState.rangeText && aiState.rangeEnd >= aiState.rangeStart) {
      return { start: aiState.rangeStart, end: aiState.rangeEnd };
    }
    var idx = aiState.rangeText ? md.value.indexOf(aiState.rangeText) : -1;
    if (idx > -1) return { start: idx, end: idx + aiState.rangeText.length };
    return null;
  }

  global.applyAiResult = function (mode) {
    var txtEl = document.getElementById('ai-res-text');
    if (!txtEl) return;
    var text = txtEl.value;
    if (!text.trim()) { showToast('建议内容为空'); return; }

    if (mode === 'insert-cursor') {
      aiState.lastAppliedBackup = {
        value: md.value,
        start: md.selectionStart || 0,
        end: md.selectionEnd || 0
      };
      var undoBtn = document.getElementById('ai-undo-btn');
      if (undoBtn) undoBtn.classList.remove('hidden');
      ctx.setLastPos(aiState.cursorPos);
      global.closeAiDrawer();
      ctx.insertMdText(text);
      showToast('已插入正文光标处（随时可点 AI 助手右上角「撤回」）');
      return;
    }

    if (mode === 'replace-target') {
      if (aiState.appliedScopeMode === 'full') {
        spliceEditorRange(0, md.value.length, text, 'start');
        global.closeAiDrawer();
        showToast('已将 AI 建议稿应用到全文（可在抽屉右上角「撤回」）');
        return;
      }
      var b1 = resolveAppliedBounds();
      if (!b1) {
        showToast('原文对应位置已变动，请改用「插入光标处」或重新读取位置', 3500);
        return;
      }
      spliceEditorRange(b1.start, b1.end, text, 'range');
      global.closeAiDrawer();
      showToast('已替换目标段落（可在抽屉右上角「撤回」）');
      return;
    }

    if (mode === 'insert-below') {
      var b2 = resolveAppliedBounds();
      if (!b2) {
        showToast('原文对应位置已变动，请改用「插入光标处」或重新读取位置', 3500);
        return;
      }
      spliceEditorRange(b2.end, b2.end, '\n\n' + text, 'range');
      global.closeAiDrawer();
      showToast('已插在原文下方对照（保留原段未删）');
    }
  };

  global.undoLastAiApply = function () {
    if (!aiState.lastAppliedBackup) return;
    var snap = aiState.lastAppliedBackup;
    md.value = snap.value;
    md.focus();
    md.selectionStart = snap.start;
    md.selectionEnd = snap.end;
    ctx.setLastPos(snap.end);
    aiState.lastAppliedBackup = null;
    var undoBtn = document.getElementById('ai-undo-btn');
    if (undoBtn) undoBtn.classList.add('hidden');
    markDirty();
    renderAiScopeCard();
    showToast('已撤回上次 AI 修改，恢复至应用前原稿');
  };

  global.applyAiMetaResult = function () {
    var re = document.getElementById('ai-res-excerpt');
    var rt = document.getElementById('ai-res-tags');
    var excEl = document.getElementById('post-excerpt');
    var tagsEl = document.getElementById('post-tags');
    if (excEl && re) excEl.value = re.value.trim();
    if (tagsEl && rt) tagsEl.value = rt.value.trim();
    global.syncAttrPills();
    markDirty();
    var panel = document.getElementById('attr-panel');
    if (panel && panel.classList.contains('hidden')) global.toggleAttrPanel('post-tags');
    global.closeAiDrawer();
    showToast('已将摘要与标签填入文章设置');
  };

  global.copyAiResult = function () {
    var txtEl = document.getElementById('ai-res-text');
    if (!txtEl || !txtEl.value) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txtEl.value).then(function () { showToast('已复制到剪贴板'); });
    } else {
      txtEl.select();
      try { document.execCommand('copy'); showToast('已复制到剪贴板'); } catch (e) {}
    }
  };

  var aiOv = document.getElementById('ai-drawer-overlay');
  if (aiOv) {
    aiOv.addEventListener('click', function (e) {
      if (e.target === aiOv) global.closeAiDrawer();
    });
  }


  if (typeof ctx._init === 'function') ctx._init();
})(window);
