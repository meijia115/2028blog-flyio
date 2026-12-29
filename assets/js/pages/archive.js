/* 岁月长卷：按年异步懒加载 + 自定义宣纸年份直达 + 志/影筛选（兼容 PJAX 重入） */
(function (global) {
  var cleanupPrev = null;
  var yearHtmlCache = new Map();

  function initArchive() {
    if (typeof cleanupPrev === 'function') {
      try { cleanupPrev(); } catch (e) {}
      cleanupPrev = null;
    }
    var timeline = document.getElementById('archive-timeline');
    if (!timeline) return;
    var sentinel = document.getElementById('archive-sentinel');
    var dd = document.getElementById('archive-dropdown');
    var ddBtn = document.getElementById('archive-dropdown-btn');
    var ddMenu = document.getElementById('archive-year-menu');
    var ddLabel = document.getElementById('archive-dropdown-label');
    var kindBtns = Array.prototype.slice.call(document.querySelectorAll('[data-archive-kind]'));

    var loadedItems = sentinel ? parseInt(sentinel.getAttribute('data-loaded') || '0', 10) : 0;
    var totalItems = sentinel ? parseInt(sentinel.getAttribute('data-total') || '0', 10) : 0;
    var yearUrl = sentinel ? (sentinel.getAttribute('data-year-url') || '') : '';
    var pendingYears = sentinel
      ? String(sentinel.getAttribute('data-years') || '').split(',').filter(Boolean).map(function (s) { return parseInt(s, 10); })
      : [];
    var inflight = new Map();
    var activeKind = 'all';
    var loadingNext = false;
    var destroyed = false;
    var io = null;

    function updateStatus(msgOverride) {
      if (!sentinel) return;
      var span = sentinel.querySelector('span');
      var icon = sentinel.querySelector('i');
      if (msgOverride) {
        if (span) span.textContent = msgOverride;
        return;
      }
      if (pendingYears.length > 0) {
        sentinel.classList.add('is-loading');
        if (span) span.textContent = '向下滚动或点击继续展卷（已展 ' + loadedItems + ' / ' + totalItems + ' 项）';
        if (icon) icon.className = 'ph ph-scroll';
      } else {
        sentinel.classList.remove('is-loading');
        if (span) span.textContent = '已展至长卷尽头（共 ' + totalItems + ' 项）';
        if (icon) icon.className = 'ph ph-seal-check';
      }
    }

    function applyKindFilter(root) {
      var scope = root || timeline;
      scope.querySelectorAll('.archive-item[data-kind]').forEach(function (it) {
        var ok = activeKind === 'all' || it.getAttribute('data-kind') === activeKind;
        it.style.display = ok ? '' : 'none';
      });
      scope.querySelectorAll('.day-group').forEach(function (dg) {
        var any = Array.prototype.some.call(dg.querySelectorAll('.archive-item'), function (it) { return it.style.display !== 'none'; });
        dg.style.display = any ? '' : 'none';
      });
      timeline.querySelectorAll('.year-block').forEach(function (yb) {
        var any = Array.prototype.some.call(yb.querySelectorAll('.day-group'), function (dg) { return dg.style.display !== 'none'; });
        yb.style.display = any ? '' : 'none';
      });
    }

    function insertYearElement(yearNum, html) {
      if (!html || document.getElementById('year-' + yearNum)) return document.getElementById('year-' + yearNum);
      var tmp = document.createElement('div');
      tmp.innerHTML = html;
      var sec = tmp.querySelector('.year-block');
      if (!sec) return null;
      var existing = Array.prototype.slice.call(timeline.querySelectorAll('.year-block[data-year]'));
      var inserted = false;
      for (var i = 0; i < existing.length; i++) {
        var ey = parseInt(existing[i].getAttribute('data-year') || '0', 10);
        if (yearNum > ey) {
          timeline.insertBefore(sec, existing[i]);
          inserted = true;
          break;
        }
      }
      if (!inserted) timeline.appendChild(sec);
      applyKindFilter(sec);
      return sec;
    }

    function fetchYear(yearNum) {
      var existing = document.getElementById('year-' + yearNum);
      if (existing) return Promise.resolve(existing);
      if (yearHtmlCache.has(yearNum)) {
        var cached = yearHtmlCache.get(yearNum);
        var idx = pendingYears.indexOf(yearNum);
        if (idx > -1) {
          pendingYears.splice(idx, 1);
          loadedItems += cached.count || 0;
          updateStatus();
        }
        return Promise.resolve(insertYearElement(yearNum, cached.html));
      }
      if (inflight.has(yearNum)) return inflight.get(yearNum);
      var sep = yearUrl.indexOf('?') > -1 ? '&' : '?';
      var req = fetch(yearUrl + sep + 'format=json&year=' + encodeURIComponent(String(yearNum)), {
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      }).then(function (r) { return r.json(); }).then(function (res) {
        inflight.delete(yearNum);
        if (destroyed) return null;
        if (!res || !res.ok) throw new Error((res && res.msg) || '加载失败');
        yearHtmlCache.set(yearNum, { html: res.html || '', count: res.count || 0 });
        var idx = pendingYears.indexOf(yearNum);
        if (idx > -1) {
          pendingYears.splice(idx, 1);
          loadedItems += res.count || 0;
        }
        var el = insertYearElement(yearNum, res.html || '');
        updateStatus();
        return el;
      }).catch(function () {
        inflight.delete(yearNum);
        if (!destroyed) updateStatus('加载 ' + yearNum + ' 年失败，点击重试');
        return null;
      });
      inflight.set(yearNum, req);
      return req;
    }

    function loadNextYear() {
      if (loadingNext || !pendingYears.length || destroyed) return Promise.resolve(null);
      loadingNext = true;
      var nextY = pendingYears[0];
      updateStatus('正在展卷 ' + nextY + ' 年...');
      return fetchYear(nextY).then(function (el) {
        loadingNext = false;
        return el;
      });
    }

    if (sentinel) {
      updateStatus();
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (entries) {
          if (entries.some(function (e) { return e.isIntersecting; }) && pendingYears.length) {
            loadNextYear();
          }
        }, { rootMargin: '160px 0px' });
        io.observe(sentinel);
      }
      sentinel.addEventListener('click', function () {
        if (pendingYears.length) loadNextYear();
      });
    }

    kindBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeKind = btn.getAttribute('data-archive-kind') || 'all';
        kindBtns.forEach(function (b) { b.classList.toggle('active', b === btn); });
        applyKindFilter();
      });
    });

    function setMenuOpen(open) {
      if (!dd || !ddBtn) return;
      dd.classList.toggle('is-open', open);
      ddBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open && ddMenu) {
        var act = ddMenu.querySelector('.archive-dropdown-opt.is-active');
        if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest' });
      }
    }
    function onDocClick(e) {
      if (dd && dd.classList.contains('is-open') && !dd.contains(e.target)) setMenuOpen(false);
    }
    function onDocKey(e) {
      if (e.key === 'Escape' && dd && dd.classList.contains('is-open')) {
        setMenuOpen(false);
        if (ddBtn) ddBtn.focus();
      }
    }
    if (dd && ddBtn && ddMenu) {
      ddBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        setMenuOpen(!dd.classList.contains('is-open'));
      });
      ddMenu.addEventListener('click', function (e) {
        var opt = e.target.closest('.archive-dropdown-opt');
        if (!opt) return;
        var y = parseInt(opt.getAttribute('data-year') || '0', 10);
        var label = opt.getAttribute('data-label');
        ddMenu.querySelectorAll('.archive-dropdown-opt').forEach(function (o) {
          var on = o === opt;
          o.classList.toggle('is-active', on);
          o.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        if (ddLabel && label) ddLabel.textContent = label;
        setMenuOpen(false);
        if (y > 0) {
          fetchYear(y).then(function (targetEl) {
            if (targetEl && !destroyed) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        }
      });
      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onDocKey);
    }

    cleanupPrev = function () {
      destroyed = true;
      if (io) { io.disconnect(); io = null; }
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onDocKey);
    };

    var hashMatch = (window.location.hash || '').match(/^#year-(\d+)$/);
    if (hashMatch) {
      fetchYear(parseInt(hashMatch[1], 10)).then(function (hashEl) {
        if (hashEl && !destroyed) {
          window.setTimeout(function () {
            hashEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 40);
        }
      });
    }
  }

  global.syInitArchive = initArchive;
  initArchive();
})(window);
