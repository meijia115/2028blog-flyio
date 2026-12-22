/* 留言管理 页面脚本（接入数据库 & SYAdmin） */
(function (global) {
  'use strict';
  var U = SY.api;
  var msgBatch = SYAdmin.batch.bind({
    scope: '#message-list',
    selector: '#message-list .msg-checkbox',
    checkedSelector: '#message-list .msg-checkbox:checked'
  });
  function reloadAfter(res) { syReload(res, 500); }
  function idOf(btn) { return btn.closest('.stat-card').getAttribute('data-id'); }

  global.toggleAllCheckboxes = function (cb) { msgBatch.toggleAll(cb); };
  global.batchOp = function (op) {
    var list = msgBatch.checked();
    if (!list.length) { showToast('请先勾选'); return; }
    if (op !== 'delete') { apiPost(U.commentBatch, { op: op, ids: list.join(',') }).then(reloadAfter); return; }
    SYAdmin.batch.deleteIds({
      ids: list,
      url: U.commentBatch,
      extra: { op: op },
      title: '批量删除留言',
      msg: '确定删除选中的 ' + list.length + ' 条吗？其下的回复会一起删除。',
      okText: '确定删除',
      onDone: reloadAfter
    });
  };
  global.oneOp = function (btn, op) {
    var id = idOf(btn);
    if (op !== 'delete') { apiPost(U.commentBatch, { op: op, ids: id }).then(reloadAfter); return; }
    SYAdmin.batch.deleteIds({
      ids: [id],
      url: U.commentBatch,
      extra: { op: op },
      title: '删除留言',
      msg: '确定要删除这条吗？其下的回复会一起删除。',
      okText: '删除',
      onDone: reloadAfter
    });
  };
  global.blockOne = function (btn, what) {
    var id = idOf(btn);
    syConfirm({ title: '加入黑名单', msg: '拉黑后，这个 ' + (what === 'email' ? '邮箱' : 'IP') + ' 以后的留言会被直接拦截，这一条也会标为垃圾。确定吗？', okText: '确定拉黑', danger: true }).then(function (yes) {
      if (yes) apiPost(U.commentBlock, { id: id, what: what }).then(reloadAfter);
    });
  };
  global.toggleReplyArea = function (btn) {
    var area = btn.closest('.stat-card').querySelector('.reply-area');
    area.classList.toggle('hidden');
    if (!area.classList.contains('hidden')) area.querySelector('textarea').focus();
  };
  global.sendReply = function (btn) {
    var ta = btn.parentElement.querySelector('textarea');
    if (!ta.value.trim()) { showToast('请输入回复内容'); return; }
    btn.disabled = true;
    apiPost(U.commentReply, { id: idOf(btn), content: ta.value }).then(function (res) { btn.disabled = false; reloadAfter(res); });
  };

  /* 主人寄语 */
  global.editHostMessage = function () { SYAdmin.modal.open('host-message-modal'); };
  global.closeHostMessageModal = function () { SYAdmin.modal.close('host-message-modal'); };
  global.saveHostMessage = function () {
    apiPost(U.commentSettings, {
      host_message: document.getElementById('host-message-text').value,
      host_signature: document.getElementById('host-signature').value
    }).then(reloadAfter);
  };

  /* 评论设置（审核、验证题、黑名单、邮件通知） */
  function syncCommentAccordionMeta(acc) {
    if (!acc || !acc.id) return;
    if (acc.id === 'comment-blacklist-details') {
      var total = 0;
      acc.querySelectorAll('textarea').forEach(function (ta) {
        String(ta.value || '').split(/\r\n|\r|\n/).forEach(function (line) {
          if (line.trim() !== '') total++;
        });
      });
      var mBlk = document.getElementById('meta-comment-blacklist');
      if (mBlk) mBlk.textContent = total > 0 ? ('已配置 ' + total + ' 条') : '未配置';
    } else if (acc.id === 'comment-mail-details') {
      var sel = acc.querySelector('select[name="mail_enabled"]');
      var mMail = document.getElementById('meta-comment-mail');
      if (mMail && sel) mMail.textContent = sel.value === '1' ? '已开启' : '未开启';
    }
  }

  var settingsModal = document.getElementById('comment-settings-modal');
  if (settingsModal) {
    ['input', 'change'].forEach(function (ev) {
      settingsModal.addEventListener(ev, function (e) {
        var acc = e.target && e.target.closest ? e.target.closest('.sy-accordion') : null;
        if (!acc) return;
        acc.classList.add('is-dirty');
        syncCommentAccordionMeta(acc);
      });
    });
  }

  global.saveCommentSettings = function (form) {
    var data = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled) return;
      if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) return;
      data[el.name] = el.value;
    });
    var btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    apiPost(U.commentSettings, data).then(function (r) {
      if (btn) btn.disabled = false;
      showToast(r.msg);
      if (r.ok) {
        form.querySelectorAll('.sy-accordion.is-dirty').forEach(function (acc) {
          acc.classList.remove('is-dirty');
        });
        form.querySelectorAll('.sy-accordion').forEach(syncCommentAccordionMeta);
        SYAdmin.modal.close('comment-settings-modal');
      }
    });
    return false;
  };

  global.testMail = function (btn) {
    var form = btn && btn.closest ? btn.closest('form') : null;
    var payload = {};
    if (form) {
      ['mail_to', 'smtp_host', 'smtp_port', 'smtp_secure', 'smtp_user', 'smtp_pass', 'smtp_from'].forEach(function (k) {
        if (form[k]) payload[k] = form[k].value;
      });
    }
    var oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner animate-spin"></i> 发送中...';
    apiPost(U.mailTest, payload).then(function (r) {
      btn.disabled = false;
      btn.innerHTML = oldHtml;
      showToast((r && r.msg) || '测试完成', r && r.ok ? 3500 : 4500);
    });
  };

  SYAdmin.register({
    click: {
      'comments-edit-host': function () { global.editHostMessage(); },
      'comments-close-host': function () { global.closeHostMessageModal(); },
      'comments-save-host': function () { global.saveHostMessage(); },
      'comments-batch-op': function (el) { global.batchOp(el.dataset.op); },
      'comments-one-op': function (el) { global.oneOp(el, el.dataset.op); },
      'comments-block-one': function (el) { global.blockOne(el, el.dataset.what); },
      'comments-toggle-reply': function (el) { global.toggleReplyArea(el); },
      'comments-send-reply': function (el) { global.sendReply(el); },
      'comments-test-mail': function (el) { global.testMail(el); }
    },
    change: {
      'comments-toggle-all': function (el) { global.toggleAllCheckboxes(el); },
      'comments-auto-submit': function (el) { if (el.form) el.form.submit(); }
    },
    submit: {
      'comments-save-settings': function (form) { return global.saveCommentSettings(form); }
    }
  });
})(window);
