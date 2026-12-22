/* 文章编辑 页面脚本：无感建草稿、粘贴/拖拽上传、桌面分栏实时预览、防丢暂存、状态安全保存 */
(function (global) {
  var U = (global.SY && SY.api) || {};
  var form = document.getElementById('post-form');
  if (!form) return;

  var md = document.getElementById('editor-md');
  var preview = document.getElementById('editor-preview');
  var pane = document.getElementById('editor-pane');
  var workspace = document.getElementById('editor-workspace');
  var dropMask = document.getElementById('editor-drop-mask');
  var idInput = document.getElementById('post-id');
  var titleInput = document.getElementById('post-title');
  var statusEl = document.getElementById('autosave-status');
  var pillEl = document.getElementById('autosave-pill');
  var attachList = document.getElementById('attach-list');
  var attachCountEl = document.getElementById('attach-count');
  var pillAttachEl = document.getElementById('pill-attach-text');
  var wordCountEl = document.getElementById('word-count');

  var currentStatus = form.dataset.status || 'draft';
  var serverTs = parseInt(form.dataset.serverTs || '0', 10) || 0;
  var rawOffset = parseInt(form.dataset.siteOffsetMin, 10);
  var siteOffsetMin = isNaN(rawOffset) ? (-new Date().getTimezoneOffset()) : rawOffset;
  var dirty = false;
  var saving = false;
  var previewMode = 'none'; /* none | split | full */
  var previewTimer = null;
  var previewSeq = 0;
  var autosaveTimer = null;
  var localSaveTimer = null;
  var ensureDraftPromise = null;
  var cachedFiles = [];
  var upCounter = 0;
  var lastPos = null;
  var timeManuallyEdited = false;
  var albumMediaLoaded = false;
  var driveMediaLoaded = false;

  function content() { return md.value; }

  /* ---------- 状态指示与字数统计 ---------- */
  function setPillState(state, text) {
    if (pillEl) {
      pillEl.classList.remove('is-dirty', 'is-saving', 'is-error');
      if (state) pillEl.classList.add('is-' + state);
    }
    if (statusEl && text !== undefined) statusEl.textContent = text;
  }

  function updateWordCount() {
    if (!wordCountEl) return;
    var text = md.value
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[#>*`~\-_]/g, '');
    var count = text.replace(/\s+/g, '').length;
    wordCountEl.textContent = count + ' 字';
  }

  /* ---------- 属性胶囊同步 & 定时发布提示（按站点配置时区对齐，而非浏览器本地时区） ---------- */
  function isFutureTime() {
    var d = document.getElementById('post-date');
    var t = document.getElementById('post-time');
    if (!d || !d.value) return false;
    var dp = d.value.split('-');
    var tp = ((t && t.value) || '00:00').split(':');
    if (dp.length !== 3 || tp.length < 2) return false;
    var y = parseInt(dp[0], 10), m = parseInt(dp[1], 10), day = parseInt(dp[2], 10);
    var hh = parseInt(tp[0], 10), mm = parseInt(tp[1], 10);
    if (isNaN(y) || isNaN(m) || isNaN(day) || isNaN(hh) || isNaN(mm)) return false;
    var utcMs = Date.UTC(y, m - 1, day, hh, mm, 0) - siteOffsetMin * 60000;
    return utcMs > Date.now() + 30000;
  }

  function formatScheduleLabel(dStr, tStr) {
    if (!dStr) return '';
    var parts = dStr.split('-');
    if (parts.length !== 3) return dStr + ' ' + (tStr || '');
    return parseInt(parts[1], 10) + '月' + parseInt(parts[2], 10) + '日 ' + (tStr || '00:00');
  }

  global.syncAttrPills = function () {
    var catSel = document.getElementById('post-category');
    var visSel = document.getElementById('permission-select');
    var dateEl = document.getElementById('post-date');
    var timeEl = document.getElementById('post-time');
    var wEl = document.getElementById('post-weather');
    var mEl = document.getElementById('post-mood');

    if (catSel) {
      var catText = catSel.options[catSel.selectedIndex] ? catSel.options[catSel.selectedIndex].text : '未分类';
      document.getElementById('pill-cat-text').textContent = '分类：' + catText;
    }
    if (visSel) {
      var v = visSel.value;
      var vMap = { public: ['ph-globe', '公开'], password: ['ph-lock-key', '加密'], private: ['ph-lock', '私有'] };
      var info = vMap[v] || vMap.public;
      document.getElementById('pill-vis-icon').className = 'ph ' + info[0];
      document.getElementById('pill-vis-text').textContent = info[1];
    }
    var future = isFutureTime();
    var pillTime = document.getElementById('pill-time');
    var dVal = (dateEl && dateEl.value) || '';
    var tVal = (timeEl && timeEl.value) || '00:00';
    var shortDt = formatScheduleLabel(dVal, tVal);
    if (dateEl && timeEl && pillTime) {
      var dtStr = dVal + ' ' + tVal;
      document.getElementById('pill-time-text').textContent = future ? ('定时 ' + dtStr) : dtStr;
      pillTime.classList.toggle('is-scheduled', future);
    }
    var pubLabel = document.getElementById('btn-publish-label');
    if (pubLabel) pubLabel.textContent = future ? ('定时发布（' + shortDt + '）') : '发布文章';
    var updLabel = document.getElementById('btn-update-label');
    if (updLabel) updLabel.textContent = future ? ('更新定时（' + shortDt + '）') : '保存更新';

    var schedHint = document.getElementById('schedule-hint');
    if (schedHint) {
      schedHint.classList.toggle('is-scheduled', future);
      schedHint.innerHTML = future
        ? '<i class="ph ph-clock"></i> 当前为未来时间：发布后将在 <strong>' + escHtml(shortDt) + '</strong> 自动公开。'
        : '<i class="ph ph-info text-[#4a6b65]"></i> 发布时间设为将来，会在那个时间自动公开（定时发布）。天气、心情填 1–2 个字，前台会印在抬头小印章里。';
    }

    var schedBanner = document.getElementById('scheduled-banner');
    var schedBannerText = document.getElementById('scheduled-banner-text');
    if (schedBanner && schedBannerText) {
      schedBanner.classList.toggle('hidden', !future);
      if (future) {
        schedBannerText.innerHTML = currentStatus === 'publish'
          ? '<i class="ph ph-clock"></i> 此文章正在等待定时公开，将于 <strong>' + escHtml(shortDt) + '</strong> 自动面向访客展示。'
          : '<i class="ph ph-clock"></i> 已选定未来时间 <strong>' + escHtml(shortDt) + '</strong>：点击右上角「设为定时发布」后将在该时间自动公开。';
      }
    }

    if (wEl && mEl) {
      var w = wEl.value.trim(), m = mEl.value.trim();
      document.getElementById('pill-mood-text').textContent = (w || m) ? [w, m].filter(Boolean).join(' · ') : '天气 · 心情';
      document.querySelectorAll('.seal-quick-btn').forEach(function (b) {
        var isWeather = b.closest('.form-group').querySelector('#post-weather');
        var cur = isWeather ? w : m;
        b.classList.toggle('active', cur === b.textContent.trim());
      });
    }
    var tagsEl = document.getElementById('post-tags');
    var excEl = document.getElementById('post-excerpt');
    var pillTagsEl = document.getElementById('pill-tags-text');
    if (pillTagsEl) {
      var tv = tagsEl ? tagsEl.value.trim() : '';
      var ev = excEl ? excEl.value.trim() : '';
      pillTagsEl.textContent = tv !== '' ? tv : (ev !== '' ? '已填摘要' : '摘要 · 标签');
    }
  };

  global.toggleAttrPanel = function (focusId) {
    var panel = document.getElementById('attr-panel');
    var btn = document.getElementById('attr-toggle-btn');
    var label = document.getElementById('attr-toggle-label');
    if (!panel) return;
    var willOpen = focusId ? true : panel.classList.contains('hidden');
    if (focusId && !panel.classList.contains('hidden')) {
      var target = document.getElementById(focusId);
      if (target) { target.focus(); return; }
    }
    panel.classList.toggle('hidden', !willOpen);
    if (btn) btn.classList.toggle('active', willOpen);
    if (label) label.textContent = willOpen ? '收起设置' : '展开设置';
    if (willOpen && focusId) {
      var el = document.getElementById(focusId);
      if (el) setTimeout(function () { el.focus(); }, 20);
    }
  };

  global.togglePasswordField = function () {
    var v = document.getElementById('permission-select').value;
    var grp = document.getElementById('password-input-group');
    grp.classList.toggle('hidden', v !== 'password');
    if (v === 'password') {
      var panel = document.getElementById('attr-panel');
      if (panel && panel.classList.contains('hidden')) global.toggleAttrPanel('password-input');
    }
  };

  global.setNowDateTime = function () {
    var siteNow = new Date(Date.now() + siteOffsetMin * 60000);
    var p = function (n) { return String(n).padStart(2, '0'); };
    document.getElementById('post-date').value = siteNow.getUTCFullYear() + '-' + p(siteNow.getUTCMonth() + 1) + '-' + p(siteNow.getUTCDate());
    document.getElementById('post-time').value = p(siteNow.getUTCHours()) + ':' + p(siteNow.getUTCMinutes());
    timeManuallyEdited = true;
    global.syncAttrPills();
    markDirty();
  };

  global.publishNowFromScheduled = function () {
    global.setNowDateTime();
    return global.publishArticle();
  };

  global.pickSeal = function (inputId, val) {
    var el = document.getElementById(inputId);
    if (!el) return;
    el.value = el.value.trim() === val ? '' : val;
    global.syncAttrPills();
    markDirty();
  };

  function syncStatusUI(status, scheduled, savedAt) {
    currentStatus = status || currentStatus;
    form.dataset.status = currentStatus;
    var isPub = currentStatus === 'publish';
    var badge = document.getElementById('post-status-badge');
    if (badge) {
      badge.className = 'tag ' + (isPub ? (scheduled ? 'tag-yellow' : 'tag-green') : 'tag-gray');
      badge.textContent = isPub ? (scheduled ? '定时发布' : '已发布') : '草稿';
    }
    var dg = document.getElementById('btn-draft-group');
    var pg = document.getElementById('btn-pub-group');
    if (dg) dg.classList.toggle('hidden', isPub);
    if (pg) pg.classList.toggle('hidden', !isPub);
    if (savedAt) setPillState('', '已保存 ' + savedAt);
  }

  /* ---------- 宣纸确认框（复用全局 syConfirm）& 弹窗管理 ---------- */
  function askConfirm(title, msg, okText, danger) {
    return global.syConfirm({ title: title, msg: msg, okText: okText, danger: danger });
  }
  global.closeEditorModal = function (id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('active');
  };
  document.querySelectorAll('#insert-image-modal, #insert-link-modal').forEach(function (ov) {
    ov.addEventListener('click', function (e) {
      if (e.target === ov) ov.classList.remove('active');
    });
  });

  /* ---------- 本地 localStorage 防丢草稿箱 ---------- */
  function draftStorageKey(postId) {
    return 'sy_post_draft_' + (postId && String(postId) !== '0' ? postId : 'new');
  }
  function readLocalDraft(key) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function writeLocalDraft() {
    try {
      var snap = {
        title: titleInput.value,
        content: content(),
        category_id: document.getElementById('post-category').value,
        visibility: document.getElementById('permission-select').value,
        date: document.getElementById('post-date').value,
        time: document.getElementById('post-time').value,
        weather: document.getElementById('post-weather').value,
        mood: document.getElementById('post-mood').value,
        tags: (document.getElementById('post-tags') && document.getElementById('post-tags').value) || '',
        excerpt: (document.getElementById('post-excerpt') && document.getElementById('post-excerpt').value) || '',
        baseServerTs: serverTs,
        savedAt: Math.floor(Date.now() / 1000)
      };
      global.localStorage.setItem(draftStorageKey(idInput.value), JSON.stringify(snap));
    } catch (e) {}
  }
  function clearLocalDraft(key) {
    try { global.localStorage.removeItem(key || draftStorageKey(idInput.value)); } catch (e) {}
  }
  function scheduleLocalSave() {
    clearTimeout(localSaveTimer);
    localSaveTimer = setTimeout(writeLocalDraft, 700);
  }

  function checkLocalRecovery() {
    var snap = readLocalDraft(draftStorageKey(idInput.value));
    if (!snap) return;
    var hasDiff = snap.title !== titleInput.value || snap.content !== content();
    var hasText = (snap.title || '').trim() !== '' || (snap.content || '').trim() !== '';
    var sameBase = !serverTs || snap.baseServerTs === serverTs;
    if (hasDiff && hasText && sameBase) {
      var d = new Date(snap.savedAt * 1000);
      var hhmm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      document.getElementById('local-recovery-text').innerHTML =
        '<i class="ph ph-clock-counter-clockwise text-[#8b3a3a]"></i> 检测到本机保留有未同步的书写内容（' + hhmm + '），是否恢复？';
      document.getElementById('local-recovery-banner').classList.remove('hidden');
    }
  }
  global.restoreLocalDraft = function () {
    var snap = readLocalDraft(draftStorageKey(idInput.value));
    document.getElementById('local-recovery-banner').classList.add('hidden');
    if (!snap) return;
    titleInput.value = snap.title || '';
    md.value = snap.content || '';
    if (snap.category_id !== undefined) document.getElementById('post-category').value = snap.category_id;
    if (snap.visibility) { document.getElementById('permission-select').value = snap.visibility; global.togglePasswordField(); }
    if (snap.date && snap.date !== document.getElementById('post-date').value) { document.getElementById('post-date').value = snap.date; timeManuallyEdited = true; }
    if (snap.time && snap.time !== document.getElementById('post-time').value) { document.getElementById('post-time').value = snap.time; timeManuallyEdited = true; }
    if (snap.weather !== undefined) document.getElementById('post-weather').value = snap.weather;
    if (snap.mood !== undefined) document.getElementById('post-mood').value = snap.mood;
    if (snap.tags !== undefined && document.getElementById('post-tags')) document.getElementById('post-tags').value = snap.tags;
    if (snap.excerpt !== undefined && document.getElementById('post-excerpt')) document.getElementById('post-excerpt').value = snap.excerpt;
    dirty = true;
    global.syncAttrPills();
    updateWordCount();
    if (previewMode !== 'none') refreshPreview();
    setPillState('dirty', '已恢复本机暂存 · 待保存');
    showToast('已恢复上次书写内容');
  };
  global.discardLocalDraft = function () {
    clearLocalDraft();
    document.getElementById('local-recovery-banner').classList.add('hidden');
  };

  /* ---------- 保存 / 发布 / 自动保存 ---------- */
  function collect(action, extra) {
    var data = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.name === 'content') return;
      data[el.name] = el.value;
    });
    data.content = content();
    data.action = action;
    if (extra) Object.keys(extra).forEach(function (k) { data[k] = extra[k]; });
    return data;
  }

  function passwordNeedsInput() {
    var vis = document.getElementById('permission-select').value;
    if (vis !== 'password') return false;
    var pw = document.getElementById('password-input');
    return pw && pw.dataset.hasPw !== '1' && !pw.value;
  }

  function save(action, extra) {
    if (saving) return Promise.resolve({ ok: false, busy: true });
    if (action === 'publish' && !titleInput.value.trim()) {
      showToast('请先填写文章标题再发布');
      titleInput.focus();
      return Promise.resolve({ ok: false });
    }
    if (action === 'autosave' && passwordNeedsInput()) {
      setPillState('dirty', '请设置加密口令后保存');
      return Promise.resolve({ ok: false });
    }
    saving = true;
    setPillState('saving', action === 'autosave' ? '自动保存中...' : '保存中...');
    var wasNew = !idInput.value || idInput.value === '0';
    var payload = collect(action, extra);
    if (action === 'publish' && currentStatus !== 'publish' && !timeManuallyEdited && !isFutureTime()) {
      payload.publish_now = '1';
    }

    return apiPost(U.postSave, payload).then(function (res) {
      saving = false;
      if (action !== 'autosave' || !res.ok) {
        if (res.msg) showToast(res.msg);
      }
      if (!res.ok) {
        setPillState('error', '保存未成功');
        return res;
      }
      dirty = false;
      clearTimeout(localSaveTimer);
      clearTimeout(autosaveTimer);
      if (res.updated_ts) serverTs = res.updated_ts;
      if (res.id && String(idInput.value) !== String(res.id)) {
        idInput.value = res.id;
        if (wasNew) clearLocalDraft('sy_post_draft_new');
        setTimeout(function () { loadAttachments(false); }, 0);
        if (global.history && res.edit_url) history.replaceState(null, '', res.edit_url);
      }
      if (res.published_date && res.published_time) {
        var dEl = document.getElementById('post-date'), tEl = document.getElementById('post-time');
        if (dEl) dEl.value = res.published_date;
        if (tEl) tEl.value = res.published_time;
        timeManuallyEdited = false;
      }
      clearLocalDraft();
      var viewLink = document.getElementById('post-view-link');
      if (viewLink && res.url) {
        viewLink.href = res.url;
        viewLink.classList.remove('hidden');
      }
      var pw = document.getElementById('password-input');
      if (pw && document.getElementById('permission-select').value === 'password') {
        if (pw.value) { pw.value = ''; pw.placeholder = '已设置，留空表示不修改'; }
        pw.dataset.hasPw = '1';
      }
      syncStatusUI(res.status, res.scheduled, res.saved_at);
      global.syncAttrPills();
      document.getElementById('local-recovery-banner').classList.add('hidden');
      return res;
    });
  }

  function ensurePostId() {
    var id = idInput.value;
    if (id && id !== '0') return Promise.resolve(id);
    if (ensureDraftPromise) return ensureDraftPromise;
    ensureDraftPromise = save('autosave', { allow_untitled: '1' }).then(function (r) {
      ensureDraftPromise = null;
      return (r && r.ok && r.id) ? String(r.id) : null;
    });
    return ensureDraftPromise;
  }

  global.saveDraft = function () {
    return save(currentStatus === 'publish' ? 'publish' : 'draft');
  };
  global.publishArticle = function () {
    return save('publish');
  };
  global.unpublishArticle = function () {
    askConfirm('转为草稿', '确定将这篇文章撤回为草稿吗？撤回后访客在前台将不再看到它。', '转为草稿', true).then(function (yes) {
      if (yes) save('unpublish');
    });
  };

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(function () {
      if (!dirty || saving) return;
      if (!titleInput.value.trim() && !content().trim()) return;
      save('autosave', { allow_untitled: '1' });
    }, 5000);
  }

  function markDirty() {
    dirty = true;
    setPillState('dirty', '未保存改动');
    updateWordCount();
    scheduleLocalSave();
    scheduleAutosave();
    if (previewMode === 'split') schedulePreview();
  }

  form.addEventListener('input', markDirty);
  form.addEventListener('change', markDirty);
  ['post-date', 'post-time'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', function () { timeManuallyEdited = true; });
      el.addEventListener('change', function () { timeManuallyEdited = true; });
    }
  });
  setInterval(function () {
    if (dirty && !saving && (titleInput.value.trim() || content().trim())) {
      save('autosave', { allow_untitled: '1' });
    }
  }, 30000);
  global.addEventListener('beforeunload', function (e) {
    if (dirty) { writeLocalDraft(); e.preventDefault(); e.returnValue = ''; }
  });


  var ctx = {
    U: U,
    form: form,
    md: md,
    preview: preview,
    pane: pane,
    workspace: workspace,
    dropMask: dropMask,
    idInput: idInput,
    titleInput: titleInput,
    attachList: attachList,
    attachCountEl: attachCountEl,
    pillAttachEl: pillAttachEl,
    content: content,
    askConfirm: askConfirm,
    markDirty: markDirty,
    ensurePostId: ensurePostId,
    writeLocalDraft: writeLocalDraft,
    getPreviewMode: function () { return previewMode; },
    setPreviewMode: function (v) { previewMode = v; },
    nextPreviewSeq: function () { return ++previewSeq; },
    getPreviewSeq: function () { return previewSeq; },
    getPreviewTimer: function () { return previewTimer; },
    setPreviewTimer: function (t) { previewTimer = t; },
    getCachedFiles: function () { return cachedFiles; },
    setCachedFiles: function (arr) { cachedFiles = arr; },
    getLastPos: function () { return lastPos; },
    setLastPos: function (p) { lastPos = p; },
    nextUpCounter: function () { return ++upCounter; },
    getAlbumMediaLoaded: function () { return albumMediaLoaded; },
    setAlbumMediaLoaded: function (v) { albumMediaLoaded = v; },
    getDriveMediaLoaded: function () { return driveMediaLoaded; },
    setDriveMediaLoaded: function (v) { driveMediaLoaded = v; },
    schedulePreview: function () { if (ctx._schedulePreview) ctx._schedulePreview(); },
    saveCursor: function () { if (ctx._saveCursor) ctx._saveCursor(); },
    insertMdText: function (t) { if (ctx._insertMdText) ctx._insertMdText(t); },
    loadAttachments: function (a, b) { if (ctx._loadAttachments) ctx._loadAttachments(a, b); }
  };
  global.SYPostEdit = ctx;

  function schedulePreview() { ctx.schedulePreview(); }
  function loadAttachments(a, b) { ctx.loadAttachments(a, b); }

  /* ---------- 快捷键与初始化 ---------- */
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      global.saveDraft();
    }
    if (e.key === 'Escape') {
      if (global.syConfirm && document.getElementById('sy-dialog-overlay') && document.getElementById('sy-dialog-overlay').classList.contains('is-open')) return;
      var aiOverlay = document.getElementById('ai-drawer-overlay');
      if (aiOverlay && aiOverlay.classList.contains('active')) { global.closeAiDrawer(); return; }
      if (document.getElementById('insert-image-modal').classList.contains('active')) { global.closeEditorModal('insert-image-modal'); return; }
      if (document.getElementById('insert-link-modal').classList.contains('active')) { global.closeEditorModal('insert-link-modal'); return; }
      if (document.body.classList.contains('editor-focus-mode')) global.toggleFocusMode();
    }
  });

  ['modal-link-text', 'modal-link-url'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); global.confirmInsertLink(); } });
  });
  ['modal-img-url', 'modal-img-alt'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); global.confirmInsertImageUrl(); } });
  });


  if (global.SYAdmin) {
    SYAdmin.register({
      click: {
        'pe-restore-draft': function () { global.restoreLocalDraft(); },
        'pe-discard-draft': function () { global.discardLocalDraft(); },
        'pe-save-draft': function () { global.saveDraft(); },
        'pe-publish': function () { global.publishArticle(); },
        'pe-unpublish': function () { global.unpublishArticle(); },
        'pe-toggle-attr': function (el) { global.toggleAttrPanel(el.dataset.focus || ''); },
        'pe-toggle-split': function () { global.toggleSplitPreview(); },
        'pe-toggle-full': function () { global.toggleFullPreview(); },
        'pe-toggle-focus': function () { global.toggleFocusMode(); },
        'pe-open-ai': function () { global.openAiDrawer(); },
        'pe-close-ai': function () { global.closeAiDrawer(); },
        'pe-clear-ai': function () { global.clearAiResult(); },
        'pe-ai-task': function (el) { global.selectAiTask(el.dataset.task); },
        'pe-ai-refresh-sel': function () { global.refreshAiSelection(); },
        'pe-ai-revise-full': function () { global.toggleAiReviseFull(); },
        'pe-ai-run': function () { global.runAiAssist(); },
        'pe-ai-view': function (el) { global.switchAiResultView(el.dataset.view); },
        'pe-ai-apply': function (el) { global.applyAiResult(el.dataset.mode); },
        'pe-ai-undo': function () { global.undoLastAiApply(); },
        'pe-ai-apply-meta': function () { global.applyAiMetaResult(); },
        'pe-ai-copy': function () { global.copyAiResult(); },
        'pe-fmt': function (el) { global.fmt(el.dataset.fmt); },
        'pe-open-link': function () { global.openLinkModal(); },
        'pe-confirm-link': function () { global.confirmInsertLink(); },
        'pe-open-image': function () { global.openImageModal(); },
        'pe-open-drive-media': function () { global.openDriveMediaModal(); },
        'pe-img-tab': function (el) { global.switchImgModalTab(el.dataset.imgtab, el); },
        'pe-confirm-img-url': function () { global.confirmInsertImageUrl(); },
        'pe-load-drive-media': function () { global.loadPostMediaDrive(); },
        'pe-close-modal': function (el) { global.closeEditorModal(el.dataset.target); },
        'pe-pick-seal': function (el) { global.pickSeal(el.dataset.input, el.dataset.val); },
        'pe-set-now': function () { global.setNowDateTime(); },
        'pe-publish-now': function () { global.publishNowFromScheduled(); }
      },
      change: {
        'pe-sync-pills': function () { global.syncAttrPills(); },
        'pe-toggle-pwd': function () { global.togglePasswordField(); global.syncAttrPills(); },
        'pe-upload-img-modal': function (el) { global.uploadFromImageModal(el.files); el.value = ''; },
        'pe-load-albums': function (el) { global.loadPostMediaAlbums(el.value); },
        'pe-load-drive-media': function () { global.loadPostMediaDrive(); },
        'pe-upload-attachments': function (el) { global.uploadAttachments(el.files); el.value = ''; }
      },
      input: {
        'pe-sync-pills': function () { global.syncAttrPills(); }
      }
    });
  }

  ctx._init = function () {
    global.syncAttrPills();
    updateWordCount();
    checkLocalRecovery();
    loadAttachments(false);
  };
})(window);
