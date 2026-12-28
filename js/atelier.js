/* Atelier Interactive Client Runtime — Pig-headed · 半岛铁盒 */
(function () {
  'use strict';

  const cfg = window.__ATELIER_CONFIG__ || {};
  const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const API_BASE = (isLocalHost ? cfg.localApiUrl : cfg.prodApiUrl) || '';
  let backendOnline = false;

  // ==================== Toast Utility ====================
  function showToast(msg) {
    let el = document.getElementById('site-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'site-toast';
      el.className = 'site-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2500);
  }
  window.atelierToast = showToast;

  // ==================== Theme Toggle ====================
  const themeBtn = document.getElementById('theme-toggle-btn');
  function applyTheme(next) {
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('atelier-theme', next);
    if (themeBtn) {
      themeBtn.setAttribute('aria-label', next === 'dark' ? '切换到亮色模式' : '切换到暗色模式');
      const sun = themeBtn.querySelector('.icon-sun');
      const moon = themeBtn.querySelector('.icon-moon');
      if (sun && moon) {
        sun.style.display = next === 'dark' ? 'block' : 'none';
        moon.style.display = next === 'dark' ? 'none' : 'block';
      }
    }
  }
  applyTheme(document.documentElement.getAttribute('data-theme') || 'light');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });
  }

  // ==================== Mobile Menu ====================
  const mobileBtn = document.getElementById('mobile-menu-btn');
  const mobileDrawer = document.getElementById('mobile-drawer');
  if (mobileBtn && mobileDrawer) {
    mobileBtn.addEventListener('click', () => mobileDrawer.classList.toggle('open'));
    mobileDrawer.querySelectorAll('a').forEach((a) =>
      a.addEventListener('click', () => mobileDrawer.classList.remove('open'))
    );
  }

  // ==================== Reading Progress Bar ====================
  const progressBar = document.getElementById('reading-progress');
  if (progressBar) {
    window.addEventListener(
      'scroll',
      () => {
        const doc = document.documentElement;
        const max = doc.scrollHeight - doc.clientHeight;
        const pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
        progressBar.style.width = pct + '%';
      },
      { passive: true }
    );
  }

  // ==================== Spotlight Search (Cmd/Ctrl + K) ====================
  const cmdModal = document.getElementById('cmd-modal');
  const cmdInput = document.getElementById('cmd-input');
  const cmdResults = document.getElementById('cmd-results');
  const searchTrigger = document.getElementById('search-trigger');
  let searchItems = null;
  let selectedIdx = 0;

  async function ensureSearchIndex() {
    if (searchItems) return searchItems;
    try {
      const res = await fetch('/search.json');
      const data = await res.json();
      searchItems = Array.isArray(data.items) ? data.items : [];
    } catch {
      searchItems = [];
    }
    return searchItems;
  }

  function renderSearchResults(query) {
    if (!cmdResults || !searchItems) return;
    const q = query.trim().toLowerCase();
    const matches = q
      ? searchItems.filter((it) => {
          const hay = `${it.title} ${it.badge || ''} ${it.summary || ''} ${(it.tags || []).join(' ')}`.toLowerCase();
          return hay.includes(q);
        })
      : searchItems.slice(0, 10);

    selectedIdx = 0;
    if (!matches.length) {
      cmdResults.innerHTML = '<div style="padding:24px;text-align:center;color:var(--text-muted);font-size:13.5px">没有找到匹配内容，试试别的关键词</div>';
      return;
    }

    cmdResults.innerHTML = '';
    matches.slice(0, 14).forEach((item, idx) => {
      const a = document.createElement('a');
      a.href = item.url;
      a.className = 'cmd-item' + (idx === 0 ? ' selected' : '');
      a.innerHTML = `
        <div style="min-width:0">
          <div class="cmd-item-title"></div>
          <div class="cmd-item-sub"></div>
        </div>
        <span class="badge badge-neutral" style="flex-shrink:0"></span>
      `;
      a.querySelector('.cmd-item-title').textContent = item.title;
      a.querySelector('.cmd-item-sub').textContent = (item.summary || item.url).slice(0, 72);
      a.querySelector('.badge').textContent = item.badge || item.type;
      a.addEventListener('click', () => closeCmd());
      cmdResults.appendChild(a);
    });
  }

  async function openCmd() {
    if (!cmdModal) return;
    cmdModal.classList.add('open');
    await ensureSearchIndex();
    renderSearchResults(cmdInput ? cmdInput.value : '');
    if (cmdInput) setTimeout(() => cmdInput.focus(), 20);
  }
  function closeCmd() {
    if (cmdModal) cmdModal.classList.remove('open');
  }

  if (searchTrigger) searchTrigger.addEventListener('click', openCmd);
  if (cmdModal) {
    cmdModal.addEventListener('click', (e) => {
      if (e.target === cmdModal) closeCmd();
    });
  }
  if (cmdInput) {
    cmdInput.addEventListener('input', () => renderSearchResults(cmdInput.value));
    cmdInput.addEventListener('keydown', (e) => {
      const rows = cmdResults.querySelectorAll('.cmd-item');
      if (!rows.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIdx = (selectedIdx + 1) % rows.length;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIdx = (selectedIdx - 1 + rows.length) % rows.length;
      } else if (e.key === 'Enter') {
        e.preventDefault();
        rows[selectedIdx]?.click();
        return;
      } else return;
      rows.forEach((r, i) => r.classList.toggle('selected', i === selectedIdx));
      rows[selectedIdx]?.scrollIntoView({ block: 'nearest' });
    });
  }
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdModal?.classList.contains('open')) closeCmd();
      else openCmd();
    } else if (e.key === 'Escape') {
      closeCmd();
      document.getElementById('lightbox')?.classList.remove('open');
      document.getElementById('qr-modal')?.classList.remove('open');
    }
  });

  // ==================== Code Block Copy & Language Header ====================
  document.querySelectorAll('.prose pre').forEach((pre) => {
    const code = pre.querySelector('code');
    const langMatch = code ? (code.className || '').match(/language-([\w-]+)/) : null;
    if (langMatch) {
      const tag = document.createElement('span');
      tag.className = 'code-lang-tag';
      tag.textContent = langMatch[1];
      pre.appendChild(tag);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'code-copy-btn';
    btn.textContent = 'Copy';
    btn.addEventListener('click', async () => {
      const text = code ? code.innerText : pre.innerText;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = 'Copied!';
        setTimeout(() => (btn.textContent = 'Copy'), 1600);
      } catch {
        showToast('复制失败，请手动选中复制');
      }
    });
    pre.appendChild(btn);
  });

  // ==================== Auto Table of Contents (Post Page) ====================
  const tocList = document.getElementById('post-toc-list');
  const articleProse = document.querySelector('.post-article .prose');
  if (tocList && articleProse) {
    const headings = Array.from(articleProse.querySelectorAll('h2, h3'));
    if (!headings.length) {
      const aside = tocList.closest('.post-toc-aside');
      if (aside) aside.style.display = 'none';
    } else {
      headings.forEach((h, idx) => {
        if (!h.id) h.id = 'sec-' + (idx + 1);
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = '#' + h.id;
        a.textContent = h.textContent;
        if (h.tagName === 'H3') a.className = 'toc-h3';
        li.appendChild(a);
        tocList.appendChild(li);
      });
      const links = Array.from(tocList.querySelectorAll('a'));
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const id = entry.target.id;
              links.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === '#' + id));
            }
          });
        },
        { rootMargin: '-80px 0px -70% 0px' }
      );
      headings.forEach((h) => io.observe(h));
    }
  }

  // ==================== BibTeX Toggle & Copy (Research Page) ====================
  document.querySelectorAll('[data-bibtex-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.bibtexToggle);
      if (target) target.classList.toggle('open');
    });
  });
  document.querySelectorAll('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copyText || '';
      try {
        await navigator.clipboard.writeText(text);
        showToast(btn.dataset.copyToast || '已复制到剪贴板');
      } catch {
        showToast('复制失败，请手动复制');
      }
    });
  });

  // ==================== Career Track Switcher ====================
  document.querySelectorAll('.track-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const key = tab.dataset.track;
      document.querySelectorAll('.track-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.track-panel').forEach((p) => p.classList.toggle('active', p.dataset.trackPanel === key));
    });
  });

  // ==================== Photo Wall Filter & Lightbox ====================
  const filterBtns = document.querySelectorAll('[data-gallery-filter]');
  const photoCards = Array.from(document.querySelectorAll('.photo-card'));
  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.galleryFilter;
      filterBtns.forEach((b) => b.classList.toggle('active', b === btn));
      photoCards.forEach((card) => {
        const match = cat === 'all' || card.dataset.category === cat;
        card.classList.toggle('hidden', !match);
      });
    });
  });

  const lightbox = document.getElementById('lightbox');
  let lbIndex = 0;
  function visiblePhotos() {
    return photoCards.filter((c) => !c.classList.contains('hidden'));
  }
  function renderLightbox(idx) {
    const list = visiblePhotos();
    if (!list.length || !lightbox) return;
    lbIndex = (idx + list.length) % list.length;
    const card = list[lbIndex];
    document.getElementById('lb-img').src = card.dataset.src;
    document.getElementById('lb-title').textContent = card.dataset.title;
    document.getElementById('lb-caption').textContent = card.dataset.caption;
    document.getElementById('lb-meta').textContent = `${card.dataset.date} · ${card.dataset.location} · ${card.dataset.camera}`;
    document.getElementById('lb-cat').textContent = card.dataset.category;
    lightbox.classList.add('open');
  }
  photoCards.forEach((card) => {
    const trigger = card.querySelector('.photo-frame');
    if (trigger) {
      trigger.addEventListener('click', () => {
        const idx = visiblePhotos().indexOf(card);
        renderLightbox(idx);
      });
    }
  });
  if (lightbox) {
    document.getElementById('lb-close')?.addEventListener('click', () => lightbox.classList.remove('open'));
    document.getElementById('lb-prev')?.addEventListener('click', () => renderLightbox(lbIndex - 1));
    document.getElementById('lb-next')?.addEventListener('click', () => renderLightbox(lbIndex + 1));
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) lightbox.classList.remove('open');
    });
    window.addEventListener('keydown', (e) => {
      if (!lightbox.classList.contains('open')) return;
      if (e.key === 'ArrowLeft') renderLightbox(lbIndex - 1);
      if (e.key === 'ArrowRight') renderLightbox(lbIndex + 1);
    });
  }

  // ==================== WeChat QR Code Share Modal (Labs Page) ====================
  const qrModal = document.getElementById('qr-modal');
  document.querySelectorAll('[data-qr-url]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!qrModal) return;
      const targetUrl = btn.dataset.qrUrl;
      const label = btn.dataset.qrTitle || '扫码打开';
      document.getElementById('qr-title').textContent = label;
      document.getElementById('qr-url-display').textContent = targetUrl;
      const stage = document.getElementById('qr-stage');
      if (window.AtelierQR && typeof window.AtelierQR.renderSvg === 'function') {
        stage.innerHTML = window.AtelierQR.renderSvg(targetUrl, 210);
      } else {
        stage.textContent = targetUrl;
      }
      qrModal.classList.add('open');
    });
  });
  if (qrModal) {
    qrModal.addEventListener('click', (e) => {
      if (e.target === qrModal) qrModal.classList.remove('open');
    });
    document.getElementById('qr-close-btn')?.addEventListener('click', () => qrModal.classList.remove('open'));
  }

  // ==================== Live GitHub Repo Stats ====================
  if (cfg.githubLiveStats) {
    document.querySelectorAll('[data-github-repo]').forEach(async (el) => {
      const repo = el.dataset.githubRepo;
      if (!repo) return;
      const cacheKey = `gh-repo:${repo}`;
      const cached = sessionStorage.getItem(cacheKey);
      let info = cached ? JSON.parse(cached) : null;
      if (!info) {
        try {
          const res = await fetch(`https://api.github.com/repos/${repo}`);
          if (res.ok) {
            const d = await res.json();
            info = { stars: d.stargazers_count, forks: d.forks_count };
            sessionStorage.setItem(cacheKey, JSON.stringify(info));
          }
        } catch {
          return;
        }
      }
      if (info) {
        el.innerHTML = `★ ${info.stars} · ⑂ ${info.forks}`;
      }
    });
  }

  // ==================== Dual-Mode Backend API Integration ====================
  async function apiFetch(path, options = {}) {
    if (!API_BASE) throw new Error('NO_BACKEND');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(API_BASE.replace(/\/+$/, '') + path, {
        ...options,
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
      });
      if (!res.ok) throw new Error('HTTP_' + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function updateBackendStatusBadge(online) {
    backendOnline = online;
    const badge = document.getElementById('backend-status-pill');
    if (!badge) return;
    if (online) {
      badge.textContent = isLocalHost ? '● Local SQLite Backend Online' : '● Live API Online';
      badge.className = 'badge badge-emerald';
    } else {
      badge.textContent = '○ Static GitHub Pages Mode';
      badge.className = 'badge badge-neutral';
    }
  }

  // Track page view & hydrate stats
  async function initBackendFeatures() {
    const slug = window.location.pathname || '/';
    try {
      const viewData = await apiFetch('/api/views', {
        method: 'POST',
        body: JSON.stringify({ slug })
      });
      updateBackendStatusBadge(true);
      const pageViewEl = document.getElementById('page-view-count');
      if (pageViewEl && viewData.count !== undefined) pageViewEl.textContent = viewData.count;
      const siteViewEl = document.getElementById('site-view-count');
      if (siteViewEl && viewData.siteViews !== undefined) siteViewEl.textContent = viewData.siteViews;
    } catch {
      updateBackendStatusBadge(false);
    }

    // Hydrate Like Buttons
    document.querySelectorAll('[data-like-slug]').forEach(async (btn) => {
      const likeSlug = btn.dataset.likeSlug;
      const countEl = btn.querySelector('.like-count');
      const localKey = `liked:${likeSlug}`;
      const localCountKey = `like-count:${likeSlug}`;
      const isLiked = localStorage.getItem(localKey) === '1';
      btn.classList.toggle('liked', isLiked);

      if (backendOnline) {
        try {
          const d = await apiFetch(`/api/likes?slug=${encodeURIComponent(likeSlug)}`);
          if (countEl) countEl.textContent = d.count;
        } catch {}
      } else if (countEl) {
        countEl.textContent = localStorage.getItem(localCountKey) || (isLiked ? '1' : '0');
      }

      btn.addEventListener('click', async () => {
        const currentlyLiked = btn.classList.contains('liked');
        const delta = currentlyLiked ? -1 : 1;
        btn.classList.toggle('liked', !currentlyLiked);
        localStorage.setItem(localKey, currentlyLiked ? '0' : '1');

        if (backendOnline) {
          try {
            const d = await apiFetch('/api/likes', {
              method: 'POST',
              body: JSON.stringify({ slug: likeSlug, delta })
            });
            if (countEl) countEl.textContent = d.count;
            showToast(delta > 0 ? '谢谢你的喜欢 ❤️' : '已取消点赞');
            return;
          } catch {}
        }
        const cur = Number(countEl?.textContent || 0);
        const next = Math.max(0, cur + delta);
        if (countEl) countEl.textContent = String(next);
        localStorage.setItem(localCountKey, String(next));
        showToast(delta > 0 ? '已记录在本地浏览器 ❤️' : '已取消点赞');
      });
    });

    // Hydrate Native Comments / Guestbook
    const commentBox = document.getElementById('atelier-comments');
    if (commentBox) {
      const commentSlug = commentBox.dataset.slug || slug;
      const listEl = document.getElementById('comments-list');
      const formEl = document.getElementById('comment-form');
      const modeNote = document.getElementById('comments-mode-note');

      function renderComments(comments) {
        if (!listEl) return;
        if (!comments.length) {
          listEl.innerHTML = '<p style="color:var(--text-muted);font-size:14px;padding:12px 0">还没有留言，来做第一个留下脚印的人吧 ✨</p>';
          return;
        }
        listEl.innerHTML = '';
        comments.forEach((c) => {
          const item = document.createElement('div');
          item.className = 'comment-item';
          const initial = (c.author || '?').trim().slice(0, 1).toUpperCase();
          const hue = Number(c.avatar_hue) || 220;
          const timeStr = (c.created_at || '').slice(0, 16).replace('T', ' ');
          item.innerHTML = `
            <div class="comment-avatar" style="background:hsl(${hue}, 58%, 48%)"></div>
            <div style="flex:1;min-width:0">
              <div class="comment-head">
                <span class="comment-author"></span>
                <span class="comment-time"></span>
              </div>
              <div class="comment-body"></div>
            </div>
          `;
          item.querySelector('.comment-avatar').textContent = initial;
          const authorEl = item.querySelector('.comment-author');
          if (c.website) {
            const link = document.createElement('a');
            link.href = c.website;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = c.author;
            authorEl.appendChild(link);
          } else {
            authorEl.textContent = c.author;
          }
          if (c.is_author) {
            const ownerBadge = document.createElement('span');
            ownerBadge.className = 'badge badge-accent';
            ownerBadge.textContent = '博主';
            item.querySelector('.comment-head').insertBefore(ownerBadge, item.querySelector('.comment-time'));
          }
          item.querySelector('.comment-time').textContent = timeStr;
          item.querySelector('.comment-body').textContent = c.content;
          listEl.appendChild(item);
        });
      }

      if (backendOnline) {
        if (modeNote) modeNote.textContent = '已连接动态评论后端，留言将实时持久化保存。';
        try {
          const d = await apiFetch(`/api/comments?slug=${encodeURIComponent(commentSlug)}`);
          renderComments(d.comments || []);
        } catch {}
      } else {
        const localSaved = JSON.parse(localStorage.getItem(`comments:${commentSlug}`) || '[]');
        if (modeNote) {
          modeNote.textContent = '当前为静态预览模式（未连接后端服务器），留言将保存在本地浏览器；部署 Cloudflare Worker 或开启 Giscus 后即可全网同步。';
        }
        renderComments(localSaved);
      }

      if (formEl) {
        formEl.addEventListener('submit', async (e) => {
          e.preventDefault();
          const author = formEl.querySelector('[name="author"]').value.trim();
          const website = formEl.querySelector('[name="website"]').value.trim();
          const content = formEl.querySelector('[name="content"]').value.trim();
          if (!author || !content) {
            showToast('请填写昵称与留言内容');
            return;
          }
          if (backendOnline) {
            try {
              const d = await apiFetch('/api/comments', {
                method: 'POST',
                body: JSON.stringify({ slug: commentSlug, author, website, content })
              });
              if (d.ok) {
                formEl.reset();
                const refreshed = await apiFetch(`/api/comments?slug=${encodeURIComponent(commentSlug)}`);
                renderComments(refreshed.comments || []);
                showToast('留言发布成功 ✨');
                return;
              }
            } catch {
              showToast('发送失败，请稍后重试');
              return;
            }
          }
          const localKey = `comments:${commentSlug}`;
          const prev = JSON.parse(localStorage.getItem(localKey) || '[]');
          prev.unshift({
            id: Date.now(),
            author,
            website,
            content,
            avatar_hue: (author.charCodeAt(0) * 37) % 320,
            is_author: 0,
            created_at: new Date().toISOString()
          });
          localStorage.setItem(localKey, JSON.stringify(prev.slice(0, 50)));
          renderComments(prev);
          formEl.reset();
          showToast('已保存本地留言预览');
        });
      }
    }
  }

  initBackendFeatures();
})();
