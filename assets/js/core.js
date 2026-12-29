/* ===================================================================
   岁月博客 core.js（由原 shared.js 整理）
   阶段1：仍为前端演示逻辑；阶段3起登录/加密改为服务器端校验
   "三十而立" 博客 — 全局公共脚本
   所有前端页面 & 后台页面共享此文件
   统一：登录管理 / Toast / Tab 切换 / 抽屉 / 进度条 / 灯箱 / 弹窗
   =================================================================== */
(function(global) {
  'use strict';

  function readJsonConfig(id) {
    var el = document.getElementById(id);
    if (!el) return null;
    try {
      return JSON.parse(el.textContent || el.innerText || 'null');
    } catch (e) {
      return null;
    }
  }
  if (!global.SY) {
    var parsedSy = readJsonConfig('sy-config');
    if (parsedSy && typeof parsedSy === 'object') global.SY = parsedSy;
  }

  function copyText(text) {
    var s = String(text == null ? '' : text);
    if (!s) return Promise.resolve(false);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(s).then(function () { return true; }, function () {
        return legacyCopyText(s);
      });
    }
    return Promise.resolve(legacyCopyText(s));
  }
  function legacyCopyText(s) {
    try {
      var ta = document.createElement('textarea');
      ta.value = s;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  var ADMIN_STORAGE_KEY = 'blog_admin_logged_in';

  /* -------------------------------------------------------------------
     1. Toast 通知
     ------------------------------------------------------------------- */
  function createToastContainer() {
    var el = document.getElementById('global-toast');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'global-toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
    return el;
  }

  function showToast(msg, duration, type) {
    var kind = type || '';
    var ms = 2200;
    if (typeof duration === 'string') {
      kind = duration;
      ms = (kind === 'err' || kind === 'error') ? 3500 : 2200;
    } else if (typeof duration === 'number' && !isNaN(duration) && duration > 0) {
      ms = duration;
    }
    var el = createToastContainer();
    el.textContent = msg;
    el.classList.toggle('toast-err', kind === 'err' || kind === 'error');
    el.classList.add('show');
    clearTimeout(el._timeout);
    el._timeout = setTimeout(function() { el.classList.remove('show'); }, ms);
  }

  /* -------------------------------------------------------------------
     2. Tab 切换（支持通过 data-tab-url="query|hash" 自动记忆当前 Tab）
     ------------------------------------------------------------------- */
  function switchTab(btn, panelId) {
    var bar = btn.parentElement;
    if (!bar) return;

    bar.querySelectorAll('.tab-btn').forEach(function(b) { b.classList.remove('active'); });
    btn.classList.add('active');

    var container = findTabContainer(btn);
    if (!container) return;

    container.querySelectorAll('.tab-panel').forEach(function(p) { p.classList.remove('active'); });
    var panel = document.getElementById(panelId);
    if (panel) panel.classList.add('active');

    container.querySelectorAll('[data-tab-action]').forEach(function(act) {
      act.classList.toggle('hidden', act.getAttribute('data-tab-action') !== panelId);
    });

    var syncMode = bar.getAttribute('data-tab-url');
    if (syncMode && global.history && global.history.replaceState) {
      try {
        var u = new URL(global.location.href);
        if (syncMode === 'query') {
          u.searchParams.set('tab', panelId.replace(/^tab-/, ''));
          if (panelId !== 'tab-storage') u.searchParams.delete('sub');
          u.hash = '';
        } else if (syncMode === 'hash') {
          u.hash = panelId;
        }
        global.history.replaceState(null, '', u.toString());
      } catch (e) {}
    }
    if (global.syUpdateBatchCounts) global.syUpdateBatchCounts();
  }

  function findTabContainer(el) {
    var p = el.parentElement;
    while (p) {
      if (p.querySelector('.tab-panel')) return p;
      p = p.parentElement;
    }
    return document;
  }

  /* -------------------------------------------------------------------
     4. 管理员登录 / 登出
     ------------------------------------------------------------------- */
  function isAdmin() {
    return document.body.classList.contains('is-admin');
  }

  function setAdmin(state) {
    var menus = document.querySelectorAll('.admin-menu-item');
    if (state) {
      document.body.classList.add('is-admin');
      menus.forEach(function(m) { m.style.visibility = 'visible'; m.style.opacity = '1'; m.style.maxHeight = '300px'; m.style.transform = 'translateY(0)'; });
    } else {
      document.body.classList.remove('is-admin');
      localStorage.removeItem(ADMIN_STORAGE_KEY);
      menus.forEach(function(m) { m.style.opacity = '0'; m.style.maxHeight = '0'; m.style.transform = 'translateY(10px)'; m.style.visibility = 'hidden'; });
    }
  }

  /* 登录状态以服务器为准（window.SY.admin 由 PHP 输出），不再存放在浏览器本地 */
  function restoreAdmin() {
    try { localStorage.removeItem(ADMIN_STORAGE_KEY); } catch (e) {}
    if (global.SY && SY.admin) setAdmin(true);
  }

  /* 按需懒获取 CSRF 令牌（配合匿名公开 GET 免启动 Session） */
  var csrfPromise = null;
  function syncCsrf(token) {
    if (!token || typeof token !== 'string') return '';
    if (global.SY) SY.csrf = token;
    var meta = document.querySelector('meta[name="csrf-token"]');
    if (meta) meta.setAttribute('content', token);
    return token;
  }

  function ensureCsrf() {
    if (global.SY && SY.csrf) return Promise.resolve(SY.csrf);
    var meta = document.querySelector('meta[name="csrf-token"]');
    var mVal = meta ? (meta.getAttribute('content') || '') : '';
    if (mVal) return Promise.resolve(syncCsrf(mVal));
    var csrfUrl = (global.SY && SY.urls && SY.urls.csrf) || '';
    if (!csrfUrl) return Promise.resolve('');
    if (csrfPromise) return csrfPromise;
    csrfPromise = fetch(csrfUrl, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    }).then(function (r) {
      return r.json();
    }).then(function (res) {
      csrfPromise = null;
      return (res && res.csrf) ? syncCsrf(res.csrf) : '';
    }, function () {
      csrfPromise = null;
      return '';
    });
    return csrfPromise;
  }

  /* 带 CSRF 令牌的 POST 请求，返回 JSON（令牌为空时先按需向 /api/csrf 拉取） */
  function apiPost(url, data) {
    var body = new URLSearchParams();
    Object.keys(data || {}).forEach(function (k) { body.append(k, data[k]); });
    return ensureCsrf().then(function (token) {
      return fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-CSRF-Token': token || (global.SY && SY.csrf) || '', 'Accept': 'application/json' },
        body: body
      });
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, msg: '服务器返回异常（' + r.status + '）' }; });
    }).then(function (res) {
      if (res && res.csrf) syncCsrf(res.csrf);
      return res;
    }, function () { return { ok: false, msg: '网络连接失败，请稍后再试' }; });
  }

  /* -------------------------------------------------------------------
     5. 密码弹窗 (管理员登录) & 已登录「主」字菜单
     ------------------------------------------------------------------- */
  var hostMenuEl = null;
  function closeHostMenu() {
    if (hostMenuEl) hostMenuEl.classList.add('hidden');
  }
  function openHostMenu(anchorEl) {
    if (!hostMenuEl) {
      hostMenuEl = document.createElement('div');
      hostMenuEl.id = 'sy-host-menu';
      hostMenuEl.className = 'sy-host-menu modal-paper-bg hidden';
      var uAdmin = (global.SY && SY.urls && SY.urls.admin) || '/admin.php';
      var uNew = (global.SY && SY.urls && SY.urls.postNew) || '/admin.php?m=post-edit';
      hostMenuEl.innerHTML = ''
        + '<a class="sy-host-item" href="' + uAdmin + '"><i class="ph ph-gauge"></i> 进入后台管理</a>'
        + '<a class="sy-host-item" href="' + uNew + '"><i class="ph ph-pen-nib"></i> 写新文章</a>'
        + '<div class="sy-host-sep"></div>'
        + '<button type="button" class="sy-host-item is-danger" id="sy-host-logout"><i class="ph ph-sign-out"></i> 收起私印（退出）</button>';
      document.body.appendChild(hostMenuEl);
      hostMenuEl.querySelector('#sy-host-logout').addEventListener('click', function () {
        closeHostMenu();
        if (global.logoutAdmin) global.logoutAdmin();
      });
      document.addEventListener('click', function (e) {
        if (!hostMenuEl || hostMenuEl.classList.contains('hidden')) return;
        if (!hostMenuEl.contains(e.target) && !e.target.closest('.seal-btn')) closeHostMenu();
      });
    }
    var willOpen = hostMenuEl.classList.contains('hidden');
    if (!willOpen) { closeHostMenu(); return; }
    hostMenuEl.classList.remove('hidden');
    if (anchorEl && anchorEl.getBoundingClientRect) {
      var r = anchorEl.getBoundingClientRect();
      var mw = hostMenuEl.offsetWidth || 168;
      var left = Math.min(Math.max(8, r.right - mw), global.innerWidth - mw - 8);
      if (r.left < 260 && global.innerWidth >= 768) left = Math.min(r.left, global.innerWidth - mw - 8);
      hostMenuEl.style.top = Math.min(r.bottom + 8, global.innerHeight - 150) + 'px';
      hostMenuEl.style.left = left + 'px';
    } else {
      hostMenuEl.style.top = '60px';
      hostMenuEl.style.right = '20px';
      hostMenuEl.style.left = 'auto';
    }
  }

  function initPasswordModal() {
    var modal = document.getElementById('password-modal');
    if (!modal) return;

    var userInput = document.getElementById('login-username');
    var input = document.getElementById('password-input');
    var totpWrap = document.getElementById('login-totp-wrap');
    var totpInput = document.getElementById('login-totp-input');
    var totpHint = document.getElementById('login-totp-hint');
    var submitBtn = document.getElementById('password-submit');
    var cancelBtn = document.getElementById('password-cancel');
    var tsBox = document.getElementById('login-turnstile-widget');
    var tsHint = document.getElementById('login-turnstile-hint');

    var busy = false;
    var tsWidgetId = null;
    var tsSizeMode = '';
    var tsToken = '';
    var tsLoading = false;
    var tsTimer = null;
    var tsScriptEl = null;

    function tsCfg() {
      return (global.SY && SY.turnstile && SY.turnstile.active && SY.turnstile.siteKey && tsBox) ? SY.turnstile : null;
    }

    function setTsHint(msg) {
      if (tsBox) tsBox.classList.toggle('is-error', !!msg);
      if (!tsHint) return;
      tsHint.textContent = msg || '';
      tsHint.classList.toggle('hidden', !msg);
    }

    function desiredTsSize() {
      return 'flexible';
    }

    function fitTurnstileScale() {
      if (!tsBox) return;
      var wrap = tsBox.parentElement || tsBox;
      var w = wrap.getBoundingClientRect ? wrap.getBoundingClientRect().width : 0;
      var child = tsBox.firstElementChild;
      if (w > 0 && w < 300) {
        var scale = w / 300;
        tsBox.style.minHeight = '0';
        tsBox.style.height = Math.ceil(65 * scale) + 'px';
        if (child) {
          child.style.width = '300px';
          child.style.maxWidth = 'none';
          child.style.flexShrink = '0';
          child.style.transformOrigin = 'center center';
          child.style.transform = 'scale(' + scale.toFixed(4) + ')';
        }
      } else {
        tsBox.style.minHeight = '';
        tsBox.style.height = '';
        if (child) {
          child.style.width = '';
          child.style.maxWidth = '';
          child.style.flexShrink = '';
          child.style.transformOrigin = '';
          child.style.transform = '';
        }
      }
    }

    function resetTurnstile() {
      tsToken = '';
      if (global.turnstile && tsWidgetId !== null) {
        try { global.turnstile.reset(tsWidgetId); } catch (_) {}
      }
    }

    function renderTurnstile() {
      var cfg = tsCfg();
      if (!cfg) return;
      setTsHint('');
      var nextMode = desiredTsSize();
      if (global.turnstile && typeof global.turnstile.render === 'function') {
        tsBox.classList.remove('is-loading');
        if (tsWidgetId !== null) {
          fitTurnstileScale();
          resetTurnstile();
          return;
        }
        tsSizeMode = nextMode;
        tsWidgetId = global.turnstile.render('#login-turnstile-widget', {
          sitekey: cfg.siteKey,
          theme: 'light',
          size: nextMode,
          callback: function (t) {
            tsToken = t || '';
            tsBox.classList.remove('is-loading');
            setTsHint('');
            fitTurnstileScale();
          },
          'expired-callback': function () {
            tsToken = '';
            setTsHint('人机验证已过期，请重新验证');
          },
          'error-callback': function () {
            tsToken = '';
            tsBox.classList.remove('is-loading');
            setTsHint('人机验证异常，请点击或刷新重试');
          }
        });
        fitTurnstileScale();
        return;
      }
      tsBox.classList.add('is-loading');
      if (tsLoading) return;
      tsLoading = true;
      if (tsScriptEl && tsScriptEl.parentNode) {
        tsScriptEl.parentNode.removeChild(tsScriptEl);
        tsScriptEl = null;
      }
      var s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.defer = true;
      tsScriptEl = s;
      clearTimeout(tsTimer);
      tsTimer = setTimeout(function () {
        if (!tsLoading) return;
        tsLoading = false;
        tsBox.classList.remove('is-loading');
        setTsHint('人机验证组件加载超时，请检查网络连接后重试');
      }, 10000);
      s.onload = function () {
        clearTimeout(tsTimer);
        tsLoading = false;
        if (!modal.classList.contains('hidden')) renderTurnstile();
      };
      s.onerror = function () {
        clearTimeout(tsTimer);
        tsLoading = false;
        tsBox.classList.remove('is-loading');
        setTsHint('人机验证组件加载失败，请检查网络后重试');
      };
      document.head.appendChild(s);
    }

    function submit() {
      if (busy || !input) return;
      if (userInput && !userInput.value.trim()) { showToast('请输入用户名'); userInput.focus(); return; }
      if (!input.value) { showToast('请输入印泥密码'); input.focus(); return; }
      if (!global.SY || !SY.urls) { showToast('预览版无法登录，请安装后使用'); return; }
      var payload = { username: userInput ? userInput.value.trim() : '', password: input.value };
      if (totpInput && totpWrap && !totpWrap.classList.contains('hidden')) {
        payload.totp_code = totpInput.value.trim();
        if (!payload.totp_code) {
          showToast('请输入 6 位动态验证码或恢复码');
          totpInput.focus();
          return;
        }
      }
      var cfg = tsCfg();
      if (cfg) {
        var token = tsToken || (global.turnstile && tsWidgetId !== null && global.turnstile.getResponse ? global.turnstile.getResponse(tsWidgetId) : '');
        if (!token) {
          showToast('请先完成人机验证');
          renderTurnstile();
          return;
        }
        payload.turnstile_token = token;
      }
      busy = true;
      apiPost(SY.urls.login, payload).then(function (res) {
        busy = false;
        if (!res.ok) {
          if (res.need_2fa && totpWrap && totpInput) {
            totpWrap.classList.remove('hidden');
            if (totpHint) {
              totpHint.textContent = res.msg || '请输入 6 位动态验证码或恢复码';
              totpHint.classList.remove('hidden');
            }
            totpInput.value = '';
            setTimeout(function () { totpInput.focus(); }, 60);
            if (res.turnstile_reset) resetTurnstile();
            showToast(res.msg || '请进行双因素验证');
            return;
          }
          input.value = '';
          if (res.turnstile_reset) resetTurnstile();
          showToast(res.msg || '登录失败');
          return;
        }
        input.value = '';
        if (totpInput) totpInput.value = '';
        if (totpWrap) totpWrap.classList.add('hidden');
        if (totpHint) totpHint.classList.add('hidden');
        resetTurnstile();
        showToast(res.msg || '登录成功');
        setAdmin(true);
        modal.classList.add('hidden');
        SY.admin = true;
        /* 从后台被拦截跳转过来的，登录后直接进入后台 */
        if (SY.login) setTimeout(function () { global.location.href = SY.urls.admin; }, 400);
      });
    }


    if (submitBtn) submitBtn.addEventListener('click', submit);
    if (cancelBtn) cancelBtn.addEventListener('click', function() { modal.classList.add('hidden'); });
    if (input) input.addEventListener('keydown', function(e) { if (e.key === 'Enter') submit(); });
    if (totpInput) totpInput.addEventListener('keydown', function(e) { if (e.key === 'Enter') submit(); });
    if (userInput) userInput.addEventListener('keydown', function(e) { if (e.key === 'Enter') { e.preventDefault(); input.focus(); } });
    global.addEventListener('resize', function () {
      if (!modal.classList.contains('hidden') && tsCfg()) {
        fitTurnstileScale();
      }
    });

    global.showPasswordModal = function(anchorEl) {
      if (global.SY && SY.admin) { openHostMenu(anchorEl); return; }
      ensureCsrf();
      modal.classList.remove('hidden');
      if (input) input.value = '';
      renderTurnstile();
      var first = userInput && !userInput.value ? userInput : input;
      if (first) setTimeout(function() { first.focus(); }, 100);
    };
    if (global.SY && SY.login && !SY.admin) global.showPasswordModal();
  }

  /* -------------------------------------------------------------------
     6. 加密内容弹窗（文章 / 相册 / 网盘统一复用）
     ------------------------------------------------------------------- */
  function initEncryptModal() {
    var modal = document.getElementById('encrypt-password-modal');
    if (!modal) return;

    var input = document.getElementById('encrypt-input');
    var submitBtn = document.getElementById('encrypt-submit');
    var cancelBtn = document.getElementById('encrypt-cancel');
    var titleEl = document.getElementById('encrypt-title');
    var headingEl = document.getElementById('encrypt-heading');
    var errEl = document.getElementById('encrypt-error');
    var currentItem = null, onSuccess = null, unlockUrl = null, busy = false;

    function setError(msg) {
      if (errEl) {
        errEl.textContent = msg || '';
        errEl.classList.toggle('hidden', !msg);
      }
      if (input) input.classList.toggle('is-error', !!msg);
    }

    function close() {
      modal.classList.add('hidden');
      setError('');
      currentItem = null;
      onSuccess = null;
      unlockUrl = null;
    }

    /* 口令交给服务器校验，通过后跳转（正文只有校验通过才会输出） */
    function submit() {
      if (busy || !input) return;
      if (!input.value.trim()) {
        setError('请输入启封口令');
        input.focus();
        return;
      }
      if (!unlockUrl) { setError('预览版无法校验口令'); return; }
      busy = true;
      setError('');
      apiPost(unlockUrl, { password: input.value }).then(function (res) {
        busy = false;
        if (!res || !res.ok) {
          var errMsg = (res && res.msg) ? String(res.msg) : '';
          if (!errMsg || /^服务器返回异常/.test(errMsg)) {
            errMsg = '口令错误，请重新输入';
          }
          setError(errMsg);
          input.value = '';
          input.focus();
          return;
        }
        setError('');
        showToast(res.msg || '启封成功');
        var item = currentItem, cb = onSuccess;
        close();
        if (item) item.classList.add('encrypted-unlocked');
        if (cb) cb(item, res);
        else if (res.url) global.location.href = res.url;
        else global.location.reload();
      });
    }

    if (submitBtn) submitBtn.addEventListener('click', submit);
    if (cancelBtn) cancelBtn.addEventListener('click', close);
    if (input) {
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
      input.addEventListener('input', function () { setError(''); });
    }

    global.openEncryptModal = function (item, title, callback, url, heading) {
      ensureCsrf();
      currentItem = item || null;
      onSuccess = callback || null;
      unlockUrl = url || (item && item.getAttribute('data-unlock-url')) || null;
      setError('');
      if (headingEl) headingEl.textContent = heading || '密文启封';
      if (titleEl) titleEl.textContent = title || '加密内容';
      modal.classList.remove('hidden');
      if (input) { input.value = ''; setTimeout(function () { input.focus(); }, 100); }
    };

    document.querySelectorAll('.entry-encrypted[data-unlock-url]').forEach(function (el) {
      if (el.dataset.encryptBound === '1') return;
      el.dataset.encryptBound = '1';
      el.addEventListener('click', function (e) {
        if (el.classList.contains('encrypted-unlocked')) return;
        e.preventDefault();
        var t = el.querySelector('.entry-title-text, .file-name');
        global.openEncryptModal(el, t ? t.textContent.trim() : '加密内容');
      });
    });
  }

  /* -------------------------------------------------------------------
     7. 相册解锁兼容入口（统一复用 #encrypt-password-modal）
     ------------------------------------------------------------------- */
  function initAlbumUnlockModal() {
    global.openAlbumUnlock = function (title, unlockUrl) {
      if (global.openEncryptModal) {
        global.openEncryptModal(null, '解锁《' + title + '》', null, unlockUrl, '密卷启封');
      }
    };
  }

  /* -------------------------------------------------------------------
     8 & 9. 阅读进度条 & 回到顶部（同时兼容 window 与内层滚动容器）
     ------------------------------------------------------------------- */
  function findScrollContainers() {
    var out = [];
    document.querySelectorAll('main.overflow-y-auto, main .overflow-y-auto, .content').forEach(function (el) {
      if (out.indexOf(el) < 0) out.push(el);
    });
    return out;
  }

  function currentScrollInfo(containers) {
    var doc = document.documentElement;
    var winTop = global.scrollY || doc.scrollTop || document.body.scrollTop || 0;
    var winMax = Math.max(0, doc.scrollHeight - doc.clientHeight);
    var bestTop = winTop, bestMax = winMax, bestRatio = winMax > 0 ? winTop / winMax : 0;
    containers.forEach(function (el) {
      var max = el.scrollHeight - el.clientHeight;
      if (max > 40) {
        var r = el.scrollTop / max;
        if (el.scrollTop > bestTop || winMax <= 40) {
          bestTop = el.scrollTop;
          bestMax = max;
          bestRatio = r;
        }
      }
    });
    return { top: bestTop, max: bestMax, ratio: bestRatio };
  }

  function initScrollChrome() {
    var bar = document.querySelector('.reading-progress');
    var btn = document.getElementById('back-to-top');
    if (!bar && !btn) return;
    var containers = findScrollContainers();
    var ticking = false;

    function refresh() {
      ticking = false;
      var info = currentScrollInfo(containers);
      if (bar) {
        bar.style.width = info.max > 180
          ? Math.min(Math.max(info.ratio * 100, 0), 100) + '%'
          : '0%';
      }
      if (btn) btn.classList.toggle('visible', info.top > 360);
    }
    function onScroll() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(refresh);
      }
    }
    global.addEventListener('scroll', onScroll, { passive: true });
    containers.forEach(function (el) { el.addEventListener('scroll', onScroll, { passive: true }); });
    if (btn) {
      btn.addEventListener('click', function () {
        global.scrollTo({ top: 0, behavior: 'smooth' });
        containers.forEach(function (el) {
          if (el.scrollTop > 0 && el.scrollTo) el.scrollTo({ top: 0, behavior: 'smooth' });
          else el.scrollTop = 0;
        });
      });
    }
    refresh();
  }

  /* -------------------------------------------------------------------
     11. 灯箱 (相册浏览 + 日志正文插图点击放大)
     ------------------------------------------------------------------- */
  function initLightbox() {
    var lightbox = document.getElementById('lightbox');
    if (!lightbox) return;

    var currentIndex = 0;
    var items = [];
    var loadSeq = 0;
    var stageView = lightbox.querySelector('.lightbox-stage-view');
    var area = lightbox.querySelector('.lightbox-img-area');
    var lbImg = area ? area.querySelector('img') : null;
    var loadingEl = stageView ? stageView.querySelector('.lightbox-loading') : null;
    var loadingTextEl = loadingEl ? loadingEl.querySelector('.lightbox-loading-text') : null;
    var spinnerEl = loadingEl ? loadingEl.querySelector('.lightbox-spinner') : null;
    var counterEl = lightbox.querySelector('.lightbox-counter');
    var sourceEl = lightbox.querySelector('.lightbox-source');
    var bodyWrap = lightbox.querySelector('.lightbox-body-wrap');
    var bodyEl = lightbox.querySelector('.lightbox-body');
    var titleEl = lightbox.querySelector('.lightbox-title');
    var submetaEl = lightbox.querySelector('.lightbox-submeta');
    var descEl = lightbox.querySelector('.lightbox-desc');
    var exifEl = lightbox.querySelector('.lightbox-exif');
    var thumbsEl = lightbox.querySelector('.lightbox-thumbs');
    var prevBtn = lightbox.querySelector('.lightbox-nav-prev');
    var nextBtn = lightbox.querySelector('.lightbox-nav-next');
    var dlEl = document.getElementById('lightbox-dl');
    var zoomBtn = document.getElementById('lightbox-zoom');

    function syncScrollFade() {
      if (!bodyWrap || !bodyEl) return;
      var hasMore = bodyEl.scrollHeight > bodyEl.clientHeight + 4
        && (bodyEl.scrollTop + bodyEl.clientHeight < bodyEl.scrollHeight - 6);
      bodyWrap.classList.toggle('has-more-below', hasMore);
    }

    function setZoom(zoomed) {
      if (!area) return;
      area.classList.toggle('is-zoomed', zoomed);
      if (stageView) stageView.classList.toggle('is-zoomed', zoomed);
      if (zoomBtn) {
        zoomBtn.classList.toggle('is-active', zoomed);
        zoomBtn.innerHTML = zoomed ? '<i class="ph ph-magnifying-glass-minus"></i>' : '<i class="ph ph-magnifying-glass-plus"></i>';
      }
      if (zoomed) {
        global.requestAnimationFrame(function () {
          area.scrollLeft = Math.max(0, (area.scrollWidth - area.clientWidth) / 2);
          area.scrollTop = Math.max(0, (area.scrollHeight - area.clientHeight) / 2);
        });
      }
    }

    function toggleZoom() {
      if (!area) return;
      setZoom(!area.classList.contains('is-zoomed'));
    }

    function renderMetaGrid(item, fallbackSize) {
      if (!exifEl) return;
      var exif = item.exif || {};
      var hasExif = !!(exif.camera || exif.lens || exif.aperture || exif.shutter || exif.iso || exif.focal);
      var cells = [];

      if (hasExif) {
        exifEl.classList.remove('is-basic');
        var dev = [exif.camera, exif.lens].filter(Boolean).join(' · ');
        var optic = [exif.focal, exif.aperture].filter(Boolean).join(' · ');
        var expo = [exif.shutter, exif.iso ? 'ISO ' + exif.iso : ''].filter(Boolean).join(' · ');
        var dateVal = item.taken || exif.taken || item.albumDate || item.created || '';
        if (dev) cells.push({ label: '设备', value: dev });
        if (optic) cells.push({ label: '焦段 / 光圈', value: optic });
        if (expo) cells.push({ label: '快门 / ISO', value: expo });
        if (dateVal) cells.push({ label: '拍摄日期', value: dateVal });
      }

      if (!cells.length) {
        exifEl.classList.add('is-basic');
        var res = item.size || fallbackSize || '';
        if (res) cells.push({ label: '分辨率', value: res });
        if (item.source) cells.push({ label: item.kind === 'post' ? '所属文章' : '所属相册', value: item.source });
        var timeVal = item.created || item.albumDate || item.postDate || '';
        if (timeVal) cells.push({ label: item.kind === 'post' ? '发布日期' : '上传时间', value: timeVal });
      }

      if (!cells.length) {
        exifEl.innerHTML = '';
        exifEl.style.display = 'none';
        return;
      }

      var isGridTwo = !exifEl.classList.contains('is-basic');
      var html = cells.map(function (c, idx) {
        var wide = isGridTwo && cells.length % 2 === 1 && idx === cells.length - 1 ? ' is-wide' : '';
        return '<div class="lightbox-exif-item' + wide + '"><span class="lightbox-exif-label">' + escHtml(c.label) + '</span><span class="lightbox-exif-value">' + escHtml(c.value) + '</span></div>';
      }).join('');
      exifEl.innerHTML = html;
      exifEl.style.display = 'grid';
    }

    function renderThumbs() {
      if (!thumbsEl) return;
      if (items.length < 2) {
        thumbsEl.innerHTML = '';
        thumbsEl.style.display = 'none';
        return;
      }
      thumbsEl.innerHTML = items.map(function (it, i) {
        return '<button type="button" class="lightbox-thumb" data-lb-idx="' + i + '" aria-label="查看第 ' + (i + 1) + ' 张"><img src="' + escHtml(it.thumb || it.src) + '" alt="" loading="lazy"></button>';
      }).join('');
      thumbsEl.style.display = 'flex';
      Array.from(thumbsEl.querySelectorAll('.lightbox-thumb')).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var idx = parseInt(btn.getAttribute('data-lb-idx') || '0', 10);
          if (!isNaN(idx) && idx !== currentIndex) {
            currentIndex = idx;
            update(true);
          }
        });
      });
    }

    function syncActiveThumb(smooth) {
      if (!thumbsEl || items.length < 2) return;
      var activeBtn = null;
      Array.from(thumbsEl.querySelectorAll('.lightbox-thumb')).forEach(function (btn, i) {
        var on = i === currentIndex;
        btn.classList.toggle('is-active', on);
        if (on) activeBtn = btn;
      });
      if (activeBtn) {
        var targetLeft = Math.max(0, activeBtn.offsetLeft - (thumbsEl.clientWidth - activeBtn.offsetWidth) / 2);
        if (smooth && thumbsEl.scrollTo) {
          thumbsEl.scrollTo({ left: targetLeft, behavior: 'smooth' });
        } else {
          thumbsEl.scrollLeft = targetLeft;
        }
      }
    }

    function setStageState(state, text) {
      if (!stageView) return;
      stageView.classList.toggle('is-loading', state === 'loading');
      stageView.classList.toggle('is-error', state === 'error');
      if (spinnerEl) {
        spinnerEl.className = state === 'error'
          ? 'ph ph-arrow-clockwise lightbox-spinner'
          : 'ph ph-spinner lightbox-spinner';
      }
      if (loadingTextEl && text !== undefined) {
        loadingTextEl.textContent = text;
      }
    }

    function preloadNeighbors(idx) {
      if (items.length <= 1) return;
      var nextIdx = (idx + 1) % items.length;
      var prevIdx = (idx - 1 + items.length) % items.length;
      var targets = nextIdx === prevIdx ? [nextIdx] : [nextIdx, prevIdx];
      targets.forEach(function (i) {
        var it = items[i];
        if (it && it.src) {
          var pre = new Image();
          pre.src = it.src;
        }
      });
    }

    function loadCurrentImage(item, idx) {
      var seq = ++loadSeq;
      var src = item && item.src ? String(item.src) : '';
      if (!lbImg || !src) {
        setStageState('idle', '');
        if (lbImg) lbImg.removeAttribute('src');
        return;
      }
      var probe = new Image();
      probe.src = src;
      if (probe.complete && probe.naturalWidth > 0) {
        setStageState('idle', '');
        lbImg.src = src;
        if (!item.size) {
          renderMetaGrid(item, probe.naturalWidth + ' × ' + probe.naturalHeight);
        }
        preloadNeighbors(idx);
        return;
      }
      setStageState('loading', '图片加载中… (' + (idx + 1) + '/' + items.length + ')');
      probe.onload = function () {
        if (seq !== loadSeq) return;
        lbImg.src = src;
        setStageState('idle', '');
        if (!item.size && probe.naturalWidth > 0) {
          renderMetaGrid(item, probe.naturalWidth + ' × ' + probe.naturalHeight);
        }
        preloadNeighbors(idx);
      };
      probe.onerror = function () {
        if (seq !== loadSeq) return;
        setStageState('error', '图片加载失败，点击重试');
      };
    }

    function update(smoothThumb) {
      var item = items[currentIndex];
      if (!item) return;

      setZoom(false);
      if (dlEl) {
        dlEl.href = item.src || '#';
        dlEl.style.display = item.src ? '' : 'none';
      }
      if (counterEl) counterEl.textContent = (currentIndex + 1) + ' / ' + items.length;
      if (sourceEl) {
        sourceEl.textContent = item.source || '';
        sourceEl.style.display = item.source ? '' : 'none';
      }
      if (titleEl) {
        titleEl.textContent = item.title || '';
        titleEl.style.display = item.title ? '' : 'none';
      }
      if (submetaEl) {
        var subParts = [];
        var dt = item.taken || (item.exif && item.exif.taken) || item.albumDate || item.postDate || '';
        if (dt) subParts.push('<span><i class="ph ph-calendar-blank"></i> ' + escHtml(dt) + '</span>');
        if (item.location) subParts.push('<span><i class="ph ph-map-pin"></i> ' + escHtml(item.location) + '</span>');
        if (subParts.length) {
          submetaEl.innerHTML = subParts.join('');
          submetaEl.style.display = 'flex';
        } else {
          submetaEl.innerHTML = '';
          submetaEl.style.display = 'none';
        }
      }
      if (descEl) {
        var desc = (item.desc || '').trim();
        descEl.textContent = desc;
        descEl.style.display = desc !== '' ? '' : 'none';
      }

      if (prevBtn) prevBtn.style.display = items.length > 1 ? '' : 'none';
      if (nextBtn) nextBtn.style.display = items.length > 1 ? '' : 'none';

      renderMetaGrid(item, '');
      syncActiveThumb(!!smoothThumb);

      if (bodyEl) bodyEl.scrollTop = 0;
      global.requestAnimationFrame(syncScrollFade);
      loadCurrentImage(item, currentIndex);
    }

    function openWithList(list, idx) {
      items = list;
      currentIndex = idx >= 0 ? idx : 0;
      renderThumbs();
      update(false);
      lightbox.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      global.requestAnimationFrame(function () {
        syncScrollFade();
        syncActiveThumb(false);
      });
    }

    if (loadingEl) {
      loadingEl.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!stageView || !stageView.classList.contains('is-error')) return;
        var item = items[currentIndex];
        if (item) loadCurrentImage(item, currentIndex);
      });
    }
    if (lbImg) {
      lbImg.addEventListener('load', function () {
        var item = items[currentIndex];
        if (item && !item.size && lbImg.naturalWidth > 0) {
          renderMetaGrid(item, lbImg.naturalWidth + ' × ' + lbImg.naturalHeight);
        }
      });
      lbImg.addEventListener('dblclick', toggleZoom);
    }
    if (bodyEl) bodyEl.addEventListener('scroll', syncScrollFade, { passive: true });
    if (typeof global.__syLbCleanup === 'function') {
      try { global.__syLbCleanup(); } catch (e) {}
      global.__syLbCleanup = null;
    }
    function onLbKeydown(e) {
      if (lightbox.classList.contains('hidden')) return;
      if (e.key === 'Escape') { global.closeLightbox(); return; }
      if (e.key === 'ArrowLeft' && items.length > 1) { e.preventDefault(); global.lightboxPrev(); }
      if (e.key === 'ArrowRight' && items.length > 1) { e.preventDefault(); global.lightboxNext(); }
    }
    global.addEventListener('resize', syncScrollFade);
    document.addEventListener('keydown', onLbKeydown);
    global.__syLbCleanup = function () {
      global.removeEventListener('resize', syncScrollFade);
      document.removeEventListener('keydown', onLbKeydown);
    };

    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) global.closeLightbox();
    });

    if (zoomBtn) zoomBtn.addEventListener('click', toggleZoom);
    if (area) {
      area.addEventListener('wheel', function (e) {
        if (lightbox.classList.contains('hidden')) return;
        if (e.deltaY < 0 && !area.classList.contains('is-zoomed')) {
          e.preventDefault();
          setZoom(true);
        } else if (e.deltaY > 0 && area.classList.contains('is-zoomed')) {
          if (e.ctrlKey || area.scrollHeight <= area.clientHeight + 2 || area.scrollTop <= 1) {
            e.preventDefault();
            setZoom(false);
          }
        }
      }, { passive: false });

      var touchStartX = 0, touchStartY = 0;
      area.addEventListener('touchstart', function (e) {
        if (!e.touches || e.touches.length !== 1) { touchStartX = 0; return; }
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });
      area.addEventListener('touchend', function (e) {
        if (!touchStartX || !e.changedTouches || !e.changedTouches.length) return;
        if (area.classList.contains('is-zoomed') || items.length <= 1) { touchStartX = 0; return; }
        var dx = e.changedTouches[0].clientX - touchStartX;
        var dy = e.changedTouches[0].clientY - touchStartY;
        touchStartX = 0;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          if (dx < 0) global.lightboxNext();
          else global.lightboxPrev();
        }
      }, { passive: true });
    }

    global.openLightbox = function (photoEl) {
      var allPhotos = Array.from(document.querySelectorAll('.single-photo'));
      var list = allPhotos.map(function (el) {
        var im = el.querySelector('img');
        var thumbSrc = im ? (im.getAttribute('src') || im.src) : '';
        return {
          kind: 'album',
          src: el.getAttribute('data-full') || thumbSrc,
          thumb: thumbSrc,
          source: el.getAttribute('data-album') || '',
          title: el.getAttribute('data-title') || '',
          desc: el.getAttribute('data-desc') || '',
          location: el.getAttribute('data-location') || '',
          albumDate: el.getAttribute('data-album-date') || '',
          taken: el.getAttribute('data-taken') || '',
          created: el.getAttribute('data-created') || '',
          size: el.getAttribute('data-size') || '',
          exif: {
            camera: el.getAttribute('data-camera') || '',
            lens: el.getAttribute('data-lens') || '',
            aperture: el.getAttribute('data-aperture') || '',
            shutter: el.getAttribute('data-shutter') || '',
            iso: el.getAttribute('data-iso') || '',
            focal: el.getAttribute('data-focal') || ''
          }
        };
      });
      openWithList(list, allPhotos.indexOf(photoEl));
    };

    global.closeLightbox = function () {
      loadSeq++;
      setStageState('idle', '');
      lightbox.classList.add('hidden');
      document.body.style.overflow = '';
    };

    global.lightboxPrev = function () {
      if (items.length <= 1) return;
      currentIndex = (currentIndex - 1 + items.length) % items.length;
      update(true);
    };

    global.lightboxNext = function () {
      if (items.length <= 1) return;
      currentIndex = (currentIndex + 1) % items.length;
      update(true);
    };
  }

  /* -------------------------------------------------------------------
     11a. 图片加载宣纸占位 & 日志正文插图纯图灯箱
     ------------------------------------------------------------------- */
  function bindImageStage(stage, img, instant) {
    if (!stage || !img || img.dataset.syStageBound === '1') return;
    img.dataset.syStageBound = '1';
    var markLoaded = function (isInstant) {
      stage.classList.remove('is-loading', 'is-error');
      if (isInstant) stage.classList.add('is-instant');
      stage.classList.add('is-loaded');
    };
    var markError = function () {
      stage.classList.remove('is-loading', 'is-loaded', 'is-instant');
      stage.classList.add('is-error');
    };
    if (img.complete) {
      if (img.naturalWidth > 0) {
        markLoaded(!!instant);
      } else {
        markError();
      }
      return;
    }
    stage.classList.add('sy-img-stage', 'is-loading');
    img.addEventListener('load', function () { markLoaded(false); }, { once: true });
    img.addEventListener('error', markError, { once: true });
  }

  function initImagePlaceholders() {
    document.querySelectorAll('.sy-img-stage img').forEach(function (img) {
      bindImageStage(img.closest('.sy-img-stage'), img, true);
    });
    document.querySelectorAll('main .article-body:not(#editor-preview) img').forEach(function (img) {
      if (img.closest('.sy-img-stage') || !img.parentNode) return;
      var wrap = document.createElement('span');
      wrap.className = 'sy-img-stage sy-article-img-wrap';
      img.parentNode.insertBefore(wrap, img);
      wrap.appendChild(img);
      bindImageStage(wrap, img, true);
    });
  }

  function initPostLightbox() {
    if (typeof global.__syPostLbCleanup === 'function') {
      try { global.__syPostLbCleanup(); } catch (e) {}
      global.__syPostLbCleanup = null;
    }
    var articleImgs = Array.from(document.querySelectorAll('main .article-body:not(#editor-preview) img')).filter(function (im) {
      return !im.closest('a');
    });
    if (!articleImgs.length) return;

    var oldPlb = document.getElementById('post-lightbox');
    if (oldPlb && oldPlb.parentNode) oldPlb.parentNode.removeChild(oldPlb);
    var plb = null;
    if (!plb) {
      plb = document.createElement('div');
      plb.id = 'post-lightbox';
      plb.className = 'post-lightbox hidden';
      plb.setAttribute('role', 'dialog');
      plb.setAttribute('aria-modal', 'true');
      plb.setAttribute('aria-hidden', 'true');
      plb.setAttribute('aria-label', '插图预览');
      plb.innerHTML =
        '<button type="button" class="post-lightbox-close" data-action="post-lightbox-close" aria-label="关闭大图"><i class="ph ph-x"></i></button>' +
        '<button type="button" class="post-lightbox-nav post-lightbox-prev" data-action="post-lightbox-prev" aria-label="上一张"><i class="ph ph-caret-left"></i></button>' +
        '<div class="post-lightbox-frame"><img src="" alt="" class="post-lightbox-img"><div class="lightbox-loading" role="status" aria-live="polite"><i class="ph ph-spinner lightbox-spinner" aria-hidden="true"></i><span class="lightbox-loading-text">图片加载中…</span></div></div>' +
        '<button type="button" class="post-lightbox-nav post-lightbox-next" data-action="post-lightbox-next" aria-label="下一张"><i class="ph ph-caret-right"></i></button>';
      document.body.appendChild(plb);
    }

    var imgEl = plb.querySelector('.post-lightbox-img');
    var frameEl = plb.querySelector('.post-lightbox-frame');
    var loadingEl = frameEl ? frameEl.querySelector('.lightbox-loading') : null;
    var loadingTextEl = loadingEl ? loadingEl.querySelector('.lightbox-loading-text') : null;
    var spinnerEl = loadingEl ? loadingEl.querySelector('.lightbox-spinner') : null;
    var items = [];
    var currentIndex = 0;
    var loadSeq = 0;

    function setFrameState(state, text) {
      if (!frameEl) return;
      frameEl.classList.toggle('is-loading', state === 'loading');
      frameEl.classList.toggle('is-error', state === 'error');
      if (spinnerEl) {
        spinnerEl.className = state === 'error'
          ? 'ph ph-arrow-clockwise lightbox-spinner'
          : 'ph ph-spinner lightbox-spinner';
      }
      if (loadingTextEl && text !== undefined) {
        loadingTextEl.textContent = text;
      }
    }

    function syncPostImg() {
      var item = items[currentIndex];
      if (!item || !imgEl) return;
      plb.classList.toggle('is-single', items.length <= 1);
      var seq = ++loadSeq;
      var src = item.src ? String(item.src) : '';
      imgEl.alt = item.alt || '';
      if (!src) {
        setFrameState('idle', '');
        imgEl.removeAttribute('src');
        return;
      }
      var probe = new Image();
      probe.src = src;
      if (probe.complete && probe.naturalWidth > 0) {
        setFrameState('idle', '');
        imgEl.src = src;
        return;
      }
      var suffix = items.length > 1 ? ' (' + (currentIndex + 1) + '/' + items.length + ')' : '';
      setFrameState('loading', '图片加载中…' + suffix);
      probe.onload = function () {
        if (seq !== loadSeq) return;
        imgEl.src = src;
        setFrameState('idle', '');
      };
      probe.onerror = function () {
        if (seq !== loadSeq) return;
        setFrameState('error', '图片加载失败，点击重试');
      };
    }

    function openPostLightbox(idx) {
      items = articleImgs.map(function (el) {
        return {
          src: el.getAttribute('data-full') || el.currentSrc || el.src,
          alt: (el.getAttribute('alt') || '').trim()
        };
      });
      currentIndex = idx >= 0 ? idx : 0;
      syncPostImg();
      plb.classList.remove('hidden');
      plb.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }

    global.closePostLightbox = function () {
      if (plb.classList.contains('hidden')) return;
      loadSeq++;
      setFrameState('idle', '');
      plb.classList.add('hidden');
      plb.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    };

    global.postLightboxPrev = function (e) {
      if (e) e.stopPropagation();
      if (items.length <= 1) return;
      currentIndex = (currentIndex - 1 + items.length) % items.length;
      syncPostImg();
    };

    global.postLightboxNext = function (e) {
      if (e) e.stopPropagation();
      if (items.length <= 1) return;
      currentIndex = (currentIndex + 1) % items.length;
      syncPostImg();
    };

    articleImgs.forEach(function (im, idx) {
      im.addEventListener('click', function () {
        openPostLightbox(idx);
      });
    });

    if (loadingEl) {
      loadingEl.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!frameEl || !frameEl.classList.contains('is-error')) return;
        syncPostImg();
      });
    }

    plb.addEventListener('click', function (e) {
      if (e.target === plb || e.target === frameEl || e.target === imgEl) {
        global.closePostLightbox();
      }
    });

    function onPostLbKey(e) {
      if (plb.classList.contains('hidden')) return;
      if (e.key === 'Escape') { global.closePostLightbox(); return; }
      if (e.key === 'ArrowLeft' && items.length > 1) { e.preventDefault(); global.postLightboxPrev(); }
      if (e.key === 'ArrowRight' && items.length > 1) { e.preventDefault(); global.postLightboxNext(); }
    }
    document.addEventListener('keydown', onPostLbKey);
    global.__syPostLbCleanup = function () {
      document.removeEventListener('keydown', onPostLbKey);
    };

    var touchStartX = 0, touchStartY = 0;
    plb.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) { touchStartX = 0; return; }
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    plb.addEventListener('touchend', function (e) {
      if (!touchStartX || !e.changedTouches || !e.changedTouches.length || items.length <= 1) return;
      var dx = e.changedTouches[0].clientX - touchStartX;
      var dy = e.changedTouches[0].clientY - touchStartY;
      touchStartX = 0;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        if (dx < 0) global.postLightboxNext();
        else global.postLightboxPrev();
      }
    }, { passive: true });
  }

  /* -------------------------------------------------------------------
     11b. 文章详情工具：代码块一键复制 & 长文目录滚动高亮
     ------------------------------------------------------------------- */
  function copyPlainText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
      return;
    }
    fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); if (done) done(); } catch (e) {}
    document.body.removeChild(ta);
  }

  function initArticleTools() {
    var article = document.querySelector('main .article-body:not(#editor-preview)');
    if (article) {
      article.querySelectorAll('pre').forEach(function (pre) {
        if (pre.parentElement && pre.parentElement.classList.contains('code-block-wrap')) return;
        var wrap = document.createElement('div');
        wrap.className = 'code-block-wrap';
        pre.parentNode.insertBefore(wrap, pre);
        wrap.appendChild(pre);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'code-copy-btn';
        btn.innerHTML = '<i class="ph ph-copy"></i> 复制';
        btn.addEventListener('click', function () {
          var codeEl = pre.querySelector('code');
          var text = (codeEl ? codeEl.textContent : pre.textContent) || '';
          copyPlainText(text, function () {
            btn.innerHTML = '<i class="ph ph-check"></i> 已复制';
            btn.classList.add('copied');
            showToast('代码已复制');
            setTimeout(function () {
              btn.innerHTML = '<i class="ph ph-copy"></i> 复制';
              btn.classList.remove('copied');
            }, 1800);
          });
        });
        wrap.appendChild(btn);
      });

      article.querySelectorAll('table').forEach(function (table) {
        if (table.parentElement && table.parentElement.classList.contains('table-scroll-wrap')) return;
        var wrap = document.createElement('div');
        wrap.className = 'table-scroll-wrap';
        table.parentNode.insertBefore(wrap, table);
        wrap.appendChild(table);
      });
    }

    var toc = document.getElementById('article-toc');
    if (toc) {
      var toggle = document.getElementById('article-toc-toggle');
      var syncTocAria = function () {
        if (!toggle) return;
        var expanded = global.innerWidth < 1080
          ? toc.classList.contains('is-expanded')
          : !toc.classList.contains('is-collapsed');
        toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      };
      syncTocAria();
      if (toggle) {
        toggle.addEventListener('click', function () {
          if (global.innerWidth < 1080) {
            toc.classList.toggle('is-expanded');
          } else {
            toc.classList.toggle('is-collapsed');
          }
          syncTocAria();
        });
      }
      global.addEventListener('resize', syncTocAria);
      var links = Array.from(toc.querySelectorAll('a[data-toc-id]'));
      var targets = links.map(function (a) { return document.getElementById(a.getAttribute('data-toc-id')); }).filter(Boolean);
      links.forEach(function (a) {
        a.addEventListener('click', function (e) {
          var id = a.getAttribute('data-toc-id');
          var el = id ? document.getElementById(id) : null;
          if (!el) return;
          e.preventDefault();
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (global.innerWidth < 1080) {
            toc.classList.remove('is-expanded');
            syncTocAria();
          }
        });
      });
      if (typeof global.__syTocCleanup === 'function') {
        try { global.__syTocCleanup(); } catch (e) {}
        global.__syTocCleanup = null;
      }
      var tocTicking = false;
      function updateActiveToc() {
        tocTicking = false;
        var activeId = targets[0] ? targets[0].id : '';
        for (var i = 0; i < targets.length; i++) {
          if (targets[i].getBoundingClientRect().top <= 140) activeId = targets[i].id;
        }
        links.forEach(function (a) {
          a.classList.toggle('active', a.getAttribute('data-toc-id') === activeId);
        });
      }
      function syncActiveToc() {
        if (!tocTicking) {
          tocTicking = true;
          requestAnimationFrame(updateActiveToc);
        }
      }
      if (targets.length) {
        var scList = findScrollContainers();
        global.addEventListener('scroll', syncActiveToc, { passive: true });
        scList.forEach(function (el) { el.addEventListener('scroll', syncActiveToc, { passive: true }); });
        global.__syTocCleanup = function () {
          global.removeEventListener('scroll', syncActiveToc);
          scList.forEach(function (el) { el.removeEventListener('scroll', syncActiveToc); });
        };
        updateActiveToc();
      }
    }
  }

  /* 12. 番茄钟：已迁至 pages/todo.js */

  /* 13. 文件预览：已移到网盘详情页自己的「阅览室」脚本中 */

  /* -------------------------------------------------------------------
     14. 四象限待办
     ------------------------------------------------------------------- */
  global.switchMobileQuadrant = function(q, el) {
    document.querySelectorAll('.mq-tab').forEach(function(t) { t.classList.remove('active'); });
    el.classList.add('active');
    document.querySelectorAll('.quadrant-cell').forEach(function(c) {
      c.classList.toggle('active-mobile', c.classList.contains('q' + q));
    });
  };

  global.updateQuadrantCounts = function() {
    document.querySelectorAll('.quadrant-cell').forEach(function(cell) {
      var total = cell.querySelectorAll('.todo-item').length;
      var done = cell.querySelectorAll('.todo-item.done').length;
      var countEl = cell.querySelector('.q-count');
      var barEl = cell.querySelector('.q-bar-fill');
      if (countEl) countEl.textContent = done + '/' + total;
      if (barEl) barEl.style.width = total > 0 ? (done / total * 100) + '%' : '0%';
    });
  };

  /* 15 & 16. 农历日期已由服务器直接输出（core/Lunar.php） */

  /* -------------------------------------------------------------------
     16a. 统一宣纸确认框 syConfirm & 输入框 syPrompt + ESC / 空白关闭
     ------------------------------------------------------------------- */
  var dlgOverlay = null, dlgResolve = null;
  function ensureDialog() {
    if (dlgOverlay) return dlgOverlay;
    dlgOverlay = document.createElement('div');
    dlgOverlay.id = 'sy-dialog-overlay';
    dlgOverlay.className = 'sy-dialog-overlay';
    dlgOverlay.innerHTML = ''
      + '<div class="sy-dialog-box modal-paper-bg" role="dialog" aria-modal="true">'
      + '  <div class="sy-dialog-head"><h3 class="sy-dialog-title"></h3><button type="button" class="sy-dialog-close" aria-label="关闭"><i class="ph ph-x"></i></button></div>'
      + '  <p class="sy-dialog-msg"></p>'
      + '  <input type="text" class="form-input sy-dialog-input hidden">'
      + '  <label class="sy-dialog-check hidden"><input type="checkbox" class="sy-dialog-checkbox"><span></span></label>'
      + '  <div class="sy-dialog-actions">'
      + '    <button type="button" class="btn btn-outline sy-dialog-cancel">取消</button>'
      + '    <button type="button" class="btn btn-primary sy-dialog-ok">确定</button>'
      + '  </div>'
      + '</div>';
    document.body.appendChild(dlgOverlay);
    var cancelFn = function () { finishDialog(null, true); };
    dlgOverlay.querySelector('.sy-dialog-close').addEventListener('click', cancelFn);
    dlgOverlay.querySelector('.sy-dialog-cancel').addEventListener('click', cancelFn);
    dlgOverlay.addEventListener('click', function (e) { if (e.target === dlgOverlay) cancelFn(); });
    return dlgOverlay;
  }
  function finishDialog(val, cancelled) {
    if (!dlgOverlay) return;
    dlgOverlay.classList.remove('is-open');
    if (dlgResolve) {
      var r = dlgResolve;
      dlgResolve = null;
      r(cancelled ? null : val);
    }
  }
  function syConfirm(opts) {
    var o = typeof opts === 'string' ? { msg: opts } : (opts || {});
    var el = ensureDialog();
    el.querySelector('.sy-dialog-title').textContent = o.title || '请确认';
    el.querySelector('.sy-dialog-msg').textContent = o.msg || '';
    var input = el.querySelector('.sy-dialog-input');
    input.classList.add('hidden');
    var checkWrap = el.querySelector('.sy-dialog-check');
    var checkBox = el.querySelector('.sy-dialog-checkbox');
    if (checkWrap && checkBox) {
      checkBox.checked = false;
      if (o.checkboxLabel) {
        checkWrap.querySelector('span').textContent = o.checkboxLabel;
        checkWrap.classList.remove('hidden');
      } else {
        checkWrap.classList.add('hidden');
      }
    }
    var cancelBtn = el.querySelector('.sy-dialog-cancel');
    cancelBtn.textContent = o.cancelText || '取消';
    var okBtn = el.querySelector('.sy-dialog-ok');
    okBtn.textContent = o.okText || '确定';
    okBtn.className = 'btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + ' sy-dialog-ok';
    okBtn.onclick = function () {
      finishDialog(o.checkboxLabel ? { confirmed: true, checked: !!(checkBox && checkBox.checked) } : true, false);
    };
    cancelBtn.onclick = function () { finishDialog(o.checkboxLabel ? { confirmed: false, checked: false } : false, false); };
    el.querySelector('.sy-dialog-close').onclick = function () { finishDialog(o.checkboxLabel ? { confirmed: false, checked: false } : false, false); };
    el.onclick = function (e) { if (e.target === el) finishDialog(o.checkboxLabel ? { confirmed: false, checked: false } : false, false); };
    el.classList.add('is-open');
    setTimeout(function () { (o.danger ? cancelBtn : okBtn).focus(); }, 20);
    return new Promise(function (resolve) { dlgResolve = resolve; });
  }
  function syPrompt(opts) {
    var o = typeof opts === 'string' ? { msg: opts } : (opts || {});
    var el = ensureDialog();
    el.querySelector('.sy-dialog-title').textContent = o.title || '请输入';
    el.querySelector('.sy-dialog-msg').textContent = o.msg || '';
    var input = el.querySelector('.sy-dialog-input');
    input.classList.remove('hidden');
    var checkWrap = el.querySelector('.sy-dialog-check');
    if (checkWrap) checkWrap.classList.add('hidden');
    input.value = o.value || '';
    input.placeholder = o.placeholder || '';
    var cancelBtn = el.querySelector('.sy-dialog-cancel');
    cancelBtn.textContent = o.cancelText || '取消';
    var okBtn = el.querySelector('.sy-dialog-ok');
    okBtn.textContent = o.okText || '确定';
    okBtn.className = 'btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + ' sy-dialog-ok';
    var trySubmit = function () {
      var val = input.value.trim();
      if (o.matchExact && val !== o.matchExact) {
        showToast('请输入「' + o.matchExact + '」后再确认');
        input.focus();
        return;
      }
      finishDialog(val, false);
    };
    okBtn.onclick = trySubmit;
    cancelBtn.onclick = function () { finishDialog(null, true); };
    el.querySelector('.sy-dialog-close').onclick = function () { finishDialog(null, true); };
    el.onclick = function (e) { if (e.target === el) finishDialog(null, true); };
    input.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); trySubmit(); } };
    el.classList.add('is-open');
    setTimeout(function () { input.focus(); input.select(); }, 30);
    return new Promise(function (resolve) { dlgResolve = resolve; });
  }

  function initModalInteractions() {
    var protectedIds = ['album-modal', 'instance-modal', 'site-modal'];
    protectedIds.forEach(function (id) {
      var m = document.getElementById(id);
      if (!m) return;
      ['input', 'change'].forEach(function (ev) {
        m.addEventListener(ev, function () { m.dataset.dirty = '1'; });
      });
      var obs = new MutationObserver(function () {
        if (!m.classList.contains('active')) delete m.dataset.dirty;
      });
      obs.observe(m, { attributes: true, attributeFilter: ['class'] });
    });

    document.addEventListener('click', function (e) {
      var ov = e.target;
      if (!ov || !ov.classList || !ov.classList.contains('modal-overlay')) return;
      if (ov.id === 'password-modal' || ov.id === 'encrypt-password-modal') {
        ov.classList.add('hidden');
        return;
      }
      if (!ov.classList.contains('active')) return;
      if (ov.id === 'insert-image-modal' || ov.id === 'insert-link-modal') return;
      if (ov.querySelector('.upload-uploading, .upload-processing')) { showToast('上传正在进行，若需关闭请点取消/关闭按钮'); return; }
      if (protectedIds.indexOf(ov.id) > -1 && ov.dataset.dirty === '1') {
        showToast('表单已编辑过内容，请点击右上角 × 或「取消」关闭');
        return;
      }
      if (ov.id === 'upload-modal' && global.closeUploadModal) { global.closeUploadModal(); return; }
      ov.classList.remove('active');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var openSel = document.querySelector('.sy-select.is-open');
      if (openSel) {
        if (global.syCloseAllSelects) global.syCloseAllSelects();
        var trig = openSel.querySelector('.sy-select-trigger');
        if (trig) trig.focus();
        return;
      }
      if (dlgOverlay && dlgOverlay.classList.contains('is-open')) {
        dlgOverlay.querySelector('.sy-dialog-cancel').click();
        return;
      }
      if (hostMenuEl && !hostMenuEl.classList.contains('hidden')) {
        closeHostMenu();
        return;
      }
      var previewModal = document.getElementById('preview-modal');
      if (previewModal && !previewModal.classList.contains('hidden') && global.closePreview) {
        global.closePreview();
        return;
      }
      var pwdModal = document.getElementById('password-modal');
      if (pwdModal && !pwdModal.classList.contains('hidden')) { pwdModal.classList.add('hidden'); return; }
      var encModal = document.getElementById('encrypt-password-modal');
      if (encModal && !encModal.classList.contains('hidden')) { encModal.classList.add('hidden'); return; }

      var actives = Array.from(document.querySelectorAll('.modal-overlay.active')).filter(function (m) {
        return m.id !== 'insert-image-modal' && m.id !== 'insert-link-modal';
      });
      if (!actives.length) return;
      var top = actives[actives.length - 1];
      if (top.id === 'upload-modal' && global.closeUploadModal) { global.closeUploadModal(); return; }
      top.classList.remove('active');
    });
  }

  function initFocusTrap() {
    var SELECTOR = '.modal-overlay, .lightbox, .post-lightbox, .sy-dialog-overlay';
    var FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    var stack = [];
    var knownOpen = new WeakSet();
    var lastOutsideFocus = null;

    function isOpen(el) {
      if (!el || !el.classList) return false;
      if (el.classList.contains('sy-dialog-overlay')) return el.classList.contains('is-open');
      if (el.id === 'password-modal' || el.id === 'encrypt-password-modal' || el.id === 'lightbox' || el.id === 'post-lightbox' || el.id === 'preview-modal' || el.classList.contains('lightbox') || el.classList.contains('post-lightbox')) {
        return !el.classList.contains('hidden');
      }
      return el.classList.contains('active');
    }

    function getFocusable(container) {
      return Array.from(container.querySelectorAll(FOCUSABLE)).filter(function (n) {
        return n.offsetParent !== null || n.getClientRects().length > 0;
      });
    }

    function syncOverlay(el) {
      var nowOpen = isOpen(el);
      var wasOpen = knownOpen.has(el);
      if (nowOpen && !wasOpen) {
        knownOpen.add(el);
        var opener = (document.activeElement && document.activeElement !== document.body && !el.contains(document.activeElement))
          ? document.activeElement
          : lastOutsideFocus;
        stack.push({ el: el, prev: opener });
        setTimeout(function () {
          if (!isOpen(el)) return;
          if (!el.contains(document.activeElement)) {
            var list = getFocusable(el);
            if (list.length) {
              try { list[0].focus({ preventScroll: true }); } catch (_) { list[0].focus(); }
            }
          }
        }, 0);
      } else if (!nowOpen && wasOpen) {
        knownOpen.delete(el);
        var idx = -1;
        for (var i = stack.length - 1; i >= 0; i--) {
          if (stack[i].el === el) { idx = i; break; }
        }
        if (idx >= 0) {
          var entry = stack.splice(idx, 1)[0];
          if (idx === stack.length && entry && entry.prev && entry.prev.isConnected && typeof entry.prev.focus === 'function') {
            var prev = entry.prev;
            setTimeout(function () {
              if (!prev.isConnected) return;
              if (!stack.length || stack[stack.length - 1].el.contains(prev)) {
                try { prev.focus({ preventScroll: true }); } catch (_) { prev.focus(); }
              }
            }, 0);
          }
        }
      }
    }

    document.addEventListener('focusin', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var insideTop = stack.length && stack[stack.length - 1].el.contains(t);
      if (!insideTop) lastOutsideFocus = t;
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !stack.length) return;
      var top = stack[stack.length - 1].el;
      if (!top || !isOpen(top)) return;
      var list = getFocusable(top);
      if (!list.length) { e.preventDefault(); return; }
      var first = list[0];
      var last = list[list.length - 1];
      var active = document.activeElement;
      if (e.shiftKey) {
        if (!top.contains(active) || active === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (!top.contains(active) || active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    var watched = new WeakSet();
    var attrObs = new MutationObserver(function (mutations) {
      var seen = new Set();
      mutations.forEach(function (m) {
        if (m.target && !seen.has(m.target)) { seen.add(m.target); syncOverlay(m.target); }
      });
    });
    function watchOverlay(el) {
      if (!el || watched.has(el) || !el.matches || !el.matches(SELECTOR)) return;
      watched.add(el);
      attrObs.observe(el, { attributes: true, attributeFilter: ['class'] });
      syncOverlay(el);
    }
    var bodyObs = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes.forEach(function (node) {
          if (node.nodeType !== 1) return;
          watchOverlay(node);
          if (node.querySelectorAll) node.querySelectorAll(SELECTOR).forEach(watchOverlay);
        });
      });
    });
    bodyObs.observe(document.body, { childList: true });
    document.querySelectorAll(SELECTOR).forEach(watchOverlay);
  }

  /* -------------------------------------------------------------------
     17. 初始化
     ------------------------------------------------------------------- */
  function init() {
    restoreAdmin();
    initScrollChrome();
    initLightbox();
    initImagePlaceholders();
    initPostLightbox();
    initArticleTools();
    initPasswordModal();
    initEncryptModal();
    initAlbumUnlockModal();
    initModalInteractions();
    initFocusTrap();
    initWhisperEmailSync();
    document.addEventListener('focusin', function (e) {
      if (e.target && e.target.closest && e.target.closest('.cmt-form')) {
        ensureCsrf();
      }
    });

    global.logoutAdmin = function () {
      syConfirm({ title: '收起私印', msg: '确定要退出管理员登录吗？', okText: '确定退出', danger: true }).then(function (yes) {
        if (!yes) return;
        apiPost(SY.urls.logout, {}).then(function (res) {
          showToast(res.msg || '已退出');
          if (res.ok) {
            try {
              var draftKeys = [];
              for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && k.indexOf('sy_post_draft_') === 0) draftKeys.push(k);
              }
              draftKeys.forEach(function (k) { localStorage.removeItem(k); });
            } catch (e) {}
            setTimeout(function () { global.location.href = SY.urls.home; }, 400);
          }
        });
      });
    };

    initCoreDelegation();
    initArticleFontSize();
    initGroupFilters();
    initPjaxNav();
  }

  /* -------------------------------------------------------------------
     网盘 / 导航页分组索引与实时检索（取代原内联 <script>，兼容无 nonce CSP 与 PJAX）
     ------------------------------------------------------------------- */
  function initGroupFilters() {
    var main = document.querySelector('main[data-group-filter]');
    if (!main) return;
    var mode = main.getAttribute('data-group-filter');
    if (mode === 'drive') {
      var dLinks = main.querySelectorAll('.index-link[data-drive-index]');
      var dGroups = main.querySelectorAll('details.drive-group[data-cat]');
      if (!dLinks.length || !dGroups.length) return;
      var canSwitch = main.getAttribute('data-client-switch') === '1';
      var baseUrl = main.getAttribute('data-base-url') || '';
      var initCat = main.getAttribute('data-init-cat');
      var setDriveActive = function (key) {
        dLinks.forEach(function (l) {
          l.classList.toggle('active', l.getAttribute('data-drive-index') === String(key));
        });
      };
      var focusDriveGroup = function (key, doScroll) {
        if (key === 'all') {
          setDriveActive('all');
          dGroups.forEach(function (d) { d.open = true; });
          return true;
        }
        var target = document.getElementById('drive-group-' + key);
        if (!target) return false;
        setDriveActive(key);
        dGroups.forEach(function (d) { d.open = (d === target); });
        if (doScroll) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return true;
      };
      dLinks.forEach(function (link) {
        link.addEventListener('click', function (e) {
          if (!canSwitch) return;
          var key = this.getAttribute('data-drive-index') || 'all';
          if (key === 'all') {
            e.preventDefault();
            focusDriveGroup('all', false);
            if (global.history && history.replaceState && baseUrl) {
              history.replaceState(null, '', baseUrl);
            }
            return;
          }
          if (focusDriveGroup(key, true)) {
            e.preventDefault();
            if (global.history && history.replaceState) {
              history.replaceState(null, '', '#drive-group-' + key);
            }
          }
        });
      });
      var dHash = (location.hash || '').match(/^#drive-group-(\d+)$/);
      if (dHash) focusDriveGroup(dHash[1], true);
      else if (initCat !== null && initCat !== '') focusDriveGroup(initCat, true);
      return;
    }

    if (mode === 'nav') {
      var box = document.getElementById('nav-search');
      var nLinks = main.querySelectorAll('.index-link[data-nav-index]');
      var emptyEl = document.getElementById('nav-filter-empty');
      var cards = main.querySelectorAll('.site-card[data-search]');
      var nGroups = main.querySelectorAll('details.nav-group[data-cat]');
      var setNavActive = function (key) {
        nLinks.forEach(function (l) {
          l.classList.toggle('active', l.getAttribute('data-nav-index') === String(key));
        });
      };
      var applyNavSearch = function () {
        var q = box ? box.value.trim().toLowerCase() : '';
        if (!q) {
          cards.forEach(function (c) { c.style.display = ''; });
          nGroups.forEach(function (d) { d.style.display = ''; });
          if (emptyEl) emptyEl.classList.add('hidden');
          return;
        }
        var visibleCount = 0;
        cards.forEach(function (c) {
          var show = (c.getAttribute('data-search') || '').indexOf(q) > -1;
          c.style.display = show ? '' : 'none';
          if (show) visibleCount++;
        });
        nGroups.forEach(function (d) {
          var any = Array.prototype.some.call(d.querySelectorAll('.site-card'), function (c) { return c.style.display !== 'none'; });
          d.style.display = any ? '' : 'none';
          if (any) d.open = true;
        });
        if (emptyEl) emptyEl.classList.toggle('hidden', cards.length === 0 || visibleCount > 0);
      };
      var focusNavGroup = function (key, doScroll) {
        if (box && box.value.trim() !== '') {
          box.value = '';
          applyNavSearch();
        }
        if (key === 'all') {
          setNavActive('all');
          nGroups.forEach(function (d) { d.open = true; });
          return;
        }
        var target = document.getElementById('nav-group-' + key);
        if (!target) return;
        setNavActive(key);
        nGroups.forEach(function (d) { d.open = (d === target); });
        if (doScroll) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      global.resetNavFilter = function () {
        if (box) box.value = '';
        applyNavSearch();
        focusNavGroup('all', false);
      };
      nLinks.forEach(function (link) {
        link.addEventListener('click', function (e) {
          e.preventDefault();
          var key = this.getAttribute('data-nav-index') || 'all';
          focusNavGroup(key, key !== 'all');
          if (global.history && history.replaceState) {
            history.replaceState(null, '', key === 'all' ? location.pathname + location.search : '#nav-group-' + key);
          }
        });
      });
      if (box) {
        box.addEventListener('input', applyNavSearch);
        box.addEventListener('search', applyNavSearch);
      }
      var nHash = (location.hash || '').match(/^#nav-group-(\d+)$/);
      if (nHash) focusNavGroup(nHash[1], true);
    }
  }

  /* -------------------------------------------------------------------
     轻量局部无刷新导航（PJAX）+ 悬停预加载 + 60s 内存缓存
     只替换右侧 <main> 与 #sy-page-after，保持左侧书脊/导航栏与字体上下文不变
     ------------------------------------------------------------------- */
  var pjaxCache = new Map();
  var pjaxInflight = new Map();
  var PJAX_TTL = 60000;
  var PJAX_MAX = 20;

  global.syClearPjaxCache = function () {
    pjaxCache.clear();
  };

  function initPjaxNav() {
    if (!document.getElementById('sidebar') || !document.querySelector('main')) return;
    if (/admin\.php|\/admin(\/|$)/.test(global.location.pathname)) return;
    if (!global.history || !global.history.pushState || !global.fetch || !global.DOMParser) return;

    var navSeq = 0;

    function isEligibleLink(a) {
      if (!a || !a.getAttribute) return false;
      var raw = a.getAttribute('href');
      if (!raw || raw.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(raw)) return false;
      if (a.target && a.target !== '_self') return false;
      if (a.hasAttribute('download') || a.hasAttribute('data-no-pjax')) return false;
      if (a.classList.contains('entry-encrypted') && !a.classList.contains('encrypted-unlocked')) return false;
      var u;
      try { u = new URL(a.href, global.location.href); } catch (e) { return false; }
      if (u.origin !== global.location.origin) return false;
      var p = u.pathname + u.search;
      if (/admin\.php|\/admin(\/|$)|\/todo(\/|$)|\/media\/|\/drive\/\d+|\/feed\.xml|\/sitemap\.xml|\/robots\.txt|[?&](login|s=todo|s=admin)/i.test(p)) {
        return false;
      }
      return true;
    }

    function normalizeUrl(href) {
      var u = new URL(href, global.location.href);
      u.hash = '';
      return u.href;
    }

    function fetchHtml(href) {
      var key = normalizeUrl(href);
      var hit = pjaxCache.get(key);
      if (hit && (Date.now() - hit.ts) < PJAX_TTL) {
        return Promise.resolve(hit.html);
      }
      if (pjaxInflight.has(key)) return pjaxInflight.get(key);
      var req = fetch(key, {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'SY-PJAX', 'Accept': 'text/html' }
      }).then(function (resp) {
        pjaxInflight.delete(key);
        var ct = resp.headers.get('content-type') || '';
        if (!resp.ok || ct.indexOf('text/html') === -1) {
          throw new Error('non-html');
        }
        return resp.text().then(function (html) {
          if (pjaxCache.size >= PJAX_MAX) {
            var firstKey = pjaxCache.keys().next().value;
            if (firstKey) pjaxCache.delete(firstKey);
          }
          pjaxCache.set(key, { html: html, ts: Date.now() });
          return html;
        });
      }, function (err) {
        pjaxInflight.delete(key);
        throw err;
      });
      pjaxInflight.set(key, req);
      return req;
    }

    function hasExtraAssets(doc) {
      var curCss = new Set();
      document.querySelectorAll('link[rel="stylesheet"][href]').forEach(function (el) {
        curCss.add(el.getAttribute('href').split('?')[0]);
      });
      var newCss = doc.querySelectorAll('link[rel="stylesheet"][href]');
      for (var i = 0; i < newCss.length; i++) {
        var h = newCss[i].getAttribute('href').split('?')[0];
        if (!curCss.has(h)) return true;
      }
      var curJs = new Set();
      document.querySelectorAll('script[src]').forEach(function (el) {
        curJs.add(el.getAttribute('src').split('?')[0]);
      });
      var newJs = doc.querySelectorAll('script[src]');
      for (var j = 0; j < newJs.length; j++) {
        var s = newJs[j].getAttribute('src').split('?')[0];
        if (!curJs.has(s) && !/\/js\/pages\/archive\.js$/.test(s)) return true;
      }
      return false;
    }

    function ensureArchiveScript(doc, done) {
      if (!doc.getElementById('archive-timeline')) { done(); return; }
      if (typeof global.syInitArchive === 'function') {
        global.syInitArchive();
        done();
        return;
      }
      var sc = doc.querySelector('script[src*="js/pages/archive.js"]');
      if (!sc) { done(); return; }
      var el = document.createElement('script');
      el.src = sc.getAttribute('src');
      el.onload = done;
      el.onerror = done;
      document.body.appendChild(el);
    }

    function syncSidebarActive(doc) {
      var curLinks = document.querySelectorAll('#sidebar .nav-link');
      var newLinks = doc.querySelectorAll('#sidebar .nav-link');
      var activeHrefs = new Set();
      newLinks.forEach(function (nl) {
        if (nl.classList.contains('active')) activeHrefs.add(nl.getAttribute('href'));
      });
      curLinks.forEach(function (cl) {
        cl.classList.toggle('active', activeHrefs.has(cl.getAttribute('href')));
      });
    }

    function syncReadingProgress(doc) {
      var needBar = !!doc.querySelector('.reading-progress');
      var curBar = document.querySelector('.reading-progress');
      if (needBar && !curBar) {
        curBar = document.createElement('div');
        curBar.className = 'reading-progress';
        var skip = document.querySelector('.skip-link');
        if (skip && skip.parentNode) skip.parentNode.insertBefore(curBar, skip.nextSibling);
        else document.body.insertBefore(curBar, document.body.firstChild);
      } else if (!needBar && curBar && curBar.parentNode) {
        curBar.parentNode.removeChild(curBar);
      } else if (curBar) {
        curBar.style.width = '0%';
      }
    }

    function reinitMainContent(doc) {
      if (typeof global.__syTocCleanup === 'function') {
        try { global.__syTocCleanup(); } catch (e) {}
        global.__syTocCleanup = null;
      }
      initImagePlaceholders();
      initPostLightbox();
      initArticleTools();
      initWhisperEmailSync();
      initArticleFontSize();
      initGroupFilters();
      initLightbox();
      initEncryptModal();
      ensureArchiveScript(doc, function () {});
      var backBtn = document.getElementById('back-to-top');
      if (backBtn) backBtn.classList.remove('visible');
    }

    function navigate(href, push) {
      var mySeq = ++navSeq;
      var curMain = document.querySelector('main');
      if (curMain) curMain.style.opacity = '0.72';

      fetchHtml(href).then(function (html) {
        if (mySeq !== navSeq) return;
        var parser = new DOMParser();
        var doc = parser.parseFromString(html, 'text/html');
        var newMain = doc.querySelector('main');
        if (!newMain || hasExtraAssets(doc)) {
          global.location.href = href;
          return;
        }
        curMain = document.querySelector('main');
        if (!curMain || !curMain.parentNode) {
          global.location.href = href;
          return;
        }
        curMain.parentNode.replaceChild(document.importNode(newMain, true), curMain);

        var curAfter = document.getElementById('sy-page-after');
        var newAfter = doc.getElementById('sy-page-after');
        if (curAfter && newAfter && curAfter.parentNode) {
          curAfter.parentNode.replaceChild(document.importNode(newAfter, true), curAfter);
        }

        if (doc.title) document.title = doc.title;
        syncSidebarActive(doc);
        syncReadingProgress(doc);

        var sidebar = document.getElementById('sidebar');
        if (sidebar && !sidebar.classList.contains('-translate-x-full') && global.innerWidth < 768 && typeof global.toggleMobileMenu === 'function') {
          global.toggleMobileMenu();
        }

        if (push) {
          global.history.pushState({ syPjax: true, url: href }, '', href);
        }

        var targetUrl = new URL(href, global.location.href);
        if (targetUrl.hash) {
          var anchor = document.getElementById(targetUrl.hash.slice(1));
          if (anchor) anchor.scrollIntoView();
          else global.scrollTo(0, 0);
        } else {
          global.scrollTo(0, 0);
        }

        reinitMainContent(doc);
      }).catch(function () {
        if (mySeq === navSeq) global.location.href = href;
      });
    }

    var prefetchTimer = 0;
    function schedulePrefetch(target) {
      if (navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''))) return;
      var a = target && target.closest ? target.closest('a[href]') : null;
      if (!isEligibleLink(a)) return;
      var url = a.href;
      if (normalizeUrl(url) === normalizeUrl(global.location.href)) return;
      clearTimeout(prefetchTimer);
      prefetchTimer = setTimeout(function () {
        fetchHtml(url).catch(function () {});
      }, 65);
    }

    document.addEventListener('pointerenter', function (e) { schedulePrefetch(e.target); }, true);

    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!isEligibleLink(a)) return;
      var targetUrl = a.href;
      if (normalizeUrl(targetUrl) === normalizeUrl(global.location.href) && !new URL(targetUrl, global.location.href).hash) {
        return;
      }
      e.preventDefault();
      navigate(targetUrl, true);
    });

    var lastBaseUrl = normalizeUrl(global.location.href);
    global.addEventListener('popstate', function () {
      var nextBase = normalizeUrl(global.location.href);
      if (nextBase === lastBaseUrl) return;
      lastBaseUrl = nextBase;
      navigate(global.location.href, false);
    });
  }

  /* 文章阅读页正文字号调节（4 档，localStorage 持久化） */
  var ARTICLE_FS_KEY = 'sy-article-font-size';
  var ARTICLE_FS_LEVELS = [
    { size: 15, lh: 1.85 },
    { size: 17, lh: 1.92 },
    { size: 19, lh: 1.96 },
    { size: 21, lh: 2.00 }
  ];
  var ARTICLE_FS_DEFAULT_IDX = 1;

  function getArticleFontIdx() {
    var raw = '';
    try { raw = String(global.localStorage.getItem(ARTICLE_FS_KEY) || ''); } catch (e) {}
    var num = parseInt(raw, 10);
    for (var i = 0; i < ARTICLE_FS_LEVELS.length; i++) {
      if (ARTICLE_FS_LEVELS[i].size === num) return i;
    }
    return ARTICLE_FS_DEFAULT_IDX;
  }

  function applyArticleFontIdx(idx, persist) {
    if (idx < 0) idx = 0;
    if (idx >= ARTICLE_FS_LEVELS.length) idx = ARTICLE_FS_LEVELS.length - 1;
    var level = ARTICLE_FS_LEVELS[idx];
    var article = document.querySelector('main .article-body');
    if (article) {
      if (idx === ARTICLE_FS_DEFAULT_IDX) {
        article.style.fontSize = '';
        article.style.lineHeight = '';
      } else {
        article.style.fontSize = level.size + 'px';
        article.style.lineHeight = String(level.lh);
      }
      article.setAttribute('data-font-size', String(level.size));
    }
    var decBtns = document.querySelectorAll('[data-action="article-font-dec"]');
    var incBtns = document.querySelectorAll('[data-action="article-font-inc"]');
    for (var i = 0; i < decBtns.length; i++) {
      var atMin = idx === 0;
      decBtns[i].disabled = atMin;
      decBtns[i].setAttribute('aria-disabled', atMin ? 'true' : 'false');
      decBtns[i].title = atMin ? '已至最小字号（15px）' : '减小正文字号（当前 ' + level.size + 'px）';
    }
    for (var j = 0; j < incBtns.length; j++) {
      var atMax = idx === ARTICLE_FS_LEVELS.length - 1;
      incBtns[j].disabled = atMax;
      incBtns[j].setAttribute('aria-disabled', atMax ? 'true' : 'false');
      incBtns[j].title = atMax ? '已至最大字号（21px）' : '增大正文字号（当前 ' + level.size + 'px）';
    }
    if (persist) {
      try { global.localStorage.setItem(ARTICLE_FS_KEY, String(level.size)); } catch (e) {}
    }
  }

  function initArticleFontSize() {
    if (!document.querySelector('.article-font-ctrl')) return;
    applyArticleFontIdx(getArticleFontIdx(), false);
  }

  /* 统一前台事件委托（[data-action] / [data-submit] / [data-keydown]） */
  function initCoreDelegation() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!el) return;
      var action = el.getAttribute('data-action');
      switch (action) {
        case 'toggle-mobile-menu':
          global.toggleMobileMenu();
          break;
        case 'show-password-modal':
          if (typeof global.showPasswordModal === 'function') global.showPasswordModal(el);
          break;
        case 'logout-admin':
          e.preventDefault();
          global.logoutAdmin();
          break;
        case 'lightbox-prev':
          if (typeof global.lightboxPrev === 'function') global.lightboxPrev();
          break;
        case 'lightbox-next':
          if (typeof global.lightboxNext === 'function') global.lightboxNext();
          break;
        case 'lightbox-close':
          if (typeof global.closeLightbox === 'function') global.closeLightbox();
          break;
        case 'post-lightbox-close':
          if (typeof global.closePostLightbox === 'function') global.closePostLightbox();
          break;
        case 'post-lightbox-prev':
          if (typeof global.postLightboxPrev === 'function') global.postLightboxPrev(e);
          break;
        case 'post-lightbox-next':
          if (typeof global.postLightboxNext === 'function') global.postLightboxNext(e);
          break;
        case 'open-lightbox':
          if (typeof global.openLightbox === 'function') global.openLightbox(el);
          break;
        case 'open-encrypt-modal':
          if (typeof global.openEncryptModal === 'function') {
            global.openEncryptModal(null, el.dataset.title || '', null, el.dataset.unlockUrl || '');
          }
          break;
        case 'open-album-unlock':
          if (typeof global.openAlbumUnlock === 'function') {
            global.openAlbumUnlock(el.dataset.title || '', el.dataset.unlockUrl || '');
          }
          break;
        case 'toggle-reply':
          global.toggleReply(el);
          break;
        case 'reset-nav-filter':
          if (typeof global.resetNavFilter === 'function') global.resetNavFilter();
          break;
        case 'todo-open-pomodoro':
          var ov = document.getElementById('pomodoro-overlay');
          if (ov) ov.classList.remove('hidden');
          break;
        case 'todo-switch-quadrant':
          if (typeof global.switchMobileQuadrant === 'function') global.switchMobileQuadrant(el.dataset.q, el);
          break;
        case 'df-close-preview':
          if (el.id === 'preview-modal' && e.target !== el) return;
          if (typeof global.closePreview === 'function') global.closePreview();
          break;
        case 'df-play-next':
          if (typeof global.playNextNow === 'function') global.playNextNow();
          break;
        case 'df-cancel-auto-next':
          if (typeof global.cancelAutoNext === 'function') global.cancelAutoNext();
          break;
        case 'df-preview-file':
          if (typeof global.previewFile === 'function') global.previewFile();
          break;
        case 'df-share-file':
          if (typeof global.shareFile === 'function') global.shareFile();
          break;
        case 'article-font-dec':
          applyArticleFontIdx(getArticleFontIdx() - 1, true);
          break;
        case 'article-font-inc':
          applyArticleFontIdx(getArticleFontIdx() + 1, true);
          break;
        case 'df-select-item':
          if (typeof global.selectCollectionItem === 'function') {
            if (global.selectCollectionItem(e, Number(el.dataset.fileId)) === false) e.preventDefault();
          }
          break;
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var el = e.target && e.target.closest ? e.target.closest('[data-action="df-preview-file"]') : null;
      if (!el) return;
      e.preventDefault();
      if (typeof global.previewFile === 'function') global.previewFile();
    });

    document.addEventListener('submit', function (e) {
      var form = e.target;
      if (!form || !form.getAttribute) return;
      var sub = form.getAttribute('data-submit');
      if (sub === 'submit-comment') {
        e.preventDefault();
        global.submitComment(form);
      } else if (sub === 'submit-reply') {
        e.preventDefault();
        global.submitReply(form);
      }
    });
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function syReload(res, delay, onOk) {
    showToast((res && res.msg) || '操作完成');
    if (res && res.ok) {
      setTimeout(function () {
        if (typeof onOk === 'function') onOk();
        else global.location.reload();
      }, delay || 600);
    }
  }

  /* 公共函数立即挂到全局：页面脚本紧跟在 core.js 后执行，不能等到 DOMContentLoaded */
  global.showToast = showToast;
  global.readJsonConfig = readJsonConfig;
  global.copyText = copyText;
  global.apiPost = apiPost;
  global.ensureCsrf = ensureCsrf;
  global.switchTab = switchTab;
  global.syConfirm = syConfirm;
  global.syPrompt = syPrompt;
  global.escHtml = escHtml;
  global.syReload = syReload;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);


