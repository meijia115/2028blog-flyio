/* 文章归档：自定义宣纸年份直达面板 + 滚轮自动展开后续时间轴（兼容 PJAX 重入） */
(function (global) {
  var cleanupPrev = null;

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

    var loadedItems = sentinel ? parseInt(sentinel.getAttribute('data-loaded') || '0', 10) : 0;
    var totalItems = sentinel ? parseInt(sentinel.getAttribute('data-total') || '0', 10) : 0;
    var io = null;
    var scrollTimer = 0;

    function remainingBatches() {
      return Array.prototype.slice.call(document.querySelectorAll('template.archive-batch'));
    }

    function updateStatus() {
      if (!sentinel) return;
      var left = remainingBatches().length;
      var span = sentinel.querySelector('span');
      var icon = sentinel.querySelector('i');
      if (left > 0) {
        sentinel.classList.add('is-loading');
        if (span) span.textContent = '向下滚动继续展卷（已展 ' + loadedItems + ' / ' + totalItems + ' 项）';
        if (icon) icon.className = 'ph ph-scroll';
      } else {
        sentinel.classList.remove('is-loading');
        if (span) span.textContent = '已展至长卷尽头（共 ' + totalItems + ' 项）';
        if (icon) icon.className = 'ph ph-seal-check';
      }
    }

    function mountNextBatch() {
      var batch = document.querySelector('template.archive-batch');
      if (!batch || !timeline) return false;
      var frag = batch.content.cloneNode(true);
      var conts = Array.prototype.slice.call(frag.querySelectorAll('.year-cont[data-append-to]'));
      conts.forEach(function (cont) {
        var targetId = cont.getAttribute('data-append-to');
        var targetBlock = targetId ? document.getElementById(targetId) : null;
        var entries = targetBlock ? targetBlock.querySelector('.year-entries') : null;
        if (entries) {
          while (cont.firstChild) entries.appendChild(cont.firstChild);
          if (cont.parentNode) cont.parentNode.removeChild(cont);
        }
      });
      timeline.appendChild(frag);
      loadedItems += parseInt(batch.getAttribute('data-items') || '0', 10);
      batch.parentNode.removeChild(batch);
      updateStatus();
      return true;
    }

    function ensureYearLoaded(targetId) {
      var guard = 0;
      while (!document.getElementById(targetId) && guard < 200) {
        if (!mountNextBatch()) break;
        guard++;
      }
      return document.getElementById(targetId);
    }

    function checkViewportAndLoad() {
      if (!sentinel) return;
      var guard = 0;
      while (document.querySelector('template.archive-batch') && guard < 10) {
        var rect = sentinel.getBoundingClientRect();
        if (rect.top > window.innerHeight + 120) break;
        if (!mountNextBatch()) break;
        guard++;
      }
    }

    function onScroll() {
      if (scrollTimer) return;
      scrollTimer = window.setTimeout(function () {
        scrollTimer = 0;
        checkViewportAndLoad();
      }, 90);
    }

    if (sentinel) {
      updateStatus();
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (entries) {
          if (entries.some(function (e) { return e.isIntersecting; })) {
            checkViewportAndLoad();
          }
        }, { rootMargin: '120px 0px' });
        io.observe(sentinel);
      }
      window.addEventListener('scroll', onScroll, { passive: true });
      sentinel.addEventListener('click', function () {
        if (mountNextBatch()) checkViewportAndLoad();
      });
      checkViewportAndLoad();
    }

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
      if (dd && dd.classList.contains('is-open') && !dd.contains(e.target)) {
        setMenuOpen(false);
      }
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
        var targetId = opt.getAttribute('data-target');
        var label = opt.getAttribute('data-label');
        ddMenu.querySelectorAll('.archive-dropdown-opt').forEach(function (o) {
          var on = o === opt;
          o.classList.toggle('is-active', on);
          o.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        if (ddLabel && label) ddLabel.textContent = label;
        setMenuOpen(false);
        var targetEl = targetId ? ensureYearLoaded(targetId) : null;
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });

      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onDocKey);
    }

    cleanupPrev = function () {
      if (io) { io.disconnect(); io = null; }
      if (scrollTimer) { clearTimeout(scrollTimer); scrollTimer = 0; }
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onDocKey);
    };

    if (window.location.hash && /^#year-\d+$/.test(window.location.hash)) {
      var hashEl = ensureYearLoaded(window.location.hash.slice(1));
      if (hashEl) {
        window.setTimeout(function () {
          hashEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 40);
      }
    }
  }

  global.syInitArchive = initArchive;
  initArchive();
})(window);
