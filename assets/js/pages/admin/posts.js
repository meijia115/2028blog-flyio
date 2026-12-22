/* 文章管理 页面脚本（接入数据库 & SYAdmin） */
(function (global) {
  'use strict';
  var U = (global.SY && SY.api) || {};

  function done(res, reload) {
    showToast(res.msg || (res.ok ? '操作成功' : '操作失败'));
    if (res.ok && reload !== false) setTimeout(function () { global.location.reload(); }, 500);
  }

  var postBatch = SYAdmin.batch.bind({
    scope: '#tab-list',
    delete: {
      url: U.postDelete,
      title: '批量删除文章',
      msg: function (ids) { return '确定删除选中的 ' + ids.length + ' 篇文章吗？此操作无法撤销。'; },
      okText: '确定删除',
      emptyMsg: '请先勾选文章',
      onDone: done
    },
    move: {
      url: U.postMove,
      unit: ' 篇文章',
      targetLabel: '目标分类',
      emptyMsg: '请先勾选文章',
      onDone: done
    }
  });
  var catBatch = SYAdmin.batch.bind({
    scope: '#tab-cat',
    delete: {
      url: U.catDelete,
      title: '批量删除分类',
      msg: function (ids) { return '确定删除选中的 ' + ids.length + ' 个分类吗？其下文章会变为「未分类」。'; },
      okText: '删除',
      emptyMsg: '请先勾选分类',
      onDone: done
    }
  });

  global.toggleAllCheckboxes = function (cb, scope) {
    SYAdmin.batch.toggleAll(cb, scope);
  };

  /* ---------- 文章 ---------- */
  global.deleteArticle = function (id) {
    SYAdmin.batch.deleteIds({
      ids: [id],
      url: U.postDelete,
      title: '删除文章',
      msg: '确定要删除这篇文章吗？\n\n注意：只删除数据库记录（含评论），存储中的附件文件不会被删除。',
      okText: '确定删除',
      onDone: done
    });
  };
  global.batchDeleteArticles = function () { postBatch.deleteIds(postBatch.checked()); };
  global.batchMoveCategory = function () { postBatch.openMove(); };
  global.doBatchMove = function () { postBatch.doMove(); };
  global.togglePin = function (btn, id) {
    var pin = !btn.classList.contains('active');
    apiPost(U.postPin, { id: id, pin: pin ? 1 : 0 }).then(function (res) {
      showToast(res.msg);
      if (!res.ok) return;
      btn.classList.toggle('active', pin);
      btn.title = pin ? '已置顶（点击取消）' : '点击置顶';
      btn.querySelector('i').className = 'ph ph-push-pin';
    });
  };

  /* ---------- 文章附件弹窗（真实接口） ---------- */
  var filesPostId = 0;
  function fileRow(f) {
    var row = document.createElement('div');
    row.className = 'file-item';
    row.innerHTML = '<div class="flex items-center gap-2"><i class="ph ' + (f.image ? 'ph-file-image' : 'ph-file') + ' text-[#bfa57d] text-xl"></i><span class="att-name"></span></div>'
      + '<div class="flex items-center gap-2 flex-shrink-0"><span class="att-size text-hint text-sm font-hand"></span>'
      + '<a class="btn btn-outline btn-sm att-dl" target="_blank" title="下载"><i class="ph ph-download-simple"></i></a>'
      + '<button type="button" class="btn btn-danger btn-sm att-del" title="移除"><i class="ph ph-x"></i></button></div>';
    row.querySelector('.att-name').textContent = f.name;
    row.querySelector('.att-size').textContent = f.size;
    row.querySelector('.att-dl').href = f.url;
    row.querySelector('.att-del').addEventListener('click', function () {
      syConfirm({ title: '移除附件', msg: '从文章中移除「' + f.name + '」吗？（存储中的文件保留）', okText: '移除', danger: true }).then(function (yes) {
        if (yes) apiPost(U.attachDelete, { id: f.id }).then(function (r) { showToast(r.msg); if (r.ok) loadPostFiles(); });
      });
    });
    return row;
  }
  function loadPostFiles() {
    var box = document.getElementById('files-list');
    box.innerHTML = '<p class="text-xs text-hint font-hand">读取中...</p>';
    apiPost(U.attachList, { post_id: filesPostId }).then(function (r) {
      box.innerHTML = '';
      if (!r.ok) { box.textContent = r.msg || '读取失败'; return; }
      if (!r.files.length) { box.innerHTML = '<p class="text-xs text-hint font-hand">这篇文章还没有附件。</p>'; return; }
      r.files.forEach(function (f) { box.appendChild(fileRow(f)); });
    });
  }
  global.viewArticleFiles = function (id, btn) {
    filesPostId = id;
    document.getElementById('files-post-title').textContent = btn && btn.dataset.title ? '《' + btn.dataset.title + '》' : '';
    document.getElementById('files-edit-link').href = btn && btn.dataset.edit ? btn.dataset.edit + '#attach-list' : '#';
    SYAdmin.modal.open('files-modal');
    loadPostFiles();
  };
  global.closeFilesModal = function () { SYAdmin.modal.close('files-modal'); };
  global.uploadPostFiles = function (files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length || !filesPostId) return;
    (function next(i) {
      if (i >= list.length) { loadPostFiles(); return; }
      var fd = new FormData();
      fd.append('post_id', filesPostId);
      fd.append('file', list[i]);
      showToast('上传中：' + list[i].name);
      fetch(U.attachUpload, { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': SY.csrf, 'Accept': 'application/json' }, body: fd })
        .then(function (r) { return r.json().catch(function () { return { ok: false, msg: '服务器返回异常，文件可能超过上传上限' }; }); })
        .then(function (r) { showToast(r.msg); next(i + 1); }, function () { showToast('网络错误'); next(i + 1); });
    })(0);
  };
  (function () {
    var d = document.getElementById('files-drop');
    if (!d) return;
    ['dragenter', 'dragover'].forEach(function (ev) { d.addEventListener(ev, function (e) { e.preventDefault(); d.classList.add('drag-over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { d.addEventListener(ev, function (e) { e.preventDefault(); d.classList.remove('drag-over'); if (ev === 'drop') global.uploadPostFiles(e.dataTransfer.files); }); });
  })();

  /* ---------- 分类 ---------- */
  var catForm = document.getElementById('cat-form');
  var catSlug = document.getElementById('cat-slug');
  var catName = document.getElementById('cat-name');
  global.openCategoryModal = function (id) {
    if (!catForm) return;
    catForm.reset();
    document.getElementById('cat-id').value = id || '';
    if (id) {
      var tr = document.querySelector('#tab-cat tr[data-id="' + id + '"]');
      if (!tr) return;
      document.getElementById('cat-modal-title').textContent = '编辑文章分类';
      catName.value = tr.dataset.name || '';
      catSlug.value = tr.dataset.slug || '';
      document.getElementById('cat-order').value = tr.dataset.sort || '0';
      catSlug.dataset.touched = '1';
    } else {
      document.getElementById('cat-modal-title').textContent = '新增文章分类';
      document.getElementById('cat-order').value = String(document.querySelectorAll('#tab-cat tbody tr[data-id]').length + 1);
      delete catSlug.dataset.touched;
    }
    SYAdmin.modal.open('category-modal');
    setTimeout(function () { catName.focus(); }, 30);
  };
  global.saveCategoryModal = function () {
    apiPost(U.catSave, {
      id: document.getElementById('cat-id').value,
      name: catName.value,
      slug: catSlug.value,
      sort: document.getElementById('cat-order').value
    }).then(function (res) { done(res); });
    return false;
  };
  global.deleteCategory = function (id) {
    SYAdmin.batch.deleteIds({
      ids: [id],
      url: U.catDelete,
      title: '删除分类',
      msg: '确定要删除此分类吗？分类下的文章不会被删除，会变为「未分类」。',
      okText: '删除',
      onDone: done
    });
  };
  global.batchDeleteCategories = function () { catBatch.deleteIds(catBatch.checked()); };

  /* 新增分类时，按名称自动建议英文标识 */
  if (catName && catSlug) catName.addEventListener('input', function () {
    if (catSlug.dataset.touched) return;
    catSlug.value = catName.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  });
  if (catSlug) catSlug.addEventListener('input', function () { catSlug.dataset.touched = this.value.trim() ? '1' : ''; });

  SYAdmin.register({
    click: {
      'posts-open-cat': function (el) { global.openCategoryModal(el.dataset.id ? Number(el.dataset.id) : 0); },
      'posts-delete-cat': function (el) { global.deleteCategory(Number(el.dataset.id)); },
      'posts-batch-delete-cats': function () { global.batchDeleteCategories(); },
      'posts-delete': function (el) { global.deleteArticle(Number(el.dataset.id)); },
      'posts-batch-delete': function () { global.batchDeleteArticles(); },
      'posts-batch-move': function () { global.batchMoveCategory(); },
      'posts-do-move': function () { global.doBatchMove(); },
      'posts-toggle-pin': function (el) { global.togglePin(el, Number(el.dataset.id)); },
      'posts-view-files': function (el) { global.viewArticleFiles(Number(el.dataset.id), el); },
      'posts-close-files': function () { global.closeFilesModal(); }
    },
    change: {
      'posts-toggle-all': function (el) { global.toggleAllCheckboxes(el, el.dataset.scope); },
      'posts-auto-submit': function (el) { if (el.form) el.form.submit(); },
      'posts-upload-files': function (el) { global.uploadPostFiles(el.files); el.value = ''; }
    },
    submit: {
      'posts-save-cat': function () { return global.saveCategoryModal(); }
    }
  });
})(window);
