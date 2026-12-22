/* 文章编辑模块：媒体库弹窗、粘贴/拖拽上传与底部附件区 */
(function (global) {
  'use strict';
  var ctx = global.SYPostEdit;
  if (!ctx) return;
  var U = ctx.U, md = ctx.md, workspace = ctx.workspace, dropMask = ctx.dropMask;
  var idInput = ctx.idInput, attachList = ctx.attachList, attachCountEl = ctx.attachCountEl, pillAttachEl = ctx.pillAttachEl;
  var ensurePostId = ctx.ensurePostId, markDirty = ctx.markDirty, askConfirm = ctx.askConfirm;
  var saveCursor = ctx.saveCursor, insertMdText = ctx.insertMdText;

  function insertImageToEditor(src, fallbackAlt) {
    var caption = (document.getElementById('modal-img-alt') && document.getElementById('modal-img-alt').value.trim()) || '';
    var alt = (caption || fallbackAlt || '图片').replace(/[\[\]]/g, '');
    if (ctx.getPreviewMode() === 'full') global.toggleFullPreview();
    var capMd = caption ? (' "' + caption.replace(/"/g, '') + '"') : '';
    insertMdText('\n\n![' + alt + '](' + src + capMd + ')\n\n');
  }

  function renderMediaGrid(gridEl, items, emptyText) {
    gridEl.innerHTML = '';
    if (!items || !items.length) {
      gridEl.innerHTML = '<p class="text-xs editor-hint-text font-hand col-full">' + escHtml(emptyText) + '</p>';
      return;
    }
    items.forEach(function (it) {
      var isImg = it.is_image !== false;
      var hiddenTag = it.is_hidden ? '[已隐藏] ' : '';
      var hiddenBadge = it.is_hidden ? '<em class="img-pick-hidden" title="该文件在前台已设为隐藏，仅管理员可见">[已隐藏]</em>' : '';
      var btn = document.createElement('button');
      btn.type = 'button';
      if (isImg) {
        btn.className = 'img-pick-cell' + (it.is_hidden ? ' is-hidden-item' : '');
        btn.innerHTML = '<img loading="lazy" alt=""><span></span>'
          + hiddenBadge
          + (it.public === false ? '<em class="img-pick-lock" title="私有/加密内容"><i class="ph ph-lock"></i></em>' : '');
        btn.querySelector('img').src = it.thumb || it.url;
        btn.querySelector('span').textContent = hiddenTag + it.name + (it.sub ? ' · ' + it.sub : '');
        btn.onclick = function () {
          global.closeEditorModal('insert-image-modal');
          insertImageToEditor(it.url, it.name);
          showToast('图片已插入正文');
        };
      } else {
        btn.className = 'drive-pick-cell' + (it.is_hidden ? ' is-hidden-item' : '');
        btn.title = hiddenTag + it.name + (it.sub ? ' · ' + it.sub : '') + (it.size_human ? ' (' + it.size_human + ')' : '');
        btn.innerHTML =
          '<i class="ph ' + escHtml(it.icon || 'ph-file') + ' drive-pick-ico"></i>' +
          '<span class="drive-pick-name"></span>' +
          '<span class="drive-pick-meta"></span>' +
          hiddenBadge +
          (it.public === false ? '<em class="img-pick-lock" title="私有/加密内容"><i class="ph ph-lock"></i></em>' : '');
        btn.querySelector('.drive-pick-name').textContent = hiddenTag + it.name;
        btn.querySelector('.drive-pick-meta').textContent = (it.size_human || '') + (it.sub ? ' · ' + it.sub : '');
        btn.onclick = function () {
          global.closeEditorModal('insert-image-modal');
          if (ctx.getPreviewMode() === 'full') global.toggleFullPreview();
          var label = String(it.name || '网盘附件').replace(/[\[\]]/g, '');
          var suffix = it.size_human ? ('（' + it.size_human + '）') : '';
          var href = it.detail_url || it.url;
          insertMdText('[📜 ' + label + suffix + '](' + href + ')');
          showToast('网盘书签链接已插入正文');
        };
      }
      gridEl.appendChild(btn);
    });
  }

  global.switchImgModalTab = function (tab, btn) {
    document.querySelectorAll('#insert-image-modal .sub-tab-btn').forEach(function (b) {
      b.classList.toggle('active', btn ? b === btn : b.dataset.imgtab === tab);
    });
    ['local', 'album', 'drive'].forEach(function (t) {
      var paneEl = document.getElementById('img-pane-' + t);
      if (paneEl) paneEl.classList.toggle('hidden', t !== tab);
    });
    if (tab === 'album' && !ctx.getAlbumMediaLoaded()) global.loadPostMediaAlbums();
    if (tab === 'drive' && !ctx.getDriveMediaLoaded()) global.loadPostMediaDrive();
  };

  global.loadPostMediaAlbums = function (albumId) {
    var grid = document.getElementById('modal-album-grid');
    var sel = document.getElementById('modal-album-select');
    if (!grid) return;
    grid.innerHTML = '<p class="text-xs editor-hint-text font-hand">读取中...</p>';
    apiPost(U.postMedia, { source: 'album', album_id: albumId || 0 }).then(function (r) {
      if (!r.ok) { grid.innerHTML = '<p class="text-xs editor-hint-text font-hand">' + escHtml(r.msg || '读取失败') + '</p>'; return; }
      ctx.setAlbumMediaLoaded(true);
      if (sel && r.albums) {
        sel.innerHTML = '';
        if (!r.albums.length) {
          var emptyOpt = document.createElement('option');
          emptyOpt.value = '0';
          emptyOpt.textContent = '还没有创建相册';
          sel.appendChild(emptyOpt);
        } else {
          r.albums.forEach(function (a) {
            var opt = document.createElement('option');
            opt.value = a.id;
            opt.textContent = a.title + '（' + a.count + ' 张）' + (a.public ? '' : ' [私密/加密]');
            if (String(a.id) === String(r.album_id)) opt.selected = true;
            sel.appendChild(opt);
          });
        }
      }
      renderMediaGrid(grid, r.items, '这个相册还没有照片');
    });
  };

  global.loadPostMediaDrive = function () {
    var grid = document.getElementById('modal-drive-grid');
    var q = (document.getElementById('modal-drive-search') && document.getElementById('modal-drive-search').value.trim()) || '';
    var ft = (document.getElementById('modal-drive-type') && document.getElementById('modal-drive-type').value) || 'all';
    if (!grid) return;
    grid.innerHTML = '<p class="text-xs editor-hint-text font-hand">读取中...</p>';
    apiPost(U.postMedia, { source: 'drive', q: q, file_type: ft }).then(function (r) {
      if (!r.ok) { grid.innerHTML = '<p class="text-xs editor-hint-text font-hand">' + escHtml(r.msg || '读取失败') + '</p>'; return; }
      ctx.setDriveMediaLoaded(true);
      renderMediaGrid(grid, r.items, q ? '网盘里没有匹配的文件' : '网盘里还没有上传过文件');
    });
  };

  global.openDriveMediaModal = function () {
    global.openImageModal();
    global.switchImgModalTab('drive');
  };

  global.openImageModal = function () {
    saveCursor();
    document.getElementById('modal-img-url').value = '';
    document.getElementById('modal-img-alt').value = '';
    ctx.setAlbumMediaLoaded(false);
    ctx.setDriveMediaLoaded(false);
    global.switchImgModalTab('local');
    var wrap = document.getElementById('modal-attach-wrap');
    var grid = document.getElementById('modal-attach-grid');
    var imgs = ctx.getCachedFiles().filter(function (f) { return f.image; });
    if (imgs.length) {
      grid.innerHTML = '';
      imgs.forEach(function (f) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'img-pick-cell';
        btn.innerHTML = '<img loading="lazy" alt=""><span></span>';
        btn.querySelector('img').src = f.url;
        btn.querySelector('span').textContent = f.name;
        btn.onclick = function () {
          global.closeEditorModal('insert-image-modal');
          insertImageToEditor(f.url, f.name);
          showToast('图片已插入正文');
        };
        grid.appendChild(btn);
      });
      wrap.classList.remove('hidden');
    } else {
      wrap.classList.add('hidden');
    }
    SYAdmin.modal.open('insert-image-modal');
  };
  global.confirmInsertImageUrl = function () {
    var src = document.getElementById('modal-img-url').value.trim();
    if (!src) { showToast('请输入图片地址'); return; }
    global.closeEditorModal('insert-image-modal');
    insertImageToEditor(src, '图片');
  };
  global.uploadFromImageModal = function (files) {
    global.closeEditorModal('insert-image-modal');
    uploadAndInsertAtCursor(files);
  };


  function insertAttachment(f) {
    if (ctx.getPreviewMode() === 'full') global.toggleFullPreview();
    var label = f.name.replace(/[\[\]]/g, '');
    var lp = ctx.getLastPos(); var p = lp === null ? md.value.length : lp, v = md.value;
    var pre = (p === 0 || v[p - 1] === '\n') ? '' : '\n\n';
    var text = f.image ? (pre + '![' + label + '](' + f.url + ')\n\n') : '[📎 下载：' + label + '（' + f.size + '）](' + f.url + ')';
    insertMdText(text);
    showToast(f.image ? '图片已插入正文' : '下载链接已插入正文');
  }

  /* ---------- 粘贴截图 & 拖拽图片进正文直接上传并替换占位 ---------- */
  function uploadSingleFile(postId, file) {
    var fd = new FormData();
    fd.append('post_id', postId);
    fd.append('file', file);
    return fetch(U.attachUpload, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-CSRF-Token': SY.csrf, 'Accept': 'application/json' },
      body: fd
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, msg: '服务器返回异常，文件可能超过上传上限' }; });
    }, function () {
      return { ok: false, msg: '网络错误，上传失败' };
    });
  }

  function uploadAndInsertAtCursor(files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    if (ctx.getPreviewMode() === 'full') global.toggleFullPreview();

    var placeholders = list.map(function (f) {
      var tokenId = ctx.nextUpCounter();
      var fname = f.name || ('image-' + tokenId + '.png');
      var ph = '![正在上传 ' + fname.replace(/[\[\]()]/g, '') + '...](uploading-' + tokenId + ')';
      var lp = ctx.getLastPos(); var p = lp === null ? md.value.length : lp, v = md.value;
      var pre = (p === 0 || v[p - 1] === '\n') ? '' : '\n';
      insertMdText(pre + ph + '\n');
      return { file: f, token: ph };
    });

    ensurePostId().then(function (postId) {
      if (!postId) {
        placeholders.forEach(function (p) { removePlaceholder(p); });
        showToast('未能自动创建草稿，请先填写标题或检查登录状态');
        return;
      }
      (function next(i) {
        if (i >= placeholders.length) { loadAttachments(false); return; }
        var p = placeholders[i];
        uploadSingleFile(postId, p.file).then(function (r) {
          if (r && r.ok) {
            replacePlaceholderWithFile(p, r);
          } else {
            removePlaceholder(p);
            showToast((r && r.msg) || '上传失败');
          }
          next(i + 1);
        });
      })(0);
    });
  }

  function replacePlaceholderWithFile(p, f) {
    var label = (f.name || '图片').replace(/[\[\]]/g, '');
    var target = f.image ? '![' + label + '](' + f.url + ')' : '[📎 下载：' + label + '（' + f.size + '）](' + f.url + ')';
    var idx = md.value.indexOf(p.token);
    if (idx > -1) {
      var curStart = md.selectionStart;
      md.value = md.value.slice(0, idx) + target + md.value.slice(idx + p.token.length);
      var diff = target.length - p.token.length;
      if (curStart > idx) md.selectionStart = md.selectionEnd = Math.max(0, curStart + diff);
    } else {
      md.value += '\n\n' + target + '\n\n';
    }
    markDirty();
  }

  function removePlaceholder(p) {
    md.value = md.value.replace('\n' + p.token + '\n', '').replace(p.token, '');
    markDirty();
  }

  function clipboardImages(e) {
    var cd = e.clipboardData;
    if (!cd) return [];
    var imgs = [];
    if (cd.items) {
      Array.prototype.forEach.call(cd.items, function (it) {
        if (it.kind === 'file' && /^image\//.test(it.type)) {
          var f = it.getAsFile();
          if (f) {
            if (!f.name || f.name === 'image.png') {
              var ext = (it.type.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '');
              try { f = new File([f], 'screenshot-' + Date.now() + '.' + ext, { type: it.type }); } catch (err) {}
            }
            imgs.push(f);
          }
        }
      });
    }
    if (!imgs.length && cd.files && cd.files.length) {
      Array.prototype.forEach.call(cd.files, function (f) {
        if (/^image\//.test(f.type)) imgs.push(f);
      });
    }
    return imgs;
  }

  md.addEventListener('paste', function (e) {
    var imgs = clipboardImages(e);
    if (!imgs.length) return;
    e.preventDefault();
    saveCursor();
    uploadAndInsertAtCursor(imgs);
  });

  /* 正文区拖拽文件直接上传并插入 */
  var dragDepth = 0;
  function hasFiles(e) {
    return e.dataTransfer && e.dataTransfer.types && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') > -1;
  }
  workspace.addEventListener('dragenter', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    dropMask.classList.remove('hidden');
  });
  workspace.addEventListener('dragover', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
  });
  workspace.addEventListener('dragleave', function (e) {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropMask.classList.add('hidden');
  });
  workspace.addEventListener('drop', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dropMask.classList.add('hidden');
    saveCursor();
    if (e.dataTransfer.files && e.dataTransfer.files.length) {
      uploadAndInsertAtCursor(e.dataTransfer.files);
    }
  });

  /* ---------- 底部附件区 ---------- */
  function loadAttachments(insertNew, autoIds) {
    var id = idInput.value;
    if (!id || id === '0' || !attachList) return;
    attachList.innerHTML = '<p class="text-xs editor-hint-text font-hand">读取中...</p>';
    apiPost(U.attachList, { post_id: id }).then(function (res) {
      if (!res.ok) { attachList.textContent = res.msg; return; }
      ctx.setCachedFiles(res.files || []);
      if (attachCountEl) attachCountEl.textContent = String(ctx.getCachedFiles().length);
      if (pillAttachEl) pillAttachEl.textContent = ctx.getCachedFiles().length ? ('附件 ' + ctx.getCachedFiles().length) : '附件';
      attachList.innerHTML = '';
      if (!ctx.getCachedFiles().length) {
        attachList.innerHTML = '<p class="text-xs editor-hint-text font-hand">还没有附件。支持直接粘贴截图到正文或拖拽文件到下方。</p>';
        return;
      }
      ctx.getCachedFiles().forEach(function (f) {
        var row = document.createElement('div');
        row.className = 'file-item';
        var leftHtml = f.image
          ? '<img class="attach-thumb" alt=""><span class="att-name"></span>'
          : '<i class="ph ph-file text-[#bfa57d] text-xl"></i><span class="att-name"></span>';
        row.innerHTML = '<div class="att-row-left">' + leftHtml + '</div>'
          + '<div class="flex items-center gap-2 flex-shrink-0"><span class="att-size editor-hint-text text-sm font-hand"></span>'
          + (f.image ? '<button type="button" class="btn btn-outline btn-sm att-insert" title="插入正文"><i class="ph ph-arrow-line-down"></i> 插入</button>' : '<button type="button" class="btn btn-outline btn-sm att-insert" title="插入下载链接"><i class="ph ph-link"></i> 插入</button>')
          + '<a class="btn btn-outline btn-sm" target="_blank" title="下载"><i class="ph ph-download-simple"></i></a>'
          + '<button type="button" class="btn btn-danger btn-sm att-del" title="移除"><i class="ph ph-x"></i></button></div>';
        if (f.image) row.querySelector('.attach-thumb').src = f.url;
        row.querySelector('.att-name').textContent = f.name;
        row.querySelector('.att-size').textContent = f.size;
        row.querySelector('a').href = f.url;
        row.querySelector('.att-insert').onclick = function () { insertAttachment(f); };
        row.querySelector('.att-del').onclick = function () {
          askConfirm('移除附件', '从文章中移除「' + f.name + '」吗？（存储中的原文件会保留）', '移除', true).then(function (yes) {
            if (!yes) return;
            apiPost(U.attachDelete, { id: f.id }).then(function (r) { showToast(r.msg); loadAttachments(false); });
          });
        };
        attachList.appendChild(row);
      });
      if (insertNew && autoIds && autoIds.length) {
        ctx.getCachedFiles().forEach(function (f) {
          if (autoIds.indexOf(f.id) > -1) insertAttachment(f);
        });
      }
    });
  }

  global.uploadAttachments = function (files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    var autoIds = [];
    ensurePostId().then(function (postId) {
      if (!postId) { showToast('未能自动创建草稿，请先填写标题或重试'); return; }
      (function next(i) {
        if (i >= list.length) { loadAttachments(true, autoIds); return; }
        showToast('上传中：' + list[i].name);
        uploadSingleFile(postId, list[i]).then(function (r) {
          showToast(r.msg);
          if (r.ok && r.id) autoIds.push(r.id);
          next(i + 1);
        });
      })(0);
    });
  };

  var adrop = document.getElementById('attach-drop');
  if (adrop) {
    ['dragenter', 'dragover'].forEach(function (ev) { adrop.addEventListener(ev, function (e) { e.preventDefault(); adrop.classList.add('drag-over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { adrop.addEventListener(ev, function (e) { e.preventDefault(); adrop.classList.remove('drag-over'); }); });
    adrop.addEventListener('drop', function (e) { global.uploadAttachments(e.dataTransfer.files); });
  }


  var driveSearchEl = document.getElementById('modal-drive-search');
  if (driveSearchEl) {
    driveSearchEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); global.loadPostMediaDrive(); }
    });
  }

  ctx._loadAttachments = loadAttachments;
})(window);