/* 统一的手机端侧栏抽屉（原先每个页面各写一份，现合并到这里） */
function toggleMobileMenu() {
  var sidebar = document.getElementById('sidebar');
  var backdrop = document.getElementById('mobile-backdrop');
  if (!sidebar || !backdrop) return;
  if (sidebar.classList.contains('-translate-x-full')) {
    backdrop.classList.remove('hidden');
    setTimeout(function () { backdrop.classList.remove('opacity-0'); }, 10);
    sidebar.classList.remove('-translate-x-full');
    document.body.classList.add('menu-open');
  } else {
    backdrop.classList.add('opacity-0');
    sidebar.classList.add('-translate-x-full');
    document.body.classList.remove('menu-open');
    setTimeout(function () { backdrop.classList.add('hidden'); }, 300);
  }
}
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  var sidebar = document.getElementById('sidebar');
  if (sidebar && !sidebar.classList.contains('-translate-x-full') && window.innerWidth < 768) {
    toggleMobileMenu();
  }
});
window.addEventListener('resize', function () {
  if (window.innerWidth >= 768) document.body.classList.remove('menu-open');
});

/* ---------- 评论 / 留言（日志、相册、网盘、留言板共用）---------- */
function formData(form, opts) {
  var d = {};
  Array.prototype.forEach.call(form.elements, function (el) {
    if (!el.name || el.disabled) return;
    if (el.type === 'checkbox') {
      if (el.checked) d[el.name] = el.value || '1';
      else if (opts && opts.includeUnchecked) d[el.name] = '0';
      return;
    }
    d[el.name] = el.value;
  });
  return d;
}
function syncWhisperEmailState(form) {
  if (!form) return;
  var priv = form.querySelector('input[name="is_private"]');
  var email = form.querySelector('input[name="email"]');
  if (!priv || !email) return;
  email.required = !!priv.checked;
}
function initWhisperEmailSync() {
  document.querySelectorAll('.cmt-form').forEach(function (form) {
    var priv = form.querySelector('input[name="is_private"]');
    if (!priv) return;
    syncWhisperEmailState(form);
    priv.addEventListener('change', function () {
      syncWhisperEmailState(form);
    });
  });
}
function appendMultilineText(container, text) {
  var lines = String(text == null ? '' : text).split('\n');
  lines.forEach(function (line, idx) {
    if (idx > 0) container.appendChild(document.createElement('br'));
    container.appendChild(document.createTextNode(line));
  });
}

