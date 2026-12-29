/* 导航管理 页面脚本（SYAdmin） */
(function (global) {
  'use strict';
  var U = SY.api;
  function reload(r) { syReload(r, 600); }
  function fill(form, d) {
    Object.keys(d).forEach(function (k) {
      if (form[k] && form[k].type !== 'checkbox' && d[k] !== null && d[k] !== undefined) form[k].value = d[k];
    });
  }
  function data(form) { return formData(form); }

  var catBatch = SYAdmin.batch.bind({
    scope: '#tab-cat',
    visibleOnly: true,
    delete: {
      url: U.navCatDelete,
      title: '删除分类',
      msg: '确定删除分类吗？其下好站会变为「未分类」。',
      okText: '删除',
      emptyMsg: '请先勾选分类',
      onDone: reload
    }
  });
  var siteBatch = SYAdmin.batch.bind({
    scope: '#tab-site',
    visibleOnly: true,
    delete: {
      url: U.navSiteDelete,
      title: '删除好站',
      msg: '确定删除选中的好站吗？',
      okText: '删除',
      emptyMsg: '请先勾选好站',
      onDone: reload
    },
    move: {
      url: U.navSiteMove,
      unit: ' 个好站',
      targetLabel: '目标分类',
      emptyMsg: '请先勾选好站',
      onDone: reload
    }
  });

  global.toggleAll = function (cb, scope) {
    if (scope === '#tab-cat') catBatch.toggleAll(cb);
    else siteBatch.toggleAll(cb);
  };

  global.openCat = function (btn) {
    var f = document.getElementById('cat-form');
    f.reset(); f.id.value = ''; f.slug.value = '';
    if (btn) fill(f, JSON.parse(btn.closest('tr').dataset.json));
    document.getElementById('cat-modal-title').textContent = btn ? '编辑导航分类' : '新增导航分类';
    SYAdmin.modal.open('edit-nav-cat-modal');
  };
  global.saveCat = function (f) {
    apiPost(U.navCatSave, data(f)).then(function (r) {
      showToast(r.msg);
      if (r.ok) setTimeout(function () { location.href = U.navUrl + (U.navUrl.indexOf('?') > -1 ? '&' : '?') + 'tab=cat'; }, 600);
    });
    return false;
  };
  global.deleteCats = function (ids) { catBatch.deleteIds(ids); };
  global.batchDeleteNavCats = function () { catBatch.deleteIds(catBatch.checked()); };

  global.toggleIconPicker = function (forceOpen) {
    var box = document.getElementById('icon-picker');
    var btn = document.getElementById('icon-picker-toggle');
    if (!box) return;
    var open = typeof forceOpen === 'boolean' ? forceOpen : box.classList.contains('hidden');
    box.classList.toggle('hidden', !open);
    if (btn) {
      var ic = btn.querySelector('i');
      var txt = btn.querySelector('span');
      if (ic) ic.className = 'ph ' + (open ? 'ph-caret-up' : 'ph-caret-down');
      if (txt) txt.textContent = open ? '收起' : '展开选择';
    }
  };
  global.pickIcon = function (btn) {
    document.querySelectorAll('#icon-picker .icon-opt').forEach(function (b) { b.classList.toggle('active', b === btn); });
    document.getElementById('site-form').icon.value = btn.dataset.icon;
    var prev = document.getElementById('site-icon-preview');
    if (prev) prev.className = 'ph ' + (btn.dataset.icon || 'ph-globe-simple');
  };
  global.openSite = function (btn) {
    var f = document.getElementById('site-form');
    f.reset(); f.id.value = ''; f.icon.value = 'ph-globe-simple';
    if (btn) fill(f, JSON.parse(btn.closest('tr').dataset.json));
    var cur = document.querySelector('#icon-picker .icon-opt[data-icon="' + f.icon.value + '"]');
    if (cur) global.pickIcon(cur);
    else {
      var prev = document.getElementById('site-icon-preview');
      if (prev) prev.className = 'ph ' + (f.icon.value || 'ph-globe-simple');
    }
    global.toggleIconPicker(false);
    document.getElementById('site-modal-title').textContent = btn ? '编辑好站' : '添加好站';
    SYAdmin.modal.open('site-modal');
  };
  global.saveSite = function (f) {
    var b = f.querySelector('button[type="submit"]');
    var fileInp = f.querySelector('input[name="favicon_file"]');
    var hasFile = fileInp && fileInp.files && fileInp.files.length > 0;
    b.disabled = true;
    var req;
    if (hasFile) {
      var fd = new FormData(f);
      req = ensureCsrf().then(function (tok) {
        return fetch(U.navSiteSave, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'X-CSRF-Token': tok, 'Accept': 'application/json' },
          body: fd
        }).then(function (res) { return res.json(); });
      });
    } else {
      req = apiPost(U.navSiteSave, data(f));
    }
    req.then(function (r) { b.disabled = false; reload(r); }).catch(function () { b.disabled = false; showToast('保存失败，请稍后重试', 'error'); });
    return false;
  };
  global.deleteSites = function (ids) { siteBatch.deleteIds(ids); };
  global.batchDeleteNavSites = function () { siteBatch.deleteIds(siteBatch.checked()); };
  global.batchMoveNavSites = function () { siteBatch.openMove(); };
  global.doMove = function () { siteBatch.doMove(); };

  global.filterSites = function () {
    var cat = document.getElementById('site-filter-cat').value;
    var q = document.getElementById('site-filter-q').value.trim().toLowerCase();
    var rows = document.querySelectorAll('#site-tbody tr[data-id]'), shown = 0;
    rows.forEach(function (tr) {
      var show = (cat === 'all' || tr.dataset.cat === cat) && (!q || (tr.dataset.search || '').indexOf(q) > -1);
      tr.style.display = show ? '' : 'none';
      if (show) shown++;
    });
    var emptyRow = document.getElementById('site-filter-empty');
    if (emptyRow) emptyRow.classList.toggle('hidden', rows.length === 0 || shown > 0);
    var resetBtn = document.getElementById('site-filter-reset');
    if (resetBtn) resetBtn.classList.toggle('hidden', cat === 'all' && !q);
    SYAdmin.updateBatchCounts();
  };
  global.resetSiteFilter = function () {
    document.getElementById('site-filter-cat').value = 'all';
    document.getElementById('site-filter-q').value = '';
    SYAdmin.syncSelects();
    global.filterSites();
  };

  /* 拖拽排序（只在同一分类内有意义，保存时按当前顺序重排可见的行） */
  var tbody = document.getElementById('site-tbody'), drag = null;
  if (tbody) {
    tbody.addEventListener('dragstart', function (e) { drag = e.target.closest('tr'); if (drag) drag.classList.add('dragging'); });
    tbody.addEventListener('dragover', function (e) {
      e.preventDefault();
      var over = e.target.closest('tr');
      if (!drag || !over || over === drag || over.dataset.cat !== drag.dataset.cat) return;
      var r = over.getBoundingClientRect();
      tbody.insertBefore(drag, e.clientY - r.top > r.height / 2 ? over.nextSibling : over);
    });
    tbody.addEventListener('dragend', function () {
      if (!drag) return;
      var cat = drag.dataset.cat;
      drag.classList.remove('dragging');
      drag = null;
      var ids = Array.prototype.map.call(tbody.querySelectorAll('tr[data-cat="' + cat + '"]'), function (tr) { return tr.dataset.id; });
      apiPost(U.navSiteSort, { ids: ids.join(',') }).then(function (r) { showToast(r.msg); });
    });
  }

  SYAdmin.register({
    click: {
      'nav-open-site': function (el) { global.openSite(el.dataset.edit ? el : null); },
      'nav-open-cat': function (el) { global.openCat(el.dataset.edit ? el : null); },
      'nav-delete-sites': function (el) { global.deleteSites(el.dataset.id); },
      'nav-delete-cats': function (el) { global.deleteCats(el.dataset.id); },
      'nav-batch-delete-sites': function () { global.batchDeleteNavSites(); },
      'nav-batch-move-sites': function () { global.batchMoveNavSites(); },
      'nav-batch-delete-cats': function () { global.batchDeleteNavCats(); },
      'nav-do-move': function () { global.doMove(); },
      'nav-reset-filter': function () { global.resetSiteFilter(); },
      'nav-toggle-icon-picker': function () { global.toggleIconPicker(); },
      'nav-pick-icon': function (el) { global.pickIcon(el); }
    },
    change: {
      'nav-toggle-all': function (el) { global.toggleAll(el, el.dataset.scope); },
      'nav-filter-sites': function () { global.filterSites(); }
    },
    input: {
      'nav-filter-sites': function () { global.filterSites(); }
    },
    submit: {
      'nav-save-cat': function (form) { return global.saveCat(form); },
      'nav-save-site': function (form) { return global.saveSite(form); }
    }
  });
})(window);
