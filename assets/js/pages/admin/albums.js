/* 相册管理 页面脚本（接入数据库与存储） */
(function (global) {
  var U = SY.api;
  var ROOT = (document.getElementById('album-fullpath') || {}).textContent || '/albums/';
  /* 保存后刷新，但停留在当前页签 */
  function currentTab() { var p = document.querySelector('.tab-panel.active'); return p ? p.id.replace('tab-', '') : 'album'; }
  function goTab(tab) { var u = new URL(location.href); u.searchParams.set('tab', tab || currentTab()); u.hash = ''; location.href = u.toString(); }
  function reload(res, tab) { syReload(res, 600, function () { goTab(tab); }); }
  var checked = function (scope) { return SYAdmin.batch.checked(scope, scope + ' input[type="checkbox"]:checked'); };
  function joinPath() { return ('/' + Array.prototype.join.call(arguments, '/') + '/').replace(/\/+/g, '/'); }
  global.toggleAll = function (cb, scope) {
    SYAdmin.batch.toggleAll(cb, scope, scope + ' tbody input[type="checkbox"], ' + scope + ' .photo-checkbox');
  };

  /* ---------- 分类 ---------- */
  global.updateCatPathPreview = function () {
    var pEl = document.getElementById('cat-path');
    var sEl = document.getElementById('cat-slug');
    var prev = document.getElementById('cat-path-preview');
    if (!prev) return;
    var p = (pEl && pEl.value.trim()) || (sEl && sEl.value.trim());
    prev.textContent = p ? joinPath(ROOT, p) : joinPath(ROOT, '自动生成');
  };
  global.openCategoryModal = function (id) {
    var f = document.getElementById('cat-form');
    if (!f) return;
    f.reset();
    set('cat-id', id || '');
    if (id) {
      var tr = document.querySelector('#tab-category tr[data-id="' + id + '"]');
      if (!tr) return;
      document.getElementById('cat-modal-title').textContent = '编辑相册分类';
      set('cat-name', tr.dataset.name);
      set('cat-slug', tr.dataset.slug);
      set('cat-order', tr.dataset.sort);
      set('cat-path', tr.dataset.path);
    } else {
      document.getElementById('cat-modal-title').textContent = '新增相册分类';
      set('cat-order', String(document.querySelectorAll('#tab-category tbody tr[data-id]').length + 1));
    }
    global.updateCatPathPreview();
    document.getElementById('category-modal').classList.add('active');
    setTimeout(function () { document.getElementById('cat-name').focus(); }, 30);
  };
  global.saveCategoryModal = function () {
    apiPost(U.albumCatSave, {
      id: v('cat-id'),
      name: v('cat-name'),
      slug: v('cat-slug'),
      sort: v('cat-order'),
      path: v('cat-path')
    }).then(function (r) { reload(r, 'category'); });
    return false;
  };
  global.deleteCats = function (ids) {
    syConfirm({ title: '删除分类', msg: '确定删除分类吗？其下的相册会变为「未分类」，照片不受影响。', okText: '删除', danger: true }).then(function (yes) {
      if (yes) apiPost(U.albumCatDelete, { ids: ids }).then(function (r) { reload(r); });
    });
  };
  global.batchDeleteAlbumCategories = function () {
    var ids = checked('#tab-category tbody');
    if (!ids.length) { showToast('请先勾选分类'); return; }
    global.deleteCats(ids.join(','));
  };
  function v(id) { return document.getElementById(id).value; }
  function set(id, val) { document.getElementById(id).value = val == null ? '' : val; }

  /* ---------- 相册 ---------- */
  var form = document.getElementById('album-form');
  global.updateAlbumPath = function () {
    var opt = form.category_id.options[form.category_id.selectedIndex];
    var sub = form.subdir.value.trim() || form.slug.value.trim() || '（自动生成）';
    document.getElementById('album-fullpath').textContent = joinPath(ROOT, opt ? opt.dataset.path : '', sub);
  };
  var rootText = ROOT;
  global.toggleAlbumPassword = function () {
    document.getElementById('album-password-group').classList.toggle('hidden', form.visibility.value !== 'password');
  };
  global.generatePassword = function () {
    var s = 'abcdefghjkmnpqrstuvwxyz23456789', out = '';
    var arr = new Uint32Array(8); (global.crypto || global.msCrypto).getRandomValues(arr);
    for (var i = 0; i < 8; i++) out += s[arr[i] % s.length];
    document.getElementById('album-password').value = out;
    showToast('已生成：' + out + '（请记下来告诉访客）');
  };
  global.openAlbumModal = function (d) {
    form.reset();
    d = d || {};
    ['id', 'title', 'slug', 'category_id', 'subdir', 'date', 'time', 'visibility', 'location', 'description', 'cover_url', 'cover_photo_id', 'sort'].forEach(function (k) {
      if (d[k] !== undefined && d[k] !== null && form[k]) form[k].value = d[k];
    });
    if (!d.id) {
      form.id.value = '';
      form.cover_photo_id.value = '0';
      var now = new Date();
      var pad = function (n) { return (n < 10 ? '0' : '') + n; };
      if (form.date) form.date.value = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
      if (form.time) form.time.value = pad(now.getHours()) + ':' + pad(now.getMinutes());
    }
    var delBtn = document.getElementById('album-delete-btn');
    if (delBtn) delBtn.classList.toggle('hidden', !d.id);
    document.getElementById('album-modal-title').textContent = d.id ? '编辑相册' : '新建相册';
    global.toggleAlbumPassword();
    document.getElementById('album-cover-img').src = d.cover || (SY.assets + 'images/placeholder.svg');
    document.getElementById('album-password').placeholder = d.visibility === 'password' ? '已设置，留空表示不修改' : '至少 4 位';
    global.toggleAlbumPassword();
    ROOT = rootText; global.updateAlbumPath();
    document.getElementById('album-modal').classList.add('active');
  };
  global.deleteEditingAlbum = function () {
    var id = form.id.value;
    if (!id) return;
    global.closeModal('album-modal');
    global.deleteAlbums(id);
  };
  global.editAlbum = function (btn) { global.openAlbumModal(JSON.parse(btn.closest('.album-card-item').dataset.json)); };
  global.saveAlbum = function (f) {
    var d = {};
    Array.prototype.forEach.call(f.elements, function (el) { if (el.name) d[el.name] = el.value; });
    var isNew = !d.id;
    apiPost(U.albumSave, d).then(function (r) {
      if (r.ok && isNew && r.id) {
        showToast(r.msg);
        setTimeout(function () {
          var u = new URL(location.href);
          u.searchParams.set('tab', 'album');
          u.searchParams.set('just_album', String(r.id));
          u.hash = '';
          location.href = u.toString();
        }, 450);
        return;
      }
      reload(r, currentTab() === 'photo' ? 'photo' : 'album');
    });
    return false;
  };
  global.deleteAlbums = function (ids) {
    syConfirm({
      title: '删除相册',
      msg: '确定删除相册及照片数据库记录、评论吗？默认仅移除数据库记录与系统缩略图。',
      checkboxLabel: '同时删除存储桶中的照片原图（谨慎：将永久移除未被引用的原图文件）',
      okText: '确定删除',
      danger: true
    }).then(function (res) {
      if (res && res.confirmed) {
        apiPost(U.albumDelete, { ids: ids, delete_source: res.checked ? '1' : '0' }).then(function (r) { reload(r); });
      }
    });
  };
  global.batchDeleteAlbums = function () {
    var ids = checked('#album-card-grid');
    if (!ids.length) { showToast('请先勾选相册'); return; }
    global.deleteAlbums(ids.join(','));
  };

  /* ---------- 照片上传：使用 SYAdmin.uploader ---------- */
  var photoUploader = SYAdmin.uploader.create({
    queueBoxId: 'upload-queue',
    retryBtnId: 'upload-start',
    noRetryMsg: '没有需要重试的照片',
    accept: function (f) {
      if (!/^image\//.test(f.type)) { showToast(f.name + ' 不是图片，已跳过'); return false; }
      return true;
    },
    formatState: function (q) {
      return {
        wait: '等待中',
        uploading: '上传中 ' + (q.pct || 0) + '%',
        processing: '服务器处理中（生成缩略图与读取 EXIF）…',
        done: '已完成',
        error: q.msg || '失败'
      }[q.state] || '';
    },
    beforeStart: function () {
      var albumId = document.getElementById('upload-album').value;
      if (!albumId) { showToast('请先选择一个相册'); return false; }
      return { albumId: albumId };
    },
    uploadItem: function (q, ctx, helpers) {
      var fd = new FormData();
      fd.append('album_id', ctx.albumId);
      fd.append('file', q.file);
      return helpers.xhr(
        'POST',
        U.photoUpload,
        fd,
        { 'X-CSRF-Token': SY.csrf, 'Accept': 'application/json' },
        function (_l, _t, p) { if (q.state === 'uploading') { q.pct = p; helpers.render(); } },
        function () { q.state = 'processing'; q.pct = 100; helpers.render(); }
      ).then(function (x) {
        if (!x) return { ok: false, msg: '网络错误' };
        try { return JSON.parse(x.responseText); }
        catch (e) { return { ok: false, msg: '服务器返回异常（' + x.status + '），文件可能超过了上传上限' }; }
      });
    },
    onAllDone: function (ok, fail) {
      showToast('上传完成：成功 ' + ok + ' 张' + (fail ? '，失败 ' + fail + ' 张（可点重试）' : ''));
    }
  });
  global.updateUploadPath = function () {
    var s = document.getElementById('upload-album');
    var o = s && s.options[s.selectedIndex];
    document.getElementById('upload-path-display').textContent = (o && o.value && o.dataset && o.dataset.path) ? o.dataset.path : '—';
    if (global.syncAlbumImportTarget) global.syncAlbumImportTarget();
  };
  global.openUploadModal = function () {
    photoUploader.reset();
    if (global.resetAlbumStorageBrowser) global.resetAlbumStorageBrowser();
    if (global.filterUploadAlbums) global.filterUploadAlbums();
    else global.updateUploadPath();
    SYAdmin.modal.open('upload-modal');
  };
  global.openUploadForAlbum = function (albumId, catId) {
    photoUploader.reset();
    if (global.resetAlbumStorageBrowser) global.resetAlbumStorageBrowser();
    var catEl = document.getElementById('upload-cat');
    var albEl = document.getElementById('upload-album');
    if (catEl) {
      catEl.value = (catId !== undefined && catId !== null && String(catId) !== '') ? String(catId) : '';
    }
    if (global.filterUploadAlbums) global.filterUploadAlbums();
    if (albEl && albumId) {
      albEl.value = String(albumId);
    }
    global.updateUploadPath();
    SYAdmin.modal.open('upload-modal');
  };
  global.closeUploadModal = function () {
    var didStorage = !!(global.SY_ALBUM_IMPORT_STATE && global.SY_ALBUM_IMPORT_STATE.didImport);
    var isImporting = !!(global.SY_ALBUM_IMPORT_STATE && global.SY_ALBUM_IMPORT_STATE.importing);
    var finish = function () {
      SYAdmin.modal.close('upload-modal');
      if (didStorage || photoUploader.hasDone()) {
        var u = new URL(location.href); u.searchParams.set('tab', 'photo'); u.searchParams.set('album', document.getElementById('upload-album').value); u.searchParams.delete('page'); location.href = u.toString();
      }
    };
    if (!photoUploader.isRunning() && !isImporting) { finish(); return; }
    syConfirm({ title: '停止并关闭', msg: '还有照片正在上传或导入，确定关闭窗口吗？', okText: '关闭', danger: true }).then(function (yes) {
      if (yes) finish();
    });
  };
  global.queuePhotos = function (files) {
    var albEl = document.getElementById('upload-album');
    if (!albEl || !albEl.value) {
      showToast('当前分类下暂无相册，请先选择其他分类或新建相册');
      return;
    }
    photoUploader.enqueue(files);
  };
  global.uploadWithProgress = function (url, fd, onPct, onUploaded) {
    return SYAdmin.uploader.xhr(
      'POST',
      url,
      fd,
      { 'X-CSRF-Token': SY.csrf, 'Accept': 'application/json' },
      function (_l, _t, pct) { if (onPct) onPct(pct); },
      onUploaded
    ).then(function (x) {
      if (!x) return { ok: false, msg: '网络错误' };
      try { return JSON.parse(x.responseText); }
      catch (e) { return { ok: false, msg: '服务器返回异常（' + x.status + '），文件可能超过了上传上限' }; }
    });
  };
  global.startPhotoUpload = function (retryFailed) { photoUploader.start(retryFailed); };
  var drop = document.getElementById('photo-drop');
  if (drop) {
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('drag-over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('drag-over'); }); });
    drop.addEventListener('drop', function (e) { global.queuePhotos(e.dataTransfer.files); });
  }

  /* ---------- 照片编辑 / 封面 / 删除 / 移动 / 排序 ---------- */
  var EXIF_LABEL = { camera: '相机', lens: '镜头', aperture: '光圈', shutter: '快门', iso: 'ISO', focal: '焦距', taken: '拍摄于' };
  global.openEditPhotoModal = function (item) {
    var d = JSON.parse(item.dataset.json);
    set('edit-photo-id', d.id); set('edit-photo-title', d.title); set('edit-photo-desc', d.description);
    document.getElementById('edit-photo-thumb').src = d.thumb;
    var parts = [];
    Object.keys(EXIF_LABEL).forEach(function (k) { if (d.exif[k]) parts.push(EXIF_LABEL[k] + ' ' + d.exif[k]); });
    document.getElementById('edit-photo-exif').textContent = (d.w ? d.w + '×' + d.h + ' · ' : '') + d.size + (parts.length ? ' · ' + parts.join(' · ') : ' · 未读取到 EXIF');
    document.getElementById('edit-photo-modal').classList.add('active');
  };
  global.savePhotoEdit = function () {
    apiPost(U.photoSave, { id: v('edit-photo-id'), title: v('edit-photo-title'), description: v('edit-photo-desc') }).then(function (r) { reload(r); });
  };
  global.setCover = function (id) { apiPost(U.photoCover, { id: id }).then(function (r) { reload(r); }); };
  global.togglePhotoHidden = function (id, btn) {
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    apiPost(U.photoToggleHidden, { id: id }).then(function (r) {
      btn.disabled = false;
      if (!r || !r.ok) {
        showToast((r && r.msg) || '切换失败', 'err');
        return;
      }
      var rawHidden = (r.data && r.data.is_hidden !== undefined) ? r.data.is_hidden : r.is_hidden;
      var hidden = !!Number(rawHidden || 0);
      var card = btn.closest('.admin-photo');
      if (card) {
        card.classList.toggle('is-photo-hidden', hidden);
        card.dataset.hidden = hidden ? '1' : '0';
        try {
          var pj = JSON.parse(card.dataset.json || '{}');
          pj.is_hidden = hidden ? 1 : 0;
          card.dataset.json = JSON.stringify(pj);
        } catch (e) {}
        var badge = card.querySelector('.photo-hidden-badge');
        if (badge) badge.classList.toggle('hidden', !hidden);
      }
      btn.classList.toggle('is-hidden', hidden);
      btn.title = hidden ? '当前已隐藏，点击恢复前台显示' : '点击在前台隐藏此照片';
      btn.setAttribute('aria-label', hidden ? '恢复前台显示' : '在前台隐藏');
      btn.innerHTML = '<i class="ph ' + (hidden ? 'ph-eye-slash' : 'ph-eye') + '"></i>';
      showToast(r.msg || (hidden ? '照片已设为隐藏' : '照片已恢复显示'));
    }, function () {
      btn.disabled = false;
      showToast('网络请求失败', 'err');
    });
  };
  global.deleteSinglePhoto = function (id, title) {
    syConfirm({
      title: '删除照片',
      msg: '确定删除照片「' + (title || '#' + id) + '」吗？默认仅移除数据库记录与系统缩略图。',
      checkboxLabel: '同时删除存储桶中的源文件（谨慎：将永久移除未被引用的原图）',
      okText: '删除',
      danger: true
    }).then(function (res) {
      if (res && res.confirmed) {
        apiPost(U.photoDelete, { ids: String(id), delete_source: res.checked ? '1' : '0' }).then(function (r) { reload(r); });
      }
    });
  };
  global.batchDeletePhotos = function () {
    var ids = checked('#photo-grid');
    if (!ids.length) { showToast('请先勾选照片'); return; }
    syConfirm({
      title: '批量删除照片',
      msg: '确定删除选中的 ' + ids.length + ' 张照片吗？默认仅移除数据库记录与系统缩略图。',
      checkboxLabel: '同时删除存储桶中的源文件（谨慎：将永久移除未被引用的原图）',
      okText: '确定删除',
      danger: true
    }).then(function (res) {
      if (res && res.confirmed) {
        apiPost(U.photoDelete, { ids: ids.join(','), delete_source: res.checked ? '1' : '0' }).then(function (r) { reload(r); });
      }
    });
  };
  global.batchMovePhotos = function () {
    var ids = checked('#photo-grid');
    if (!ids.length) { showToast('请先勾选照片'); return; }
    var hint = document.getElementById('move-count-hint');
    if (hint) hint.textContent = '已选中 ' + ids.length + ' 张照片，请选择目标相册：';
    document.getElementById('move-modal').classList.add('active');
  };
  global.doMovePhotos = function () {
    apiPost(U.photoMove, { ids: checked('#photo-grid').join(','), album_id: v('move-target') }).then(function (r) { reload(r); });
  };
  /* 拖拽排序 */
  var grid = document.getElementById('photo-grid'), dragEl = null;
  if (grid && grid.dataset.sortable) {
    grid.addEventListener('dragstart', function (e) { dragEl = e.target.closest('.admin-photo'); if (dragEl) dragEl.classList.add('dragging'); });
    grid.addEventListener('dragover', function (e) {
      e.preventDefault();
      var over = e.target.closest('.admin-photo');
      if (!dragEl || !over || over === dragEl) return;
      var r = over.getBoundingClientRect();
      grid.insertBefore(dragEl, (e.clientX - r.left) > r.width / 2 ? over.nextSibling : over);
    });
    grid.addEventListener('dragend', function () {
      if (!dragEl) return;
      dragEl.classList.remove('dragging'); dragEl = null;
      var ids = Array.prototype.map.call(grid.querySelectorAll('.admin-photo'), function (el) { return el.dataset.id; });
      apiPost(U.photoSort, { ids: ids.join(',') }).then(function (r) { showToast(r.msg); });
    });
  }
})(window);

/* ===== 第 1 轮反馈新增：筛选 / 目录选择器 / 封面选择器 ===== */
(function (global) {
  'use strict';
  var albumCfg = global.SY_ALBUM || (typeof global.readJsonConfig === 'function' ? global.readJsonConfig('sy-album-config') : null) || {};
  global.SY_ALBUM = albumCfg;
  var ROOT_DIR = albumCfg.root || '/albums/';
  var STORE_ID = albumCfg.storeId || 0;
  function $(id) { return document.getElementById(id); }
  function openModal(id) { SYAdmin.modal.open(id); }
  function closeModal(id) { SYAdmin.modal.close(id); }
  function norm(p) { return SYAdmin.normDir(p); }

  /* ---------- 相册管理：分类 + 权限 + 关键词筛选，每页 12 个 ---------- */
  var PER = 12;
  global.renderAlbumCards = function (page) {
    var grid = $('album-card-grid'); if (!grid) return;
    var c = $('af-cat') ? $('af-cat').value : '';
    var v = $('af-vis') ? $('af-vis').value : '';
    var q = $('af-q') ? $('af-q').value.trim().toLowerCase() : '';
    var items = Array.prototype.slice.call(grid.querySelectorAll('.album-card-item'));
    var hit = items.filter(function (el) {
      return (c === '' || el.dataset.cat === c)
        && (v === '' || el.dataset.vis === v)
        && (!q || (el.dataset.search || '').indexOf(q) > -1);
    });
    var pages = Math.max(1, Math.ceil(hit.length / PER));
    page = Math.min(Math.max(1, page || 1), pages);
    items.forEach(function (el) { el.style.display = 'none'; var cb = el.querySelector('.cover-checkbox'); if (cb && hit.indexOf(el) < 0) cb.checked = false; });
    hit.slice((page - 1) * PER, page * PER).forEach(function (el) { el.style.display = ''; });
    $('album-count-text').textContent = '共 ' + hit.length + ' 个相册';
    $('af-empty').classList.toggle('hidden', hit.length > 0);
    var hasFilter = Boolean(c !== '' || v !== '' || q !== '');
    if ($('af-reset-top')) $('af-reset-top').classList.toggle('hidden', !hasFilter);
    if ($('af-reset-btn')) $('af-reset-btn').classList.toggle('hidden', !(hasFilter && items.length > 0));
    var pg = $('album-pagination'), CN = '零壹贰叁肆伍陆柒捌玖拾';
    function cn(n) { return n <= 10 ? CN[n] : (n < 20 ? '拾' + (n % 10 ? CN[n % 10] : '') : String(n)); }
    pg.innerHTML = '';
    if (global.syUpdateBatchCounts) global.syUpdateBatchCounts();
    if (pages <= 1) return;
    function link(txt, p, cls) {
      var s = document.createElement('span'); s.className = 'pagination-link' + (cls ? ' ' + cls : ''); s.textContent = txt;
      if (!cls) s.onclick = function () { global.renderAlbumCards(p); $('tab-album').scrollIntoView({ behavior: 'smooth' }); };
      pg.appendChild(s);
    }
    link('上一页', page - 1, page === 1 ? 'disabled' : '');
    for (var i = 1; i <= pages; i++) link('【 ' + cn(i) + ' 】', i, i === page ? 'active' : '');
    link('下一页', page + 1, page === pages ? 'disabled' : '');
  };
  global.onPhotoCatChange = function (sel) {
    var albumSel = $('photo-filter-album');
    if (albumSel) albumSel.value = '0';
    if (global.sySyncSelects) global.sySyncSelects();
    if (sel && sel.form) sel.form.submit();
  };
  global.resetAlbumFilters = function () {
    if ($('af-cat')) $('af-cat').value = '';
    if ($('af-vis')) $('af-vis').value = '';
    if ($('af-q')) $('af-q').value = '';
    if (global.sySyncSelects) global.sySyncSelects();
    global.renderAlbumCards(1);
  };
  global.toggleAlbumBatchMode = function (force) {
    var tab = $('tab-album');
    if (!tab) return;
    var on = typeof force === 'boolean' ? force : !tab.classList.contains('is-batch-mode');
    tab.classList.toggle('is-batch-mode', on);
    if (!on) {
      var allCb = $('album-batch-all');
      if (allCb) allCb.checked = false;
      document.querySelectorAll('#album-card-grid .cover-checkbox').forEach(function (c) { c.checked = false; });
    }
    if (global.syUpdateBatchCounts) global.syUpdateBatchCounts();
  };
  global.toggleAlbumChecks = function (cb) {
    document.querySelectorAll('#album-card-grid .album-card-item').forEach(function (el) {
      if (el.style.display !== 'none') { var c = el.querySelector('.cover-checkbox'); if (c) c.checked = cb.checked; }
    });
    if (global.syUpdateBatchCounts) global.syUpdateBatchCounts();
  };
  var albumCardGrid = $('album-card-grid');
  if (albumCardGrid) {
    albumCardGrid.addEventListener('click', function (e) {
      var tab = $('tab-album');
      if (!tab || !tab.classList.contains('is-batch-mode')) return;
      var cover = e.target.closest('.album-card-cover');
      if (!cover || e.target.classList.contains('cover-checkbox')) return;
      var cb = cover.querySelector('.cover-checkbox');
      if (cb) {
        cb.checked = !cb.checked;
        if (global.syUpdateBatchCounts) global.syUpdateBatchCounts();
      }
    });
  }

  /* ---------- 上传照片：分类 → 相册 联动（真正重建选项，兼容所有浏览器原生 select） ---------- */
  var allUploadAlbums = null;
  function ensureUploadAlbumCache() {
    var sel = $('upload-album');
    if (!sel || allUploadAlbums !== null) return;
    allUploadAlbums = Array.prototype.map.call(sel.options, function (o) {
      return { value: o.value, text: o.textContent, cat: o.dataset.cat || '0', path: o.dataset.path || '' };
    });
  }
  global.filterUploadAlbums = function () {
    var catEl = $('upload-cat'), sel = $('upload-album');
    if (!catEl || !sel) return;
    ensureUploadAlbumCache();
    var c = catEl.value;
    var prevVal = sel.value;
    var matched = allUploadAlbums.filter(function (it) {
      return c === '' || it.cat === c;
    });
    sel.innerHTML = '';
    if (!matched.length) {
      var emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.disabled = true;
      emptyOpt.selected = true;
      emptyOpt.textContent = '该分类下暂无相册';
      sel.appendChild(emptyOpt);
      sel.value = '';
    } else {
      matched.forEach(function (it) {
        var opt = document.createElement('option');
        opt.value = it.value;
        opt.textContent = it.text;
        opt.dataset.cat = it.cat;
        opt.dataset.path = it.path;
        sel.appendChild(opt);
      });
      var keepPrev = matched.some(function (it) { return it.value === prevVal; });
      sel.value = keepPrev ? prevVal : matched[0].value;
    }
    global.updateUploadPath();
  };

  /* ---------- 分类存储路径：目录选择器（使用 SYAdmin.pathBrowser） ---------- */
  var targetInput = null;
  global.openPathBrowser = function (inputId) {
    if (!STORE_ID) { showToast('相册还没有绑定存储，请先到「存储设置」绑定'); return; }
    targetInput = $(inputId);
    var baseDir = ROOT_DIR;
    if (inputId === 'album-subdir') {
      var f = $('album-form'), opt = f.category_id.options[f.category_id.selectedIndex];
      baseDir = norm(norm(ROOT_DIR) + ((opt && opt.dataset.path) || ''));
    }
    var v = targetInput.value.trim();
    SYAdmin.pathBrowser.open({
      storageId: STORE_ID,
      baseDir: baseDir,
      startDir: norm(baseDir) + (v ? v.replace(/^\/+/, '') : ''),
      itemClass: 'browser-item',
      requireSubdir: true,
      onSelect: function (relPath) {
        targetInput.value = relPath;
        targetInput.dispatchEvent(new Event('input'));
      }
    });
  };
  global.browserUp = function () { SYAdmin.pathBrowser.up(); };
  global.createNewFolder = function () { SYAdmin.pathBrowser.mkdir(); };
  global.selectCurrentPath = function () { SYAdmin.pathBrowser.select(); };

  /* ---------- 封面选择器 ---------- */
  var coverSrc = 'album';
  global.openCoverPicker = function () {
    openModal('cover-modal');
    var form = $('album-form');
    var hasAlbum = form.id.value && form.id.value !== '0';
    var tabs = document.querySelectorAll('#cover-modal .tab-btn');
    tabs[0].style.display = hasAlbum ? '' : 'none';
    global.loadCovers(hasAlbum ? 'album' : 'drive', hasAlbum ? tabs[0] : tabs[1]);
  };
  global.loadCovers = function (src, btn) {
    coverSrc = src;
    if (btn) document.querySelectorAll('#cover-modal .tab-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
    $('cover-search-wrap').classList.toggle('hidden', src !== 'drive');
    var grid = $('cover-grid');
    grid.innerHTML = '<p class="text-sm text-hint font-hand">读取中...</p>';
    var form = $('album-form');
    apiPost(SY.api.albumCoverOptions, { source: src, album_id: form.id.value || 0, q: src === 'drive' ? $('cover-search').value : '' }).then(function (r) {
      grid.innerHTML = '';
      if (!r.ok) { grid.textContent = r.msg; return; }
      if (!r.items.length) grid.innerHTML = '<p class="text-sm text-hint font-hand">' + (src === 'drive' ? '网盘里没有找到图片' : '这个相册还没有照片') + '</p>';
      $('cover-hint').textContent = src === 'drive' ? '提示：选择网盘里「私有 / 加密」的图片做封面时，访客将看不到封面图。' : '';
      r.items.forEach(function (it) {
        var cell = document.createElement('button'); cell.type = 'button'; cell.className = 'cover-cell';
        cell.innerHTML = '<img loading="lazy" alt=""><span></span>' + (it.public ? '' : '<em class="cover-lock"><i class="ph ph-lock"></i></em>');
        cell.querySelector('img').src = it.thumb;
        cell.querySelector('span').textContent = it.name + (it.sub ? ' · ' + it.sub : '');
        cell.onclick = function () {
          if (src === 'album') { form.cover_photo_id.value = it.id; form.cover_url.value = ''; }
          else { form.cover_photo_id.value = '0'; form.cover_url.value = it.value; }
          $('album-cover-img').src = it.thumb;
          closeModal('cover-modal');
          showToast('已选为封面，保存相册后生效');
        };
        grid.appendChild(cell);
      });
    });
  };
  global.clearCover = function () {
    var form = $('album-form');
    form.cover_photo_id.value = '0'; form.cover_url.value = '';
    $('album-cover-img').src = SY.assets + 'images/placeholder.svg';
    closeModal('cover-modal');
  };

  /* 新建相册保存后提示立刻上传照片 */
  var justAlbumData = null;
  global.confirmAfterAlbumUpload = function () {
    closeModal('after-album-modal');
    if (justAlbumData && global.openUploadForAlbum) {
      global.openUploadForAlbum(justAlbumData.id, justAlbumData.category_id || 0);
    }
  };

  /* ---------- 从存储串行导入照片（优先浏览器 Canvas 800px 缩略图，跨域受限自动降级服务端） ---------- */
  var impState = {
    sid: STORE_ID,
    boundSid: STORE_ID,
    defaultRoot: ROOT_DIR,
    path: ROOT_DIR,
    loaded: false,
    importing: false,
    didImport: false,
    itemsByPath: {},
    dirItems: [],
    fileItems: [],
    sortKey: 'name',
    sortDir: 'asc'
  };
  global.SY_ALBUM_IMPORT_STATE = impState;
  function renderAlbumCrumbs(path, onClick) {
    var box = $('album-browse-crumbs');
    if (!box) return;
    box.innerHTML = '';
    var rootBtn = document.createElement('button');
    rootBtn.type = 'button';
    rootBtn.className = 'sp-crumb-btn';
    rootBtn.textContent = '/ 根目录';
    rootBtn.onclick = function () { onClick('/'); };
    box.appendChild(rootBtn);
    var segs = String(path || '/').split('/').filter(Boolean);
    var acc = '/';
    segs.forEach(function (seg) {
      acc += seg + '/';
      var sep = document.createElement('span');
      sep.className = 'sp-crumb-sep';
      sep.textContent = '/';
      box.appendChild(sep);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sp-crumb-btn';
      b.textContent = seg;
      (function (tp) { b.onclick = function () { onClick(tp); }; })(acc);
      box.appendChild(b);
    });
  }
  function updateAlbumImportSelInfo() {
    if (impState.importing) return;
    var n = document.querySelectorAll('#album-browse-tbody input.sp-img-chk:checked').length;
    var el = $('album-import-progress');
    if (el) el.textContent = n ? ('已选择 ' + n + ' 张照片') : '未选择照片';
  }
  function getAlbumImportTargetPath() {
    var albSel = $('upload-album');
    var albOpt = albSel && albSel.selectedIndex >= 0 ? albSel.options[albSel.selectedIndex] : null;
    if (albOpt && albOpt.value && albOpt.dataset && albOpt.dataset.path) {
      return norm(albOpt.dataset.path);
    }
    var catSel = $('upload-cat');
    var catOpt = catSel && catSel.selectedIndex >= 0 ? catSel.options[catSel.selectedIndex] : null;
    var catSub = (catOpt && catOpt.dataset && catOpt.dataset.path) ? catOpt.dataset.path.replace(/^\/+/, '') : '';
    return catSub ? norm(norm(ROOT_DIR) + catSub) : norm(ROOT_DIR);
  }
  global.syncAlbumImportTarget = function () {
    if (!impState.sid || impState.sid !== impState.boundSid) return;
    var targetPath = getAlbumImportTargetPath();
    var stPane = $('album-pane-storage');
    var inStorage = stPane && !stPane.classList.contains('hidden');
    if (inStorage) {
      if (!impState.loaded || norm(impState.path) !== targetPath) {
        global.albumBrowseDir(targetPath);
      }
    } else if (norm(impState.path) !== targetPath) {
      impState.path = targetPath;
      impState.loaded = false;
    }
  };
  global.resetAlbumStorageBrowser = function () {
    var stSel = $('album-browse-storage');
    var defaultSid = impState.boundSid || (stSel ? Number(stSel.value || 0) : 0);
    if (stSel && defaultSid) stSel.value = String(defaultSid);
    impState.sid = defaultSid;
    impState.path = getAlbumImportTargetPath();
    impState.loaded = false;
    impState.didImport = false;
    impState.importing = false;
    global.switchAlbumUploadTab('local');
  };
  global.switchAlbumUploadTab = function (mode, btn) {
    document.querySelectorAll('#upload-modal .sub-tab-btn').forEach(function (b) {
      b.classList.toggle('active', btn ? b === btn : b.dataset.upmode === mode);
    });
    var localPane = $('album-pane-local');
    var stPane = $('album-pane-storage');
    var pathBox = $('album-upload-path-box');
    if (localPane) localPane.classList.toggle('hidden', mode !== 'local');
    if (stPane) stPane.classList.toggle('hidden', mode !== 'storage');
    if (pathBox) pathBox.classList.toggle('hidden', mode !== 'local');
    if (mode === 'storage' && !impState.loaded) {
      var initPath = (impState.sid && impState.sid === impState.boundSid)
        ? getAlbumImportTargetPath()
        : (impState.path || '/');
      global.albumBrowseDir(initPath);
    }
  };
  var ALBUM_KIND_LABELS = {
    image: '图片',
    video: '视频',
    audio: '音频',
    doc: '文档',
    archive: '压缩包',
    font: '字体',
    text: '文本'
  };
  function formatAlbumFileType(f) {
    var kindLabel = ALBUM_KIND_LABELS[f.kind] || '文件';
    var ext = f.ext ? String(f.ext).toUpperCase() : '';
    return ext ? (kindLabel + ' · ' + ext) : kindLabel;
  }
  function cmpAlbumName(a, b) {
    return String(a || '').localeCompare(String(b || ''), 'zh-CN', { numeric: true, sensitivity: 'base' });
  }
  function cmpAlbumTime(a, b) {
    var ta = String(a || '');
    var tb = String(b || '');
    if (ta === tb) return 0;
    if (!ta) return 1;
    if (!tb) return -1;
    return ta < tb ? -1 : 1;
  }
  function sortAlbumArray(list, key, dir, isDir) {
    var factor = dir === 'desc' ? -1 : 1;
    return list.slice().sort(function (a, b) {
      var cmp = 0;
      if (isDir) {
        cmp = key === 'time' ? cmpAlbumTime(a.modified, b.modified) : cmpAlbumName(a.name, b.name);
        if (cmp === 0) cmp = cmpAlbumName(a.name, b.name);
        return (key === 'name' || key === 'time') ? (cmp * factor) : cmp;
      }
      if (key === 'name') {
        cmp = cmpAlbumName(a.name, b.name);
      } else if (key === 'type') {
        cmp = cmpAlbumName(formatAlbumFileType(a), formatAlbumFileType(b));
      } else if (key === 'size') {
        cmp = Number(a.size || 0) - Number(b.size || 0);
      } else if (key === 'time') {
        cmp = cmpAlbumTime(a.modified, b.modified);
      }
      if (cmp === 0) cmp = cmpAlbumName(a.name, b.name);
      return cmp * factor;
    });
  }
  function syncAlbumSortHeaders() {
    document.querySelectorAll('#album-pane-storage th.sp-th-sort').forEach(function (th) {
      var active = th.dataset.sort === impState.sortKey;
      th.classList.toggle('is-sort-asc', active && impState.sortDir === 'asc');
      th.classList.toggle('is-sort-desc', active && impState.sortDir === 'desc');
      var ico = th.querySelector('.sp-sort-ico');
      if (ico) {
        ico.className = 'ph ' + (active ? (impState.sortDir === 'asc' ? 'ph-caret-up' : 'ph-caret-down') : 'ph-caret-up-down') + ' sp-sort-ico';
      }
    });
  }
  function renderAlbumBrowseTable(preserveChecked) {
    var tbody = $('album-browse-tbody');
    if (!tbody) return;
    var checkedMap = {};
    if (preserveChecked) {
      tbody.querySelectorAll('input.sp-img-chk:checked').forEach(function (c) {
        if (c.dataset.path) checkedMap[c.dataset.path] = true;
      });
    }
    syncAlbumSortHeaders();
    var dirs = sortAlbumArray(impState.dirItems || [], impState.sortKey, impState.sortDir, true);
    var files = sortAlbumArray(impState.fileItems || [], impState.sortKey, impState.sortDir, false);
    if (!dirs.length && !files.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="sp-empty">此目录为空</td></tr>';
      updateAlbumImportSelInfo();
      return;
    }
    tbody.innerHTML = '';
    dirs.forEach(function (d) {
      var tr = document.createElement('tr');
      var isThumbs = d.name === '_thumbs';
      tr.innerHTML =
        '<td class="sp-col-chk"></td>' +
        '<td><button type="button" class="storage-dir-link"><i class="ph ph-folder"></i><span></span></button></td>' +
        '<td class="sp-col-type">文件夹</td>' +
        '<td class="sp-col-size">—</td>' +
        '<td class="sp-col-time"></td>' +
        '<td class="sp-col-stat">' + (isThumbs ? '<span class="sp-badge sp-badge-done">缩略图目录</span>' : '') + '</td>';
      tr.querySelector('.storage-dir-link span').textContent = d.name + '/';
      tr.querySelector('.storage-dir-link').onclick = function () { global.albumBrowseDir(d.path); };
      tr.querySelector('.sp-col-time').textContent = d.modified || '—';
      tbody.appendChild(tr);
    });
    files.forEach(function (f) {
      var tr = document.createElement('tr');
      if (f.imported) tr.className = 'is-imported';
      else if (!f.is_image || f.denied) tr.className = 'is-denied';
      var statHtml = f.imported
        ? '<span class="sp-badge sp-badge-done">已入库</span>'
        : ((!f.is_image || f.denied) ? '<span class="sp-badge sp-badge-deny">非图片</span>' : '<span class="sp-badge sp-badge-wait">待导入</span>');
      tr.innerHTML =
        '<td class="sp-col-chk"><input type="checkbox" class="sp-img-chk"></td>' +
        '<td><span class="sp-file-name"><i class="ph ' + escHtml(f.icon || 'ph-image') + '"></i><span></span></span></td>' +
        '<td class="sp-col-type"></td>' +
        '<td class="sp-col-size"></td>' +
        '<td class="sp-col-time"></td>' +
        '<td class="sp-col-stat">' + statHtml + '</td>';
      var chk = tr.querySelector('.sp-img-chk');
      chk.dataset.path = f.path;
      if (f.imported || !f.is_image || f.denied) chk.disabled = true;
      else {
        if (preserveChecked && checkedMap[f.path]) chk.checked = true;
        chk.addEventListener('change', updateAlbumImportSelInfo);
      }
      tr.querySelector('.sp-file-name span').textContent = f.name;
      tr.querySelector('.sp-col-type').textContent = formatAlbumFileType(f);
      tr.querySelector('.sp-col-size').textContent = f.size_human || '0 B';
      tr.querySelector('.sp-col-time').textContent = f.modified || '—';
      tbody.appendChild(tr);
    });
    var allChk = $('album-browse-all');
    if (allChk) {
      var avail = Array.prototype.slice.call(tbody.querySelectorAll('input.sp-img-chk:not(:disabled)'));
      allChk.checked = avail.length > 0 && avail.every(function (c) { return c.checked; });
    }
    updateAlbumImportSelInfo();
  }
  global.sortAlbumBrowse = function (key) {
    if (!key) return;
    if (impState.sortKey === key) {
      impState.sortDir = impState.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      impState.sortKey = key;
      impState.sortDir = (key === 'size' || key === 'time') ? 'desc' : 'asc';
    }
    if (impState.loaded) renderAlbumBrowseTable(true);
    else syncAlbumSortHeaders();
  };
  global.albumBrowseDir = function (dir) {
    var sel = $('album-browse-storage');
    var sid = sel ? Number(sel.value || 0) : impState.sid;
    impState.sid = sid;
    var tbody = $('album-browse-tbody');
    if (!tbody) return;
    if (!sid) {
      tbody.innerHTML = '<tr><td colspan="6" class="sp-empty">请先在「系统设置 → 存储设置」配置存储实例</td></tr>';
      return;
    }
    tbody.innerHTML = '<tr><td colspan="6" class="sp-empty">正在读取存储目录...</td></tr>';
    var allChk = $('album-browse-all');
    if (allChk) allChk.checked = false;
    apiPost(SY.api.storageBrowse, { storage_id: sid, path: norm(dir), biz: 'album', _t: Date.now() }).then(function (r) {
      if (!r || !r.ok) {
        var failPath = norm(dir);
        impState.path = failPath;
        impState.dirItems = [];
        impState.fileItems = [];
        impState.itemsByPath = {};
        renderAlbumCrumbs(failPath, global.albumBrowseDir);
        var upBtnFail = $('album-browse-up');
        if (upBtnFail) upBtnFail.disabled = failPath === '/';
        tbody.innerHTML = '<tr><td colspan="6" class="sp-empty">' + escHtml((r && r.msg) || '读取失败') + '</td></tr>';
        updateAlbumImportSelInfo();
        return;
      }
      impState.loaded = true;
      impState.path = r.path || '/';
      impState.itemsByPath = {};
      impState.dirItems = r.dir_items || [];
      impState.fileItems = r.file_items || [];
      impState.fileItems.forEach(function (f) { impState.itemsByPath[f.path] = f; });
      renderAlbumCrumbs(impState.path, global.albumBrowseDir);
      var upBtn = $('album-browse-up');
      if (upBtn) upBtn.disabled = impState.path === '/';
      renderAlbumBrowseTable(false);
    });
  };
  global.albumBrowseUp = function () {
    if (impState.path === '/') { showToast('已在存储根目录'); return; }
    var parent = impState.path.replace(/[^\/]+\/$/, '') || '/';
    global.albumBrowseDir(parent);
  };
  global.onAlbumStorageChange = function () {
    var sel = $('album-browse-storage');
    var sid = sel ? Number(sel.value || 0) : 0;
    impState.sid = sid;
    var startPath = (sid && sid === impState.boundSid) ? getAlbumImportTargetPath() : '/';
    global.albumBrowseDir(startPath);
  };
  global.toggleAlbumBrowseAll = function (cb) {
    document.querySelectorAll('#album-browse-tbody input.sp-img-chk:not(:disabled)').forEach(function (c) {
      c.checked = cb.checked;
    });
    updateAlbumImportSelInfo();
  };
  function makeCanvasThumb(url) {
    return new Promise(function (resolve) {
      if (!url) { resolve(null); return; }
      var img = new Image();
      img.crossOrigin = 'anonymous';
      var done = false;
      var finish = function (res) { if (!done) { done = true; resolve(res); } };
      var timer = setTimeout(function () { finish(null); }, 15000);
      img.onload = function () {
        clearTimeout(timer);
        try {
          var w = img.naturalWidth || img.width || 0;
          var h = img.naturalHeight || img.height || 0;
          if (!w || !h) { finish(null); return; }
          var scale = Math.min(1, 800 / Math.max(w, h));
          var nw = Math.max(1, Math.round(w * scale));
          var nh = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = nw;
          canvas.height = nh;
          var ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, nw, nh);
          ctx.drawImage(img, 0, 0, nw, nh);
          canvas.toBlob(function (blob) {
            if (!blob) { finish(null); return; }
            if (blob.type === 'image/webp') {
              finish({ blob: blob, width: w, height: h });
              return;
            }
            /* Safari 15 及部分旧内核不支持 WebP 编码时会静默回退 PNG，此处改为体积更小的 JPEG */
            canvas.toBlob(function (jpegBlob) {
              finish(jpegBlob ? { blob: jpegBlob, width: w, height: h } : { blob: blob, width: w, height: h });
            }, 'image/jpeg', 0.82);
          }, 'image/webp', 0.82);
        } catch (e) {
          finish(null);
        }
      };
      img.onerror = function () { clearTimeout(timer); finish(null); };
      img.src = url;
    });
  }
  global.submitAlbumImport = function () {
    if (impState.importing) return;
    var albEl = $('upload-album');
    var albumId = albEl ? albEl.value : '';
    if (!albumId) { showToast('请先选择一个目标相册'); return; }
    var chks = Array.prototype.slice.call(document.querySelectorAll('#album-browse-tbody input.sp-img-chk:checked'));
    if (!chks.length) { showToast('请先勾选要导入的照片'); return; }

    var stripGps = $('album-import-strip-gps') && $('album-import-strip-gps').checked ? '1' : '0';
    var btn = $('album-import-btn');
    var prog = $('album-import-progress');
    impState.importing = true;
    if (btn) btn.disabled = true;

    var okCount = 0, skipCount = 0, failCount = 0, total = chks.length;
    (function next(i) {
      if (i >= total) {
        impState.importing = false;
        if (btn) btn.disabled = false;
        var summary = '导入完成：成功 ' + okCount + ' 张'
          + (skipCount ? '，跳过 ' + skipCount + ' 张' : '')
          + (failCount ? '，失败 ' + failCount + ' 张' : '');
        if (prog) prog.textContent = summary;
        showToast(summary, 3500);
        return;
      }
      var chk = chks[i];
      var path = chk.dataset.path;
      var meta = impState.itemsByPath[path] || { name: path, size: 0, direct_url: null };
      if (prog) prog.textContent = '正在导入 ' + (i + 1) + '/' + total + '：' + meta.name;

      makeCanvasThumb(meta.direct_url).then(function (thumbRes) {
        var fd = new FormData();
        fd.append('album_id', albumId);
        fd.append('storage_id', String(impState.sid));
        fd.append('path', path);
        fd.append('size', String(meta.size || 0));
        fd.append('strip_gps', stripGps);
        if (thumbRes && thumbRes.blob) {
          var tExt = thumbRes.blob.type === 'image/webp' ? 'webp' : (thumbRes.blob.type === 'image/jpeg' ? 'jpg' : 'png');
          fd.append('thumb', thumbRes.blob, 'thumb.' + tExt);
          fd.append('width', String(thumbRes.width));
          fd.append('height', String(thumbRes.height));
        }
        return fetch(SY.api.albumImportPhoto, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'X-CSRF-Token': SY.csrf, 'Accept': 'application/json' },
          body: fd
        }).then(function (r) {
          return r.json().catch(function () { return { ok: false, msg: '服务器返回异常' }; });
        }, function () {
          return { ok: false, msg: '网络错误' };
        });
      }).then(function (res) {
        var tr = chk.closest('tr');
        var badge = tr ? tr.querySelector('.sp-badge') : null;
        if (res && res.ok) {
          if (res.skipped) skipCount++;
          else { okCount++; impState.didImport = true; }
          chk.checked = false;
          chk.disabled = true;
          if (tr) tr.classList.add('is-imported');
          if (badge) { badge.className = 'sp-badge sp-badge-done'; badge.textContent = '已入库'; }
        } else {
          failCount++;
          if (badge) { badge.className = 'sp-badge sp-badge-deny'; badge.textContent = '失败'; badge.title = (res && res.msg) || '失败'; }
        }
        next(i + 1);
      });
    })(0);
  };

  /* 恢复上次的筛选条件（刷新、保存与后台 PJAX 切页后均生效） */
  function initAlbumsPage() {
    if ($('album-card-grid')) global.renderAlbumCards(1);
    if ($('upload-cat')) global.filterUploadAlbums();

    var f = $('album-form');
    if (f && f.visibility) global.toggleAlbumPassword();

    var u = new URL(location.href);
    var justId = u.searchParams.get('just_album');
    if (justId) {
      u.searchParams.delete('just_album');
      if (history.replaceState) history.replaceState(null, '', u.toString());
      var card = Array.prototype.find.call(document.querySelectorAll('.album-card-item'), function (el) {
        try { return String(JSON.parse(el.dataset.json).id) === String(justId); } catch (e) { return false; }
      });
      if (card) {
        justAlbumData = JSON.parse(card.dataset.json);
        var txt = $('after-album-text');
        if (txt) txt.textContent = '相册《' + justAlbumData.title + '》已建好！现在就要往里面传照片吗？';
        openModal('after-album-modal');
      }
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAlbumsPage);
  } else {
    initAlbumsPage();
  }

  var coverSearchEl = $('cover-search');
  if (coverSearchEl) {
    coverSearchEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); global.loadCovers('drive'); }
    });
  }

  SYAdmin.register({
    click: {
      'album-open-new': function () { global.openAlbumModal(); },
      'album-open-upload': function () { global.openUploadModal(); },
      'album-open-upload-for': function (el) { global.openUploadForAlbum(Number(el.dataset.albumId), el.dataset.catId); },
      'album-close-upload': function () { global.closeUploadModal(); },
      'album-open-cat': function (el) { global.openCategoryModal(el.dataset.id ? Number(el.dataset.id) : 0); },
      'album-edit': function (el) { global.editAlbum(el); },
      'album-delete-editing': function () { global.deleteEditingAlbum(); },
      'album-delete-cats': function (el) { global.deleteCats(el.dataset.id); },
      'album-delete-albums': function (el) { global.deleteAlbums(el.dataset.id); },
      'album-batch-mode': function (el) { global.toggleAlbumBatchMode(el.dataset.force === '1' ? true : (el.dataset.force === '0' ? false : undefined)); },
      'album-batch-delete-albums': function () { global.batchDeleteAlbums(); },
      'album-batch-delete-cats': function () { global.batchDeleteAlbumCategories(); },
      'album-batch-delete-photos': function () { global.batchDeletePhotos(); },
      'album-batch-move-photos': function () { global.batchMovePhotos(); },
      'album-do-move-photos': function () { global.doMovePhotos(); },
      'album-reset-filters': function () { global.resetAlbumFilters(); },
      'album-gen-password': function () { global.generatePassword(); },
      'album-open-path-browser': function (el) { global.openPathBrowser(el.dataset.target); },
      'album-open-cover-picker': function () { global.openCoverPicker(); },
      'album-load-covers': function (el) { global.loadCovers(el.dataset.src, el.dataset.src === 'drive' && !el.classList.contains('tab-btn') ? null : el); },
      'album-clear-cover': function () { global.clearCover(); },
      'album-confirm-after-upload': function () { global.confirmAfterAlbumUpload(); },
      'album-switch-upload-tab': function (el) { global.switchAlbumUploadTab(el.dataset.upmode, el); },
      'album-start-upload-retry': function () { global.startPhotoUpload(true); },
      'album-browse-up': function () { global.albumBrowseUp(); },
      'album-browse-refresh': function () { global.albumBrowseDir(impState.path); },
      'album-sort-browse': function (el) { global.sortAlbumBrowse(el.dataset.sort); },
      'album-submit-import': function () { global.submitAlbumImport(); },
      'album-edit-photo': function (el) { global.openEditPhotoModal(el.closest('.admin-photo')); },
      'album-set-cover': function (el) { global.setCover(Number(el.dataset.id)); },
      'album-toggle-photo-hidden': function (el) { global.togglePhotoHidden(Number(el.dataset.id), el); },
      'album-delete-photo': function (el) { global.deleteSinglePhoto(Number(el.dataset.id), el.dataset.title || ''); },
      'album-save-photo-edit': function () { global.savePhotoEdit(); }
    },
    change: {
      'album-render-cards': function () { global.renderAlbumCards(1); },
      'album-toggle-checks': function (el) { global.toggleAlbumChecks(el); },
      'album-toggle-all': function (el) { global.toggleAll(el, el.dataset.scope); },
      'album-photo-cat-change': function (el) { global.onPhotoCatChange(el); },
      'album-auto-submit': function (el) { if (el.form) el.form.submit(); },
      'album-update-path': function () { global.updateAlbumPath(); },
      'album-toggle-password': function () { global.toggleAlbumPassword(); },
      'album-cover-url-preview': function (el) { if (el.value) $('album-cover-img').src = el.value; },
      'album-filter-upload-albums': function () { global.filterUploadAlbums(); },
      'album-update-upload-path': function () { global.updateUploadPath(); },
      'album-queue-photos': function (el) { global.queuePhotos(el.files); el.value = ''; },
      'album-storage-change': function () { global.onAlbumStorageChange(); },
      'album-browse-toggle-all': function (el) { global.toggleAlbumBrowseAll(el); }
    },
    input: {
      'album-render-cards': function () { global.renderAlbumCards(1); },
      'album-update-path': function () { global.updateAlbumPath(); },
      'album-update-cat-path': function () { global.updateCatPathPreview(); },
      'album-cover-search': function () { global.loadCovers('drive'); }
    },
    submit: {
      'album-save-cat': function () { return global.saveCategoryModal(); },
      'album-save': function (form) { return global.saveAlbum(form); }
    }
  });
})(window);