function buildCommentNode(item, isReply) {
  var wrap = document.createElement('div');
  wrap.className = 'cmt-item' + (isReply ? ' cmt-item-reply' : '') + (item.is_admin ? ' cmt-item-host' : '');
  wrap.id = 'c' + String(item.id);

  var avatar = document.createElement('div');
  avatar.className = 'cmt-avatar' + (item.is_admin ? ' cmt-avatar-host' : '');
  avatar.textContent = item.avatar || (item.is_admin ? '博' : '客');

  var body = document.createElement('div');
  body.className = 'cmt-body';

  var head = document.createElement('div');
  head.className = 'cmt-head';
  var author = document.createElement('span');
  author.className = 'cmt-author';
  author.textContent = item.author || '';
  var time = document.createElement('span');
  time.className = 'cmt-time';
  time.textContent = item.time || '';
  if (!isReply && item.type === 'guestbook' && item.floor) {
    var floor = document.createElement('span');
    floor.className = 'floor-tag';
    floor.textContent = '#' + String(item.floor);
    time.appendChild(floor);
  }
  head.appendChild(author);
  head.appendChild(time);
  body.appendChild(head);

  if (item.is_private && !isReply) {
    var sec = document.createElement('div');
    sec.className = 'secret-message';
    var shown = document.createElement('span');
    shown.className = 'secret-shown';
    var ico = document.createElement('i');
    ico.className = 'ph ph-lock text-[#bfa57d]';
    shown.appendChild(ico);
    shown.appendChild(document.createTextNode(' '));
    appendMultilineText(shown, item.content);
    var note = document.createElement('span');
    note.className = 'secret-note';
    note.textContent = '（仅博主与您本人可见，其他访客无法查看）';
    shown.appendChild(document.createTextNode(' '));
    shown.appendChild(note);
    sec.appendChild(shown);
    body.appendChild(sec);
  } else {
    var p = document.createElement('p');
    p.className = 'cmt-text';
    appendMultilineText(p, item.content);
    body.appendChild(p);
  }

  wrap.appendChild(avatar);
  wrap.appendChild(body);
  return wrap;
}

