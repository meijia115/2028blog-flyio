/* ===================================================================
   岁月博客 admin-core.js — 后台专用公共脚本
   - 宣纸下拉美化、批量计数
   - window.SYAdmin: modal / pathBrowser / batch / uploader / action 委托
   仅在后台布局加载，避免前台访客下载后台交互代码
   =================================================================== */
(function (global) {
  'use strict';

  function closeAllSelects(except) {
    document.querySelectorAll('.sy-select.is-open').forEach(function (box) {
      if (except && box === except) return;
      box.classList.remove('is-open', 'is-right', 'is-up');
      var t = box.querySelector('.sy-select-trigger');
      if (t) t.setAttribute('aria-expanded', 'false');
    });
  }

  function syncSelectBox(box) {
    var sel = box.querySelector('select.admin-filter-select');
    if (!sel) return;
    var labelEl = box.querySelector('.sy-select-label');
    var trigger = box.querySelector('.sy-select-trigger');
    var opts = box.querySelectorAll('.sy-select-opt');
    var curOpt = sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;
    var text = curOpt ? curOpt.textContent : '';
    if (labelEl) labelEl.textContent = text;
    if (trigger) trigger.title = text.trim();
    var val = sel.value;
    opts.forEach(function (b) {
      var active = b.getAttribute('data-value') === val;
      b.classList.toggle('is-selected', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function sySyncSelects() {
    document.querySelectorAll('.sy-select').forEach(syncSelectBox);
  }

  function initAdminSelects() {
    var selects = document.querySelectorAll('select.admin-filter-select');
    if (!selects.length) return;
    var valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');

    selects.forEach(function (sel) {
      if (sel.dataset.syEnhanced === '1') return;
      sel.dataset.syEnhanced = '1';

      var wrap = document.createElement('div');
      var sizeCls = '';
      if (sel.classList.contains('sy-select-sm')) sizeCls = ' sy-select-sm';
      else if (sel.classList.contains('sy-select-lg') || sel.className.indexOf('min-w-[180px]') > -1) sizeCls = ' sy-select-lg';
      else sizeCls = ' sy-select-md';
      wrap.className = 'sy-select' + sizeCls;
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);

      sel.classList.add('sy-select-native');
      sel.tabIndex = -1;
      sel.setAttribute('aria-hidden', 'true');

      var trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'sy-select-trigger';
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.innerHTML = '<span class="sy-select-label"></span><i class="ph ph-caret-down sy-select-caret" aria-hidden="true"></i>';

      var menu = document.createElement('div');
      menu.className = 'sy-select-menu';
      menu.setAttribute('role', 'listbox');

      function setNativeValue(v) {
        if (valueDesc && valueDesc.set) valueDesc.set.call(sel, v);
        else sel.value = v;
      }

      function rebuildOptions() {
        menu.innerHTML = '';
        Array.prototype.forEach.call(sel.options, function (opt) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'sy-select-opt';
          btn.setAttribute('role', 'option');
          btn.setAttribute('data-value', opt.value);
          if (opt.disabled) btn.disabled = true;
          btn.innerHTML = '<span class="sy-select-opt-text"></span><i class="ph ph-check sy-select-check" aria-hidden="true"></i>';
          btn.querySelector('.sy-select-opt-text').textContent = opt.textContent;
          btn.addEventListener('click', function () {
            if (opt.disabled) return;
            var changed = sel.value !== opt.value;
            closeAllSelects();
            if (changed) {
              setNativeValue(opt.value);
              syncSelectBox(wrap);
              sel.dispatchEvent(new Event('change', { bubbles: true }));
            }
          });
          menu.appendChild(btn);
        });
        syncSelectBox(wrap);
      }

      function openMenu(focusSelected) {
        closeAllSelects(wrap);
        wrap.classList.remove('is-right', 'is-up');
        wrap.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        var rect = menu.getBoundingClientRect();
        var trigRect = trigger.getBoundingClientRect();
        if (rect.right > global.innerWidth - 12) wrap.classList.add('is-right');
        if (trigRect.bottom + menu.offsetHeight + 12 > global.innerHeight && trigRect.top > menu.offsetHeight + 12) {
          wrap.classList.add('is-up');
        }
        if (focusSelected) {
          var target = menu.querySelector('.sy-select-opt.is-selected') || menu.querySelector('.sy-select-opt:not(:disabled)');
          if (target) target.focus();
        }
      }

      trigger.addEventListener('click', function () {
        if (wrap.classList.contains('is-open')) closeAllSelects();
        else openMenu(false);
      });

      trigger.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (wrap.classList.contains('is-open')) closeAllSelects();
          else openMenu(true);
        }
      });

      menu.addEventListener('keydown', function (e) {
        var opts = Array.prototype.slice.call(menu.querySelectorAll('.sy-select-opt:not(:disabled)'));
        if (!opts.length) return;
        var idx = opts.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          opts[(idx + 1) % opts.length].focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          opts[(idx - 1 + opts.length) % opts.length].focus();
        } else if (e.key === 'Home') {
          e.preventDefault();
          opts[0].focus();
        } else if (e.key === 'End') {
          e.preventDefault();
          opts[opts.length - 1].focus();
        } else if (e.key === 'Tab') {
          closeAllSelects();
        }
      });

      if (valueDesc && valueDesc.configurable) {
        Object.defineProperty(sel, 'value', {
          configurable: true,
          get: function () { return valueDesc.get.call(sel); },
          set: function (v) {
            valueDesc.set.call(sel, v);
            syncSelectBox(wrap);
          }
        });
      }
      sel.addEventListener('change', function () { syncSelectBox(wrap); });
      if (sel.form) {
        sel.form.addEventListener('reset', function () { setTimeout(function () { syncSelectBox(wrap); }, 0); });
      }

      wrap.appendChild(trigger);
      wrap.appendChild(menu);
      rebuildOptions();
    });

    document.addEventListener('click', function (e) {
      if (!e.target.closest('.sy-select')) closeAllSelects();
    });
  }

  function syUpdateBatchCounts() {
    document.querySelectorAll('.batch-bar').forEach(function (bar) {
      var scope = bar.closest('.tab-panel') || bar.parentElement;
      if (!scope) return;
      var boxes = Array.prototype.filter.call(
        scope.querySelectorAll('tbody input[type="checkbox"], .photo-checkbox, .cover-checkbox, .msg-checkbox'),
        function (cb) { return !cb.closest('.batch-bar') && cb.offsetParent !== null; }
      );
      var checkedCount = boxes.filter(function (cb) { return cb.checked; }).length;
      var sel = bar.querySelector('.batch-selected');
      if (!sel) {
        sel = document.createElement('span');
        sel.className = 'batch-selected';
        var cnt = bar.querySelector('.batch-count, #album-count-text');
        if (cnt && cnt.parentNode) cnt.parentNode.insertBefore(sel, cnt.nextSibling);
        else bar.appendChild(sel);
      }
      sel.textContent = checkedCount > 0 ? ('· 已选 ' + checkedCount + ' 项') : '';
      var master = bar.querySelector('input[type="checkbox"]');
      if (master) master.checked = boxes.length > 0 && checkedCount === boxes.length;
    });
  }

  function initBatchCounters() {
    document.addEventListener('change', function (e) {
      var cb = e.target;
      if (!cb || cb.type !== 'checkbox') return;
      if (cb.closest('.batch-bar') || cb.closest('.admin-table') || cb.classList.contains('photo-checkbox') || cb.classList.contains('cover-checkbox') || cb.classList.contains('msg-checkbox')) {
        setTimeout(syUpdateBatchCounts, 0);
      }
    });
    syUpdateBatchCounts();
  }

  /* ===================== SYAdmin 公共模块 ===================== */
  function byId(id) { return document.getElementById(id); }

  function normDir(p) {
    var s = String(p || '/').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    return s ? ('/' + s + '/') : '/';
  }

  /* ---------- 1. Modal ---------- */
  var modal = {
    open: function (id) {
      var el = typeof id === 'string' ? byId(id) : id;
      if (el) el.classList.add('active');
    },
    close: function (id) {
      var el = typeof id === 'string' ? byId(id) : id;
      if (el) el.classList.remove('active');
    }
  };

  /* ---------- 2. 远程目录浏览器 ---------- */
  var pbState = {
    modalId: 'path-browser-modal',
    listId: 'browser-file-list',
    pathId: 'browser-current-path',
    inputId: 'new-folder-name',
    rootHintId: 'browser-root-hint',
    storageId: 0,
    baseDir: '/',
    curDir: '/',
    justMade: '',
    itemClass: 'browser-item',
    requireSubdir: false,
    fallbackToRoot: false,
    emptyPrefix: '这里没有子文件夹',
    emptySuffix: '',
    loadingText: '读取中...',
    onSelect: null
  };

  function pbRelative(dir) {
    var r = normDir(pbState.baseDir);
    return dir.indexOf(r) === 0 ? dir.slice(r.length).replace(/\/$/, '') : '';
  }

  function pbRender(res, dir) {
    var list = byId(pbState.listId);
    var pathEl = byId(pbState.pathId);
    if (!list) return;
    if (!res || !res.ok) {
      if (pbState.requireSubdir) {
        list.innerHTML = '<p class="p-4 text-sm text-hint font-hand"><span class="pb-err"></span><br>可以在下方新建文件夹。</p>';
        list.querySelector('.pb-err').textContent = (res && res.msg) || '读取失败';
        pbState.curDir = dir;
        if (pathEl) pathEl.textContent = dir;
      } else {
        list.innerHTML = '<div class="' + pbState.itemClass + ' text-[#c4493c]"></div>';
        list.firstChild.textContent = (res && res.msg) || '读取失败';
      }
      return;
    }
    pbState.curDir = res.path || '/';
    if (pathEl) pathEl.textContent = pbState.curDir;
    list.innerHTML = '';
    var dirs = res.dirs || [];
    if (!dirs.length) {
      var empty = document.createElement(pbState.requireSubdir ? 'p' : 'div');
      empty.className = pbState.requireSubdir
        ? 'p-4 text-sm text-hint font-hand'
        : (pbState.itemClass + ' text-hint');
      empty.textContent = pbState.emptyPrefix + (res.files ? ('（有 ' + res.files + ' 个文件）') : '') + pbState.emptySuffix;
      list.appendChild(empty);
      return;
    }
    dirs.forEach(function (name) {
      var row = document.createElement('div');
      row.className = pbState.itemClass;
      var icon = document.createElement('i');
      icon.className = pbState.itemClass === 'fb-item' ? 'ph ph-folder' : 'ph ph-folder text-[#bfa57d] text-lg';
      var label = document.createElement('span');
      label.textContent = name + '/';
      row.appendChild(icon);
      row.appendChild(label);
      if (pbState.justMade && name === pbState.justMade) {
        row.classList.add('is-new');
        setTimeout(function () { row.scrollIntoView({ block: 'nearest' }); }, 0);
      }
      row.addEventListener('click', function () {
        pbNavigate(pbState.curDir + name + '/');
      });
      list.appendChild(row);
    });
  }

  function pbNavigate(dir, opts) {
    opts = opts || {};
    var target = normDir(dir);
    var base = normDir(pbState.baseDir);
    if (target.indexOf(base) !== 0) target = base;
    pbState.curDir = target;
    var list = byId(pbState.listId);
    if (list) {
      list.innerHTML = pbState.requireSubdir
        ? '<p class="p-4 text-sm text-hint font-hand">' + global.escHtml(pbState.loadingText) + '</p>'
        : '<div class="' + pbState.itemClass + ' text-hint"><i class="ph ph-spinner animate-spin"></i> ' + global.escHtml(pbState.loadingText) + '</div>';
    }
    global.apiPost(global.SY.api.storageBrowse, {
      storage_id: pbState.storageId,
      path: target,
      _t: Date.now()
    }).then(function (res) {
      if ((!res || !res.ok) && opts.fallbackToRoot && target !== base) {
        global.showToast('原路径 ' + target + ' 尚不存在或无法访问，已自动回退到根目录 ' + base);
        pbNavigate(base, { fallbackToRoot: false });
        return;
      }
      pbRender(res, target);
    }, function () {
      if (opts.fallbackToRoot && target !== base) {
        global.showToast('原路径 ' + target + ' 读取失败，已自动回退到根目录 ' + base);
        pbNavigate(base, { fallbackToRoot: false });
        return;
      }
      pbRender({ ok: false, msg: '网络请求失败' }, target);
    });
  }

  var pathBrowser = {
    open: function (opts) {
      opts = opts || {};
      pbState.modalId = opts.modalId || 'path-browser-modal';
      pbState.listId = opts.listId || 'browser-file-list';
      pbState.pathId = opts.pathId || 'browser-current-path';
      pbState.inputId = opts.inputId || 'new-folder-name';
      pbState.rootHintId = opts.rootHintId || 'browser-root-hint';
      pbState.storageId = opts.storageId || 0;
      pbState.baseDir = normDir(opts.baseDir || '/');
      pbState.curDir = normDir(opts.startDir || pbState.baseDir);
      pbState.justMade = '';
      pbState.itemClass = opts.itemClass || 'browser-item';
      pbState.requireSubdir = !!opts.requireSubdir;
      pbState.fallbackToRoot = !!opts.fallbackToRoot;
      pbState.emptyPrefix = opts.emptyPrefix || (pbState.requireSubdir ? '这里没有子文件夹' : '（没有子文件夹');
      pbState.emptySuffix = opts.emptySuffix !== undefined ? opts.emptySuffix : (pbState.requireSubdir ? '' : '）');
      pbState.onSelect = typeof opts.onSelect === 'function' ? opts.onSelect : null;

      var hint = byId(pbState.rootHintId);
      if (hint) hint.textContent = pbState.baseDir;
      modal.open(pbState.modalId);
      pbNavigate(pbState.curDir, { fallbackToRoot: pbState.fallbackToRoot && pbState.curDir !== pbState.baseDir });
    },
    up: function () {
      if (normDir(pbState.curDir) === normDir(pbState.baseDir)) {
        if (pbState.requireSubdir) global.showToast('已经是最上层了');
        return;
      }
      pbNavigate(pbState.curDir.replace(/[^\/]+\/$/, '') || pbState.baseDir);
    },
    mkdir: function () {
      var input = byId(pbState.inputId);
      var name = input ? input.value.trim() : '';
      if (!name) { global.showToast('请输入文件夹名称'); return; }
      global.apiPost(global.SY.api.storageMkdir, {
        storage_id: pbState.storageId,
        path: pbState.curDir,
        name: name
      }).then(function (r) {
        global.showToast((r && r.msg) || (r && r.ok ? '已新建' : '新建失败'));
        if (r && r.ok) {
          if (input) input.value = '';
          pbState.justMade = name;
          pbNavigate(pbState.curDir);
        }
      });
    },
    select: function () {
      var cur = normDir(pbState.curDir);
      var val = pbState.requireSubdir ? pbRelative(cur) : cur;
      if (pbState.requireSubdir && !val) {
        global.showToast('请先点击进入一个文件夹，再点「选择此目录」');
        return;
      }
      if (pbState.onSelect) pbState.onSelect(val, cur);
      modal.close(pbState.modalId);
    },
    close: function () {
      modal.close(pbState.modalId);
    },
    state: function () { return pbState; }
  };

  /* ---------- 3. 批量勾选 / 删除 / 移动 ---------- */
  var batch = {
    checked: function (scope, selector) {
      var sel = selector || (scope + ' tbody input[type="checkbox"]:checked');
      return Array.prototype.map.call(document.querySelectorAll(sel), function (c) { return c.value; }).filter(Boolean);
    },
    toggleAll: function (cb, scope, selector, opts) {
      opts = opts || {};
      var sel = selector || (scope + ' tbody input[type="checkbox"]');
      document.querySelectorAll(sel).forEach(function (c) {
        if (opts.visibleOnly) {
          var row = c.closest('tr');
          if (row && row.style.display === 'none') return;
        }
        c.checked = !!cb.checked;
        if (opts.resetIndeterminate) c.indeterminate = false;
      });
      if (typeof opts.after === 'function') opts.after();
      else syUpdateBatchCounts();
    },
    deleteIds: function (opts) {
      var ids = Array.isArray(opts.ids) ? opts.ids : String(opts.ids || '').split(',').filter(Boolean);
      if (!ids.length) { global.showToast(opts.emptyMsg || '请先勾选'); return; }
      global.syConfirm({
        title: opts.title || '删除确认',
        msg: typeof opts.msg === 'function' ? opts.msg(ids) : (opts.msg || ('确定删除选中的 ' + ids.length + ' 项吗？')),
        checkboxLabel: opts.checkboxLabel || '',
        okText: opts.okText || '确定删除',
        danger: opts.danger !== false
      }).then(function (res) {
        var confirmed = typeof res === 'object' ? !!(res && res.confirmed) : !!res;
        if (!confirmed) return;
        var payload = Object.assign({ ids: ids.join(',') }, opts.extra || {});
        if (opts.checkboxLabel) payload.delete_source = (res && res.checked) ? '1' : '0';
        global.apiPost(opts.url, payload).then(opts.onDone || function (r) { global.syReload(r, 600); });
      });
    },
    openMove: function (opts) {
      var ids = batch.checked(opts.scope, opts.selector);
      if (!ids.length) { global.showToast(opts.emptyMsg || '请先勾选'); return; }
      var hint = byId(opts.hintId || 'move-count-hint');
      if (hint) hint.textContent = '已选中 ' + ids.length + (opts.unit || ' 项') + '，请选择' + (opts.targetLabel || '目标分类') + '：';
      modal.open(opts.modalId || 'move-modal');
    },
    doMove: function (opts) {
      var ids = batch.checked(opts.scope, opts.selector);
      var targetEl = byId(opts.targetId || 'move-target');
      var payload = { ids: ids.join(',') };
      payload[opts.field || 'category_id'] = targetEl ? targetEl.value : '0';
      global.apiPost(opts.url, payload).then(opts.onDone || function (r) { global.syReload(r, 600); });
    },
    bind: function (opts) {
      return {
        checked: function () { return batch.checked(opts.scope, opts.checkedSelector); },
        toggleAll: function (cb) { return batch.toggleAll(cb, opts.scope, opts.selector, opts); },
        deleteIds: function (ids, extra) {
          return batch.deleteIds(Object.assign({}, opts.delete || {}, { ids: ids, extra: extra }));
        },
        openMove: function () { return batch.openMove(Object.assign({ scope: opts.scope, selector: opts.checkedSelector }, opts.move || {})); },
        doMove: function () { return batch.doMove(Object.assign({ scope: opts.scope, selector: opts.checkedSelector }, opts.move || {})); }
      };
    }
  };

  /* ---------- 4. 上传队列 ---------- */
  function uploadXhr(method, url, body, headers, onPct, onUploaded) {
    return new Promise(function (resolve) {
      var x = new XMLHttpRequest();
      var uploadedFired = false;
      function markUploaded() {
        if (uploadedFired) return;
        uploadedFired = true;
        if (onUploaded) onUploaded();
      }
      x.open(method, url);
      Object.keys(headers || {}).forEach(function (k) { x.setRequestHeader(k, headers[k]); });
      if (x.upload) {
        x.upload.onprogress = function (e) {
          if (!e.lengthComputable) return;
          if (e.loaded >= e.total) {
            if (onPct) onPct(e.loaded, e.total, 100);
            markUploaded();
          } else if (onPct) {
            onPct(e.loaded, e.total, Math.min(99, Math.round(e.loaded / e.total * 100)));
          }
        };
        x.upload.onload = markUploaded;
      }
      x.onload = function () { resolve(x); };
      x.onerror = function () { resolve(null); };
      x.send(body);
    });
  }

  var uploader = {
    xhr: uploadXhr,
    create: function (opts) {
      opts = opts || {};
      var queue = [];
      var running = false;
      var retryBtnId = opts.retryBtnId || 'upload-start';
      var queueBoxId = opts.queueBoxId || 'upload-queue';

      function updateRetryBtn() {
        var btn = byId(retryBtnId);
        if (!btn) return;
        var hasErr = !running && queue.some(function (q) { return q.state === 'error'; });
        btn.classList.toggle('hidden', !hasErr);
        btn.disabled = running;
      }

      function render() {
        var box = byId(queueBoxId);
        if (!box) return;
        box.innerHTML = '';
        queue.forEach(function (q) {
          var row = document.createElement('div');
          row.className = 'upload-row upload-' + q.state;
          var name = document.createElement('span');
          name.className = 'upload-name';
          name.textContent = typeof opts.formatName === 'function' ? opts.formatName(q) : q.file.name;
          var st = document.createElement('span');
          st.className = 'upload-state';
          st.textContent = typeof opts.formatState === 'function'
            ? opts.formatState(q)
            : ({ wait: '等待中', uploading: '上传中 ' + (q.pct || 0) + '%', processing: '服务器处理中…', done: '已完成', error: q.msg || '失败' }[q.state] || '');
          var bar = document.createElement('span');
          bar.className = 'upload-bar';
          bar.style.width = (q.state === 'done' || q.state === 'processing' ? 100 : (q.pct || 0)) + '%';
          row.appendChild(name);
          row.appendChild(st);
          row.appendChild(bar);
          box.appendChild(row);
        });
      }

      function start(retryFailed) {
        if (retryFailed) {
          queue.forEach(function (q) {
            if (q.state === 'error') { q.state = 'wait'; q.pct = 0; q.msg = ''; }
          });
          render();
        }
        if (running) return;
        var first = queue.find(function (q) { return q.state === 'wait'; });
        if (!first) {
          if (retryFailed) global.showToast(opts.noRetryMsg || '没有需要重试的文件');
          updateRetryBtn();
          return;
        }
        var ctx = typeof opts.beforeStart === 'function' ? opts.beforeStart() : {};
        if (ctx === false) return;
        running = true;
        updateRetryBtn();

        (function next() {
          var q = queue.find(function (it) { return it.state === 'wait'; });
          if (!q) {
            running = false;
            updateRetryBtn();
            var ok = queue.filter(function (it) { return it.state === 'done'; }).length;
            var fail = queue.filter(function (it) { return it.state === 'error'; }).length;
            if (typeof opts.onAllDone === 'function') opts.onAllDone(ok, fail);
            else global.showToast('上传完成：成功 ' + ok + ' 个' + (fail ? '，失败 ' + fail + ' 个（可点重试）' : ''));
            return;
          }
          q.state = 'uploading';
          q.pct = 0;
          render();
          Promise.resolve(opts.uploadItem(q, ctx, { render: render, xhr: uploadXhr })).then(function (r) {
            q.state = (r && r.ok) ? 'done' : 'error';
            q.msg = (r && r.msg) || '';
            q.pct = (r && r.ok) ? 100 : (q.pct || 0);
            render();
            next();
          }, function (err) {
            q.state = 'error';
            q.msg = (err && err.message) || '网络错误';
            render();
            next();
          });
        })();
      }

      return {
        reset: function () { queue = []; running = false; render(); updateRetryBtn(); },
        enqueue: function (files) {
          var added = 0;
          Array.prototype.forEach.call(files || [], function (f) {
            if (typeof opts.accept === 'function' && !opts.accept(f)) return;
            queue.push({ file: f, state: 'wait', pct: 0, msg: '' });
            added++;
          });
          render();
          if (added) start(false);
        },
        start: start,
        render: render,
        updateRetryBtn: updateRetryBtn,
        isRunning: function () { return running; },
        hasDone: function () { return queue.some(function (q) { return q.state === 'done'; }); },
        getQueue: function () { return queue; }
      };
    }
  };

  /* ---------- 5. 统一事件委托（[data-action] / [data-change] / [data-input] / [data-submit]） ---------- */
  var actionHandlers = Object.create(null);
  var changeHandlers = Object.create(null);
  var inputHandlers = Object.create(null);
  var submitHandlers = Object.create(null);

  function callHandler(map, attr, el, event) {
    var name = el.getAttribute(attr);
    if (!name) return false;
    var fn = map[name];
    if (typeof fn !== 'function') return false;
    var res = fn(el, event, el.dataset);
    if (res === false && event && event.cancelable) event.preventDefault();
    return true;
  }

  function initAdminDelegation() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!el) return;
      if (el.getAttribute('data-stop') === '1') e.stopPropagation();
      var action = el.getAttribute('data-action');
      if (action === 'close-modal') { modal.close(el.getAttribute('data-target')); return; }
      if (action === 'open-modal') { modal.open(el.getAttribute('data-target')); return; }
      if (action === 'hide-target') {
        var ht = byId(el.getAttribute('data-target'));
        if (ht) ht.classList.add('hidden');
        return;
      }
      if (action === 'switch-tab') {
        if (typeof global.switchTab === 'function') global.switchTab(el, el.getAttribute('data-target'));
        return;
      }
      if (action === 'click-target') {
        var target = byId(el.getAttribute('data-target'));
        if (target) target.click();
        return;
      }
      if (action === 'copy-text') {
        var src = byId(el.getAttribute('data-target'));
        var text = src ? src.textContent : (el.getAttribute('data-text') || '');
        if (text && typeof global.copyText === 'function') {
          global.copyText(text).then(function (ok) {
            global.showToast(ok ? (el.getAttribute('data-msg') || '已复制') : '复制失败，请手动选取');
          });
        } else if (navigator.clipboard && text) {
          navigator.clipboard.writeText(text).then(function () {
            global.showToast(el.getAttribute('data-msg') || '已复制');
          });
        }
        return;
      }
      if (action === 'logout-admin') {
        e.preventDefault();
        if (typeof global.logoutAdmin === 'function') global.logoutAdmin();
        return;
      }
      if (action === 'pb-up') { pathBrowser.up(); return; }
      if (action === 'pb-mkdir') { pathBrowser.mkdir(); return; }
      if (action === 'pb-select') { pathBrowser.select(); return; }
      if (action === 'pb-close') { pathBrowser.close(); return; }
      callHandler(actionHandlers, 'data-action', el, e);
    });

    document.addEventListener('change', function (e) {
      var el = e.target;
      if (!el || !el.getAttribute) return;
      callHandler(changeHandlers, 'data-change', el, e);
    });

    document.addEventListener('input', function (e) {
      var el = e.target;
      if (!el || !el.getAttribute) return;
      callHandler(inputHandlers, 'data-input', el, e);
    });

    document.addEventListener('search', function (e) {
      var el = e.target;
      if (el && el.classList && el.classList.contains('admin-search-input') && !el.value && el.defaultValue && el.form) {
        el.form.submit();
      }
    }, true);

    document.addEventListener('submit', function (e) {
      var form = e.target;
      if (!form || !form.getAttribute) return;
      var sub = form.getAttribute('data-submit');
      if (sub === 'noop') { e.preventDefault(); return; }
      if (sub) {
        e.preventDefault();
        callHandler(submitHandlers, 'data-submit', form, e);
      }
    });
  }

  var SYAdmin = {
    modal: modal,
    pathBrowser: pathBrowser,
    batch: batch,
    uploader: uploader,
    normDir: normDir,
    on: function (name, fn) { actionHandlers[name] = fn; },
    onChange: function (name, fn) { changeHandlers[name] = fn; },
    onInput: function (name, fn) { inputHandlers[name] = fn; },
    onSubmit: function (name, fn) { submitHandlers[name] = fn; },
    register: function (handlers) {
      if (handlers.click) Object.assign(actionHandlers, handlers.click);
      if (handlers.change) Object.assign(changeHandlers, handlers.change);
      if (handlers.input) Object.assign(inputHandlers, handlers.input);
      if (handlers.submit) Object.assign(submitHandlers, handlers.submit);
    },
    syncSelects: sySyncSelects,
    updateBatchCounts: syUpdateBatchCounts,
    closeAllSelects: closeAllSelects
  };

  global.SYAdmin = SYAdmin;
  global.openModal = modal.open;
  global.closeModal = modal.close;
  global.sySyncSelects = sySyncSelects;
  global.syUpdateBatchCounts = syUpdateBatchCounts;
  global.syCloseAllSelects = closeAllSelects;

  function resetPageHandlers() {
    [actionHandlers, changeHandlers, inputHandlers, submitHandlers].forEach(function (map) {
      Object.keys(map).forEach(function (k) { delete map[k]; });
    });
  }

  function initAdminPjax() {
    var sidebar = document.getElementById('sidebar');
    if (!sidebar || !document.querySelector('main')) return;
    if (!global.history || !global.history.pushState || !global.fetch || !global.DOMParser) return;

    var cache = new Map();
    var inflight = new Map();
    var TTL = 15000;
    var navSeq = 0;
    var hoverTimer = null;

    function isEligibleAdminLink(a) {
      if (!a || !a.getAttribute) return false;
      var raw = a.getAttribute('href');
      if (!raw || raw.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(raw)) return false;
      if (a.target && a.target !== '_self') return false;
      if (a.hasAttribute('download') || a.hasAttribute('data-no-pjax')) return false;
      var u;
      try { u = new URL(a.href, global.location.href); } catch (e) { return false; }
      if (u.origin !== global.location.origin) return false;
      var p = u.pathname + u.search;
      if (!/(?:admin\.php|\/admin(?:\/|$))/i.test(p)) return false;
      if (/post-edit/i.test(p)) return false;
      return true;
    }

    function normUrl(href) {
      var u = new URL(href, global.location.href);
      u.hash = '';
      return u.href;
    }

    function fetchAdminHtml(href, useCache) {
      var key = normUrl(href);
      if (useCache) {
        var hit = cache.get(key);
        if (hit && (Date.now() - hit.ts) < TTL) return Promise.resolve(hit.html);
      }
      if (inflight.has(key)) return inflight.get(key);
      var req = fetch(key, {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'SY-PJAX', 'Accept': 'text/html' }
      }).then(function (resp) {
        inflight.delete(key);
        var ct = resp.headers.get('content-type') || '';
        if (!resp.ok || ct.indexOf('text/html') === -1) throw new Error('non-html');
        if (resp.redirected && !/(?:admin\.php|\/admin(?:\/|$))/i.test(resp.url)) throw new Error('redirect');
        return resp.text().then(function (html) {
          cache.set(key, { html: html, ts: Date.now() });
          if (cache.size > 12) {
            var oldest = cache.keys().next().value;
            if (oldest) cache.delete(oldest);
          }
          return html;
        });
      }, function (err) {
        inflight.delete(key);
        throw err;
      });
      inflight.set(key, req);
      return req;
    }

    function syncAdminChrome(doc) {
      var newLinks = doc.querySelectorAll('#sidebar a.nav-link[href]');
      var activeMap = new Map();
      newLinks.forEach(function (nl) {
        activeMap.set(nl.getAttribute('href'), {
          active: nl.classList.contains('active'),
          badge: nl.querySelector('.nav-badge') ? nl.querySelector('.nav-badge').textContent : ''
        });
      });
      sidebar.querySelectorAll('a.nav-link[href]').forEach(function (cl) {
        var info = activeMap.get(cl.getAttribute('href'));
        if (!info) return;
        cl.classList.toggle('active', info.active);
        var curBadge = cl.querySelector('.nav-badge');
        if (info.badge) {
          if (!curBadge) {
            curBadge = document.createElement('span');
            curBadge.className = 'nav-badge';
            cl.appendChild(curBadge);
          }
          curBadge.textContent = info.badge;
        } else if (curBadge && curBadge.parentNode) {
          curBadge.parentNode.removeChild(curBadge);
        }
      });
    }

    function syncPageScripts(doc) {
      document.querySelectorAll('script[src*="js/pages/admin/"]').forEach(function (s) {
        if (s.parentNode) s.parentNode.removeChild(s);
      });
      var newScripts = doc.querySelectorAll('script[src*="js/pages/admin/"]');
      newScripts.forEach(function (ns) {
        var el = document.createElement('script');
        el.src = ns.getAttribute('src');
        el.async = false;
        document.body.appendChild(el);
      });
    }

    function navigate(href, push) {
      var mySeq = ++navSeq;
      closeAllSelects();
      var curMain = document.querySelector('main');
      if (curMain) curMain.style.opacity = '0.78';

      fetchAdminHtml(href, push).then(function (html) {
        if (mySeq !== navSeq) return;
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var newMain = doc.querySelector('main');
        var isAdminDoc = doc.body && doc.body.classList.contains('is-admin');
        if (!newMain || !isAdminDoc) {
          global.location.href = href;
          return;
        }
        curMain = document.querySelector('main');
        if (!curMain || !curMain.parentNode) {
          global.location.href = href;
          return;
        }
        resetPageHandlers();
        curMain.parentNode.replaceChild(document.importNode(newMain, true), curMain);

        var curAfter = document.getElementById('sy-page-after');
        var newAfter = doc.getElementById('sy-page-after');
        if (curAfter && newAfter) {
          curAfter.innerHTML = newAfter.innerHTML;
        }
        var newTitle = doc.querySelector('title');
        if (newTitle) document.title = newTitle.textContent;

        syncAdminChrome(doc);
        if (push) {
          try { global.history.pushState({ syAdminPjax: true, url: href }, '', href); } catch (e) {}
        }
        // Close mobile drawer if open
        if (sidebar.classList.contains('translate-x-0')) {
          sidebar.classList.remove('translate-x-0');
          sidebar.classList.add('-translate-x-full');
          var bd = document.getElementById('mobile-backdrop');
          if (bd) bd.classList.add('hidden', 'opacity-0');
        }
        initAdminSelects();
        initBatchCounters();
        syncPageScripts(doc);
        global.scrollTo(0, 0);
      }, function () {
        if (mySeq !== navSeq) return;
        global.location.href = href;
      });
    }

    // Hover 65ms prefetch for sidebar admin links
    sidebar.addEventListener('pointerenter', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a.nav-link[href]') : null;
      if (!a || a.classList.contains('active') || !isEligibleAdminLink(a)) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(function () {
        fetchAdminHtml(a.href, true).catch(function () {});
      }, 65);
    }, true);
    sidebar.addEventListener('pointerleave', function () {
      clearTimeout(hoverTimer);
    }, true);

    // Intercept sidebar admin link clicks
    sidebar.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a.nav-link[href]') : null;
      if (!a || !isEligibleAdminLink(a)) return;
      if (normUrl(a.href) === normUrl(global.location.href)) return;
      e.preventDefault();
      navigate(a.href, true);
    });

    global.addEventListener('popstate', function () {
      if (/(?:admin\.php|\/admin(?:\/|$))/i.test(global.location.pathname + global.location.search)) {
        navigate(global.location.href, false);
      }
    });

    // Clear prefetch cache on any admin form submit so fresh data is loaded next
    document.addEventListener('submit', function () { cache.clear(); }, true);
  }

  function initAdmin() {
    initAdminSelects();
    initBatchCounters();
    initAdminDelegation();
    initAdminPjax();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAdmin);
  } else {
    initAdmin();
  }
})(window);
