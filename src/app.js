(function () {
  'use strict';

  var THEME_KEY = 'mathsmap-theme';
  var BASE = document.documentElement.hasAttribute('data-base')
    ? document.documentElement.dataset.base
    : '/MathsMap';
  var TYPE_LABELS = {
    single: '单选题',
    multiple: '多选题',
    blank: '填空题',
    solution: '解答题',
    proof: '证明题',
    truefalse: '判断题'
  };
  var TYPE_ORDER = ['single', 'multiple', 'blank', 'solution', 'proof', 'truefalse'];
  var TYPE_CLASS = {
    single: 'single',
    multiple: 'multiple',
    blank: 'blank',
    solution: 'solution',
    proof: 'proof',
    truefalse: 'truefalse'
  };
  var KATEX_DELIMITERS = [
    { left: '$$', right: '$$', display: true },
    { left: '$', right: '$', display: false },
    { left: '\\[', right: '\\]', display: true },
    { left: '\\(', right: '\\)', display: false }
  ];

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toArray(value) {
    if (Array.isArray(value)) {
      return value.map(function (item) { return String(item).trim(); }).filter(Boolean);
    }
    if (value == null || value === '') return [];
    return String(value)
      .split(/[,，、;；\n]+/)
      .map(function (item) { return item.trim(); })
      .filter(Boolean);
  }

  function typeLabel(type) {
    var key = String(type == null ? '' : type);
    return TYPE_LABELS[key] || key || '未分类';
  }

  function formatDifficulty(value) {
    var num = Number(value);
    if (!Number.isFinite(num) || num <= 0) {
      return '<span class="difficulty"><span class="difficulty-num">未标注</span></span>';
    }
    var level = Math.max(1, Math.min(5, Math.round(num)));
    var stars = '★'.repeat(level) + '☆'.repeat(5 - level);
    return '<span class="difficulty" aria-label="难度 ' + level + ' / 5">' +
      '<span class="difficulty-stars" aria-hidden="true">' + stars + '</span>' +
      '<span class="difficulty-num">' + level + '/5</span>' +
      '</span>';
  }

  function renderMathIn(root) {
    if (!root || typeof window.renderMathInElement !== 'function') return;
    try {
      window.renderMathInElement(root, {
        delimiters: KATEX_DELIMITERS,
        throwOnError: false,
        strict: false,
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option']
      });
    } catch (err) {
      console.warn('KaTeX 渲染失败：', err);
    }
  }

  /* ---------- 主题：localStorage + prefers-color-scheme + 手动切换 ---------- */

  function preferredTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) {}
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function resolvedTheme() {
    var attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    return preferredTheme();
  }

  function updateThemeButton() {
    var button = document.getElementById('theme-toggle');
    if (!button) return;
    var isDark = resolvedTheme() === 'dark';
    var label = button.querySelector('.theme-toggle-label');
    if (label) label.textContent = isDark ? '浅色模式' : '深色模式';
    button.setAttribute('aria-label', isDark ? '切换为浅色模式' : '切换为深色模式');
    button.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    button.title = isDark ? '切换为浅色模式' : '切换为深色模式';
  }

  function initTheme() {
    try {
      var saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') {
        document.documentElement.setAttribute('data-theme', saved);
      }
    } catch (e) {}
    updateThemeButton();

    var button = document.getElementById('theme-toggle');
    if (button) {
      button.addEventListener('click', function () {
        var next = resolvedTheme() === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        try {
          localStorage.setItem(THEME_KEY, next);
        } catch (e) {}
        updateThemeButton();
      });
    }

    if (window.matchMedia) {
      var media = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () {
        var saved = null;
        try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
        if (saved !== 'dark' && saved !== 'light') updateThemeButton();
      };
      if (typeof media.addEventListener === 'function') {
        media.addEventListener('change', onChange);
      } else if (typeof media.addListener === 'function') {
        media.addListener(onChange);
      }
    }
  }

  /* ---------- 打印：展开所有 details，打印完成后恢复原状 ---------- */

  function initPrint() {
    var printButton = document.getElementById('print-button');
    if (printButton) {
      printButton.addEventListener('click', function () {
        window.print();
      });
    }

    var previouslyOpen = [];
    window.addEventListener('beforeprint', function () {
      previouslyOpen = [];
      var folds = document.querySelectorAll('details');
      for (var i = 0; i < folds.length; i++) {
        previouslyOpen.push(folds[i].open ? true : false);
        folds[i].open = true;
      }
    });

    window.addEventListener('afterprint', function () {
      var folds = document.querySelectorAll('details');
      for (var i = 0; i < folds.length; i++) {
        if (i < previouslyOpen.length) folds[i].open = previouslyOpen[i];
      }
      previouslyOpen = [];
    });
  }

  /* ---------- 详情页：标签规范化、KaTeX、图片 lightbox ---------- */

  function normalizeTagContainer(container, fallback) {
    if (!container) return;
    var placeholder = container.textContent.trim();
    if (!placeholder || /^\{\{.*\}\}$/.test(placeholder)) {
      container.innerHTML = '<span class="tag-empty">' + escapeHtml(fallback) + '</span>';
      return;
    }
    if (container.querySelector('.tag')) return;
    var items = toArray(placeholder);
    container.innerHTML = items.length
      ? items.map(function (text) {
          return '<span class="tag tag--knowledge">' + escapeHtml(text) + '</span>';
        }).join('')
      : '<span class="tag-empty">' + escapeHtml(fallback) + '</span>';
  }

  function enhanceDifficultyMeta() {
    var items = document.querySelectorAll('.meta-item');
    for (var i = 0; i < items.length; i++) {
      var dt = items[i].querySelector('dt');
      var dd = items[i].querySelector('dd');
      if (!dt || !dd) continue;
      if (dt.textContent.trim() !== '难度') continue;
      var raw = dd.textContent.trim();
      if (/^[1-5]$/.test(raw)) {
        dd.innerHTML = formatDifficulty(raw);
      }
      break;
    }
  }

  function initLightbox(detailRoot) {
    if (!detailRoot) return;
    var overlay = null;
    var image = null;
    var caption = null;
    var closeButton = null;
    var lastFocused = null;

    function ensureOverlay() {
      if (overlay) return overlay;
      overlay = document.createElement('div');
      overlay.className = 'lightbox';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', '图片预览');
      overlay.hidden = true;

      closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.className = 'lightbox-close';
      closeButton.setAttribute('aria-label', '关闭图片预览');
      closeButton.textContent = '×';

      image = document.createElement('img');
      image.className = 'lightbox-image';
      image.alt = '';

      caption = document.createElement('p');
      caption.className = 'lightbox-caption';

      overlay.appendChild(closeButton);
      overlay.appendChild(image);
      overlay.appendChild(caption);
      document.body.appendChild(overlay);

      closeButton.addEventListener('click', close);
      overlay.addEventListener('click', function (event) {
        if (event.target === overlay) close();
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !overlay.hidden) close();
      });
      return overlay;
    }

    function open(img) {
      ensureOverlay();
      lastFocused = document.activeElement;
      image.src = img.currentSrc || img.src;
      image.alt = img.alt || '';
      caption.textContent = img.alt || img.getAttribute('title') || '';
      overlay.hidden = false;
      document.body.classList.add('lightbox-open');
      closeButton.focus();
    }

    function close() {
      if (!overlay || overlay.hidden) return;
      overlay.hidden = true;
      image.removeAttribute('src');
      document.body.classList.remove('lightbox-open');
      if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
    }

    detailRoot.addEventListener('click', function (event) {
      var img = event.target;
      if (!img || img.tagName !== 'IMG') return;
      if (!detailRoot.contains(img)) return;
      event.preventDefault();
      open(img);
    });
  }

  function initDetailPage() {
    var detail = document.getElementById('problem-detail');
    if (!detail) return;

    normalizeTagContainer(detail.querySelector('.knowledge-tags'), '暂无');
    var allTagLists = detail.querySelectorAll('.tag-list');
    for (var i = 0; i < allTagLists.length; i++) {
      if (!allTagLists[i].classList.contains('knowledge-tags')) {
        normalizeTagContainer(allTagLists[i], '暂无');
      }
    }
    enhanceDifficultyMeta();
    renderMathIn(detail);
    initLightbox(detail);
  }

  /* ---------- 列表页：fetch 索引、动态筛选、关键词搜索、卡片渲染 ---------- */

  function uniqueSorted(values, order, descending) {
    var list = [];
    var seen = Object.create(null);
    values.forEach(function (value) {
      var text = String(value == null ? '' : value).trim();
      if (!text || seen[text]) return;
      seen[text] = true;
      list.push(text);
    });
    if (order && order.length) {
      list.sort(function (a, b) {
        var ia = order.indexOf(a);
        var ib = order.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b, 'zh-Hans-CN');
      });
    } else if (descending) {
      list.sort(function (a, b) {
        var na = Number(a);
        var nb = Number(b);
        if (!Number.isNaN(na) && !Number.isNaN(nb)) return nb - na;
        return b.localeCompare(a, 'zh-Hans-CN');
      });
    } else {
      list.sort(function (a, b) {
        var na = Number(a);
        var nb = Number(b);
        if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
        return a.localeCompare(b, 'zh-Hans-CN');
      });
    }
    return list;
  }

  function fillSelect(select, values, allLabel) {
    if (!select) return;
    while (select.options.length > 1) select.remove(1);
    var fragment = document.createDocumentFragment();
    values.forEach(function (value) {
      var label = value;
      if (select.dataset.filter === 'type') label = typeLabel(value);
      if (select.dataset.filter === 'difficulty') label = '难度 ' + value + ' / 5';
      if (select.dataset.filter === 'year') label = value + ' 年';
      fragment.appendChild(new Option(label, value));
    });
    select.appendChild(fragment);
  }

  function populateFilters(problems) {
    var fields = {
      type: [],
      knowledge: [],
      difficulty: [],
      source: [],
      year: []
    };
    problems.forEach(function (p) {
      fields.type.push(String(p.type == null ? '' : p.type).trim());
      toArray(p.knowledge).forEach(function (item) { fields.knowledge.push(item); });
      fields.difficulty.push(String(p.difficulty == null ? '' : p.difficulty).trim());
      fields.source.push(String(p.source == null ? '' : p.source).trim());
      fields.year.push(String(p.year == null ? '' : p.year).trim());
    });

    fillSelect(document.getElementById('filter-type'), uniqueSorted(fields.type, TYPE_ORDER, false), '全部题型');
    fillSelect(document.getElementById('filter-knowledge'), uniqueSorted(fields.knowledge, null, false), '全部知识点');
    fillSelect(document.getElementById('filter-difficulty'), uniqueSorted(fields.difficulty, null, false), '全部难度');
    fillSelect(document.getElementById('filter-source'), uniqueSorted(fields.source, null, false), '全部来源');
    fillSelect(document.getElementById('filter-year'), uniqueSorted(fields.year, null, true), '全部年份');
  }

  function searchableText(p) {
    return [
      p.title,
      p.excerpt,
      p.id,
      p.type,
      typeLabel(p.type),
      p.source,
      p.year,
      toArray(p.tags).join(' '),
      toArray(p.knowledge).join(' ')
    ].join(' ').toLowerCase();
  }

  function renderCard(p) {
    var id = String(p.id == null ? '' : p.id);
    var href = BASE + '/problem/' + encodeURIComponent(id) + '.html';
    var type = String(p.type == null ? '' : p.type);
    var badgeClass = 'badge--' + (TYPE_CLASS[type] || 'default');
    var knowledge = toArray(p.knowledge);
    var source = String(p.source == null ? '' : p.source).trim();
    var year = String(p.year == null ? '' : p.year).trim();
    var excerpt = String(p.excerpt == null ? '' : p.excerpt).trim();

    var tagsHtml = knowledge.length
      ? knowledge.map(function (item) {
          return '<span class="tag tag--knowledge">' + escapeHtml(item) + '</span>';
        }).join('')
      : '<span class="tag-empty">未标注知识点</span>';

    var originHtml = '';
    if (source || year) {
      originHtml = '<span class="card-origin">' +
        (source ? '<span class="origin-source">' + escapeHtml(source) + '</span>' : '') +
        (source && year ? '<span class="meta-dot" aria-hidden="true">·</span>' : '') +
        (year ? '<span class="origin-year">' + escapeHtml(year) + '</span>' : '') +
        '</span>';
    }

    return '<a class="problem-card" href="' + escapeHtml(href) + '">' +
      '<div class="card-top">' +
        '<span class="badge ' + badgeClass + '">' + escapeHtml(typeLabel(type)) + '</span>' +
        formatDifficulty(p.difficulty) +
      '</div>' +
      '<h2 class="card-title">' + escapeHtml(p.title || id) + '</h2>' +
      '<p class="card-excerpt">' + escapeHtml(excerpt || '暂无摘要') + '</p>' +
      '<div class="card-tags">' + tagsHtml + '</div>' +
      '<div class="card-bottom">' +
        originHtml +
        '<span class="card-id">' + escapeHtml(id) + '</span>' +
      '</div>' +
      '</a>';
  }

  function initListPage() {
    var listEl = document.getElementById('problem-list');
    if (!listEl) return;

    var countEl = document.getElementById('result-count');
    var searchEl = document.getElementById('search-input');
    var resetEl = document.getElementById('reset-filters');
    var emptyEl = document.getElementById('empty-state');
    var errorEl = document.getElementById('error-state');
    var selectIds = ['filter-type', 'filter-knowledge', 'filter-difficulty', 'filter-source', 'filter-year'];
    var selects = selectIds.map(function (id) { return document.getElementById(id); }).filter(Boolean);

    var problems = [];

    function applyFilters() {
      var tokens = (searchEl ? searchEl.value : '').trim().toLowerCase().split(/\s+/).filter(Boolean);
      var chosen = {};
      selects.forEach(function (select) {
        chosen[select.dataset.filter] = select.value;
      });

      var filtered = problems.filter(function (p) {
        if (chosen.type && String(p.type || '') !== chosen.type) return false;
        if (chosen.difficulty && String(p.difficulty || '') !== chosen.difficulty) return false;
        if (chosen.source && String(p.source || '') !== chosen.source) return false;
        if (chosen.year && String(p.year || '') !== chosen.year) return false;
        if (chosen.knowledge && toArray(p.knowledge).indexOf(chosen.knowledge) === -1) return false;
        if (tokens.length) {
          var haystack = searchableText(p);
          for (var i = 0; i < tokens.length; i++) {
            if (haystack.indexOf(tokens[i]) === -1) return false;
          }
        }
        return true;
      });

      var hasCondition = tokens.length > 0 || selects.some(function (select) { return Boolean(select.value); });
      if (countEl) {
        if (problems.length === 0) {
          countEl.textContent = '题库中暂无题目';
        } else if (hasCondition) {
          countEl.textContent = '共 ' + problems.length + ' 道题，当前筛选出 ' + filtered.length + ' 道';
        } else {
          countEl.textContent = '共 ' + problems.length + ' 道题';
        }
      }

      listEl.innerHTML = filtered.map(renderCard).join('');
      renderMathIn(listEl);
      if (emptyEl) emptyEl.hidden = filtered.length !== 0;
    }

    function resetFilters() {
      if (searchEl) searchEl.value = '';
      selects.forEach(function (select) { select.value = ''; });
      applyFilters();
    }

    if (searchEl) {
      var timer = null;
      searchEl.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(applyFilters, 120);
      });
    }
    selects.forEach(function (select) {
      select.addEventListener('change', applyFilters);
    });
    if (resetEl) resetEl.addEventListener('click', resetFilters);

    fetch(BASE + '/search-index.json')
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (data) {
        problems = Array.isArray(data) ? data : (Array.isArray(data.problems) ? data.problems : []);
        if (errorEl) errorEl.hidden = true;
        populateFilters(problems);
        applyFilters();
      })
      .catch(function (err) {
        console.error('加载 search-index.json 失败：', err);
        if (countEl) countEl.textContent = '加载失败';
        if (listEl) listEl.innerHTML = '';
        if (emptyEl) emptyEl.hidden = true;
        if (errorEl) errorEl.hidden = false;
      });
  }

  /* ---------- 入口 ---------- */

  function boot() {
    initTheme();
    initPrint();
    initListPage();
    initDetailPage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