function insertCommentDom(form, item) {
  if (!item || !item.id) return false;
  if (item.parent_id && Number(item.parent_id) > 0) {
    var parentEl = document.getElementById('c' + String(item.parent_id));
    if (!parentEl) return false;
    var node = buildCommentNode(item, true);
    var thread = parentEl.closest('.cmt-thread');
    if (thread) {
      var repliesBox = thread.querySelector('.cmt-replies');
      if (!repliesBox) {
        repliesBox = document.createElement('div');
        repliesBox.className = 'cmt-replies';
        thread.appendChild(repliesBox);
      }
      repliesBox.appendChild(node);
    } else if (parentEl.parentNode) {
      parentEl.parentNode.insertBefore(node, parentEl.nextSibling);
    }
    return true;
  }

  var section = form.closest('.cmt-section');
  var list = (section && section.querySelector('.cmt-list'))
    || document.querySelector('.cmt-section-guestlist .cmt-list')
    || document.querySelector('.cmt-list');
  if (!list) return false;

  var emptyMsg = list.querySelector(':scope > p.font-hand');
  if (emptyMsg) emptyMsg.remove();

  var isGuestbook = item.type === 'guestbook';
  var itemNode = buildCommentNode(item, false);
  var toInsert = itemNode;
  if (isGuestbook) {
    var threadWrap = document.createElement('div');
    threadWrap.className = 'cmt-thread';
    threadWrap.appendChild(itemNode);
    toInsert = threadWrap;
  }
  list.insertBefore(toInsert, list.firstChild);

  var countEl = (isGuestbook ? document.querySelector('.cmt-section-guestlist .cmt-count') : (section && section.querySelector('.cmt-count')))
    || document.querySelector('.cmt-count');
  if (countEl) {
    var m = (countEl.textContent || '').match(/(\d+)/);
    var nextN = m ? (parseInt(m[1], 10) + 1) : 1;
    countEl.textContent = '（' + nextN + '）';
  }
  return true;
}

