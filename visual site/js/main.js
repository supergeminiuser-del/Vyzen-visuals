(function () {
  'use strict';

  // Scroll reveal: elements fade/rise once when they enter the viewport.
  // The hidden state is only applied when this runs (html.reveal-on), so
  // content stays visible if JS or IntersectionObserver is unavailable.
  var revealTargets = '.section-head, .card, .step, .gui-panel, .note-box, .faq-item, .cta-band, .stat-chip';
  var revealEls = document.querySelectorAll(revealTargets);
  if ('IntersectionObserver' in window && revealEls.length > 0) {
    document.documentElement.classList.add('reveal-on');
    var stagger = 0;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        el.style.transitionDelay = (stagger % 4) * 70 + 'ms';
        stagger += 1;
        el.classList.add('revealed');
        io.unobserve(el);
        setTimeout(function () { el.style.transitionDelay = ''; }, 900);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  }

  // Footer year
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  // Mobile nav toggle (open/close label, Esc, outside click, link click)
  var burger = document.querySelector('.nav-burger');
  var links = document.querySelector('.nav-links');
  if (burger && links) {
    function setMenu(open) {
      links.classList.toggle('open', open);
      document.documentElement.classList.toggle('menu-open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
    burger.addEventListener('click', function (e) {
      var opening = !links.classList.contains('open');
      setMenu(opening);
      // Keyboard users (click detail 0) land inside the menu they opened;
      // Esc returns focus to the burger. Mouse users keep focus put.
      if (opening && e.detail === 0) {
        var first = links.querySelector('a');
        if (first) first.focus();
      }
    });
    links.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('click', function (e) {
      if (!links.classList.contains('open')) return;
      if (!e.target.closest('.nav')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && links.classList.contains('open')) {
        setMenu(false);
        burger.focus();
      }
    });
    // Leaving the mobile breakpoint must not leave the scroll lock behind.
    var mq = window.matchMedia('(max-width: 860px)');
    function onBreakpoint(e) { if (!e.matches) setMenu(false); }
    if (mq.addEventListener) mq.addEventListener('change', onBreakpoint);
    else if (mq.addListener) mq.addListener(onBreakpoint);
  }

  // FAQ accordion
  document.querySelectorAll('.faq-item').forEach(function (item) {
    var btn = item.querySelector('.faq-q');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var isOpen = item.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(isOpen));
    });
  });

  // Live download stats — only fetched on pages that actually show them.
  var needsStats = document.querySelector('[data-stat]');
  if (needsStats) {
    fetch('/api/stats', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j) return;
        document.querySelectorAll('[data-stat="total"]').forEach(function (el) {
          el.textContent = Number(j.totalDownloads).toLocaleString('en-US');
        });
        document.querySelectorAll('[data-stat="today"]').forEach(function (el) {
          el.textContent = Number(j.downloadsToday).toLocaleString('en-US');
        });
        document.querySelectorAll('[data-stat="version"]').forEach(function (el) {
          el.textContent = 'v' + j.latestVersion;
        });
      })
      .catch(function () { /* stats are decorative; the download button still works */ });
  }

  // Copy buttons for path blocks (install guide).
  // Status goes to a dedicated visually-hidden live region next to the
  // button (a live region on the operated button itself is unreliable),
  // and the original label is captured once per button, not per click.
  document.querySelectorAll('.copy-btn').forEach(function (btn) {
    var status = document.createElement('span');
    status.className = 'copy-status visually-hidden';
    status.setAttribute('aria-live', 'polite');
    btn.after(status);
    var originalLabel = btn.textContent;
    var timer = null;
    function flash(label) {
      status.textContent = label;
      btn.textContent = label;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { btn.textContent = originalLabel; }, 1600);
    }
    btn.addEventListener('click', function () {
      var row = btn.closest('.path-row');
      var code = row ? row.querySelector('code') : null;
      if (!code) return;
      var text = code.textContent.trim();
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        btn.focus({ preventScroll: true });
        if (ok) {
          flash('Copied');
        } else {
          // Highlight the visible path itself so the user can copy it
          // manually — no invisible textarea holding focus hostage.
          var range = document.createRange();
          range.selectNodeContents(code);
          var sel = window.getSelection();
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(range);
          }
          flash('Select the path');
        }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { flash('Copied'); }, fallback);
      } else {
        fallback();
      }
    });
  });

  // Changelog rendering — built with textContent only, never innerHTML from API data.
  function renderRelease(container, entry, isFirst) {
    var article = document.createElement('article');
    article.className = 'release';

    var head = document.createElement('div');
    head.className = 'release-head';

    var ver = document.createElement('span');
    ver.className = 'ver' + (isFirst ? '' : ' old');
    ver.textContent = 'v' + entry.version;

    var title = document.createElement('h3');
    title.textContent = entry.title;

    var time = document.createElement('time');
    time.textContent = entry.releasedAt;

    head.appendChild(ver);
    head.appendChild(title);
    head.appendChild(time);
    article.appendChild(head);

    if (Array.isArray(entry.notes) && entry.notes.length > 0) {
      var ul = document.createElement('ul');
      entry.notes.forEach(function (note) {
        var li = document.createElement('li');
        li.textContent = String(note);
        ul.appendChild(li);
      });
      article.appendChild(ul);
    }
    container.appendChild(article);
  }

  function loadChangelog(containerId, limit) {
    var container = document.getElementById(containerId);
    if (!container) return;
    fetch('/api/changelog?limit=' + encodeURIComponent(String(limit)), {
      headers: { Accept: 'application/json' },
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !Array.isArray(j.entries) || j.entries.length === 0) {
          var p = document.createElement('p');
          p.className = 'empty-note';
          p.textContent = 'No changelog entries yet.';
          container.appendChild(p);
          return;
        }
        j.entries.forEach(function (entry, i) {
          renderRelease(container, entry, i === 0);
        });
      })
      .catch(function () {
        var p = document.createElement('p');
        p.className = 'empty-note';
        p.textContent = 'The changelog could not be loaded right now. Please try again later.';
        container.appendChild(p);
      });
  }

  loadChangelog('changelog-list', 50);
  loadChangelog('changelog-preview', 3);
})();
