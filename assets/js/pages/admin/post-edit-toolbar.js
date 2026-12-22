/* 文章编辑模块：工具栏格式按钮、链接弹窗、实时预览与光标管理 */
(function (global) {
  'use strict';
  var ctx = global.SYPostEdit;
  if (!ctx) return;
  var U = ctx.U, md = ctx.md, preview = ctx.preview, pane = ctx.pane, workspace = ctx.workspace;
  var content = ctx.content, markDirty = ctx.markDirty;

  /* ---------- 格式按钮 ---------- */
  function wrapMd(before, after, placeholder) {
    var s = md.selectionStart, e = md.selectionEnd, v = md.value;
    var sel = v.slice(s, e) || placeholder;
    md.value = v.slice(0, s) + before + sel + after + v.slice(e);
    md.focus();
    md.selectionStart = s + before.length;
    md.selectionEnd = s + before.length + sel.length;
    markDirty();
  }
  function linePrefix(prefix) {
    var s = md.selectionStart, v = md.value;
    var ls = v.lastIndexOf('\n', s - 1) + 1;
    md.value = v.slice(0, ls) + prefix + v.slice(ls);
    md.focus();
    md.selectionStart = md.selectionEnd = s + prefix.length;
    markDirty();
  }
  function cycleMdHeading() {
    var s = md.selectionStart, v = md.value;
    var ls = v.lastIndexOf('\n', s - 1) + 1;
    var le = v.indexOf('\n', s); if (le < 0) le = v.length;
    var line = v.slice(ls, le);
    var nextLine = line, delta = 0;
    if (/^###\s+/.test(line)) { nextLine = line.replace(/^###\s+/, ''); delta = -(line.length - nextLine.length); }
    else if (/^##\s+/.test(line)) { nextLine = '#' + line; delta = 1; }
    else if (/^#\s+/.test(line)) { nextLine = '#' + line; delta = 1; }
    else { nextLine = '## ' + line; delta = 3; }
    md.value = v.slice(0, ls) + nextLine + v.slice(le);
    md.focus();
    md.selectionStart = md.selectionEnd = Math.max(ls, s + delta);
    markDirty();
  }

  global.fmt = function (type) {
    if (ctx.getPreviewMode() === 'full') global.toggleFullPreview();
    switch (type) {
      case 'bold': return wrapMd('**', '**', '粗体文字');
      case 'italic': return wrapMd('*', '*', '斜体文字');
      case 'strike': return wrapMd('~~', '~~', '删除线文字');
      case 'heading': return cycleMdHeading();
      case 'quote': return linePrefix('> ');
      case 'list': return linePrefix('- ');
      case 'task': return linePrefix('- [ ] ');
      case 'table': return wrapMd('\n| 栏目一 | 栏目二 |\n| --- | --- |\n| ', ' | 内容二 |\n', '内容一');
      case 'code': return wrapMd('\n```\n', '\n```\n', '代码内容');
      case 'hr': return wrapMd('\n---\n', '', '');
    }
  };

  /* ---------- 宣纸插入链接 / 插入图片弹窗 ---------- */
  global.openLinkModal = function () {
    saveCursor();
    var text = md.value.slice(md.selectionStart, md.selectionEnd);
    document.getElementById('modal-link-text').value = text || '';
    document.getElementById('modal-link-url').value = 'https://';
    SYAdmin.modal.open('insert-link-modal');
    setTimeout(function () { document.getElementById(text ? 'modal-link-url' : 'modal-link-text').focus(); }, 40);
  };
  global.confirmInsertLink = function () {
    var text = document.getElementById('modal-link-text').value.trim() || '链接文字';
    var href = document.getElementById('modal-link-url').value.trim();
    if (!href || href === 'https://') { showToast('请输入链接地址'); return; }
    global.closeEditorModal('insert-link-modal');
    if (ctx.getPreviewMode() === 'full') global.toggleFullPreview();
    insertMdText('[' + text.replace(/[\[\]]/g, '') + '](' + href + ')');
  };


  /* ---------- 预览（桌面分栏实时预览 + 全屏预览 + 专注模式） ---------- */
  function refreshPreview() {
    var seq = ctx.nextPreviewSeq();
    apiPost(U.postPreview, { editor: 'md', content: content() }).then(function (res) {
      if (seq !== ctx.getPreviewSeq() || !res.ok) return;
      preview.innerHTML = res.html || '<p style="color:var(--text-hint)">（空白）</p>';
    });
  }
  function schedulePreview() {
    clearTimeout(ctx.getPreviewTimer());
    ctx.setPreviewTimer(setTimeout(refreshPreview, 320));
  }
  function applyPreviewMode(nextMode) {
    ctx.setPreviewMode(nextMode);
    var splitBtn = document.getElementById('split-btn');
    var fullBtn = document.getElementById('preview-btn');
    workspace.classList.toggle('is-split', nextMode === 'split');
    pane.classList.toggle('hidden', nextMode === 'full');
    preview.classList.toggle('hidden', nextMode === 'none');
    if (splitBtn) splitBtn.classList.toggle('is-active', nextMode === 'split');
    if (fullBtn) {
      fullBtn.classList.toggle('is-active', nextMode === 'full');
      fullBtn.innerHTML = nextMode === 'full'
        ? '<i class="ph ph-pencil-simple"></i> 继续编辑'
        : '<i class="ph ph-eye"></i> 预览';
    }
    if (nextMode !== 'none') refreshPreview();
  }
  global.toggleSplitPreview = function () {
    applyPreviewMode(ctx.getPreviewMode() === 'split' ? 'none' : 'split');
  };
  global.toggleFullPreview = function () {
    applyPreviewMode(ctx.getPreviewMode() === 'full' ? 'none' : 'full');
  };
  global.toggleFocusMode = function () {
    var on = document.body.classList.toggle('editor-focus-mode');
    var btn = document.getElementById('focus-btn');
    if (btn) {
      btn.classList.toggle('is-active', on);
      btn.innerHTML = on ? '<i class="ph ph-arrows-in-simple"></i>' : '<i class="ph ph-arrows-out-simple"></i>';
      btn.title = on ? '退出专注模式（ESC）' : '沉浸专注写作';
    }
  };

  /* ---------- 光标记录与正文插入 ---------- */
  function saveCursor() {
    ctx.setLastPos(md.selectionStart);
  }
  md.addEventListener('blur', saveCursor);
  md.addEventListener('keyup', saveCursor);
  md.addEventListener('mouseup', saveCursor);

  function insertMdText(text) {
    var lp = ctx.getLastPos(); var p = lp === null ? md.value.length : lp;
    var v = md.value;
    md.value = v.slice(0, p) + text + v.slice(p);
    ctx.setLastPos(p + text.length);
    md.focus();
    md.selectionStart = md.selectionEnd = p + text.length;
    markDirty();
  }


  ctx._schedulePreview = schedulePreview;
  ctx._refreshPreview = refreshPreview;
  ctx._saveCursor = saveCursor;
  ctx._insertMdText = insertMdText;
})(window);