function postComment(form, done) {
  if (!window.SY || !SY.urls || !SY.urls.comment) { showToast('预览版无法投递，请安装后使用'); return false; }
  if (form.website && form.website.value) return false;          /* 陷阱字段：机器人才会填写 */
  if (!form.content.value.trim()) { showToast('请写下内容'); return false; }
  if (form.is_private && form.is_private.checked && form.email) {
    var em = form.email.value.trim();
    if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      showToast('悄悄话请填写有效邮箱，以便博主回复后邮件通知您');
      form.email.focus();
      return false;
    }
  }
  if (form.dataset.busy) return false;
  form.dataset.busy = '1';
  apiPost(SY.urls.comment, formData(form)).then(function (res) {
    delete form.dataset.busy;
    showToast(res.msg || (res.ok ? '已投递' : '投递失败'));
    if (!res.ok) return;
    form.content.value = '';
    if (res.comment) insertCommentDom(form, res.comment);
    if (done) done(res);
    if (res.reload) setTimeout(function () { location.reload(); }, 700);
  });
  return false;
}
function submitComment(form) { return postComment(form); }
function submitReply(form) {
  if (form.tagName !== 'FORM') form = form.closest('form');
  return postComment(form, function () { form.classList.add('hidden'); });
}
function toggleReply(btn) {
  var form = btn.closest('.cmt-body').querySelector('.cmt-reply-form');
  if (form) { form.classList.toggle('hidden'); var t = form.querySelector('textarea'); if (t && !form.classList.contains('hidden')) t.focus(); }
}
