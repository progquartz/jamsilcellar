// CellarNote Soft Porcelain Interactive Layer (Production)
// Features:
//   1. Multi-Aroma Pastel Glow + Pointer Porcelain Sheen + 5/6-Axis Light Glass Radar
//   2. Clickable Aroma Tag Drill-down (click any aroma chip -> instant filter)
//   3. Gallery <-> Compact Index List Density Switcher
//   4. Quick Budget Range Chips with live item counts (cached & synced with #budget)
//   5. Quick Memory Peek popover on "내 기록" badge (uses live user notes)
//   6. Sliding segmented tab indicator, '/' search focus & live highlight, active filter chips,
//      stagger entrance, tactile wish/compare spring + sidebar pulse, detail ←/→ keyboard nav.

(function initSoftPorcelainInteractive() {
  const VIEW_MODE_KEY = 'cellarnote-view-mode-v1';

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightElementText(el, tokens) {
    if (!el) return;
    if (!el.dataset.spRawText) {
      el.dataset.spRawText = el.textContent || '';
    }
    const raw = el.dataset.spRawText;
    if (!tokens.length) {
      if (el.innerHTML !== raw) el.textContent = raw;
      return;
    }
    const pattern = new RegExp('(' + tokens.map(escapeRegExp).join('|') + ')', 'gi');
    const parts = raw.split(pattern);
    if (parts.length <= 1) {
      el.textContent = raw;
      return;
    }
    const frag = document.createDocumentFragment();
    parts.forEach((part, idx) => {
      if (!part) return;
      if (idx % 2 === 1) {
        const mark = document.createElement('mark');
        mark.className = 'sp-hl';
        mark.textContent = part;
        frag.appendChild(mark);
      } else {
        frag.appendChild(document.createTextNode(part));
      }
    });
    el.textContent = '';
    el.appendChild(frag);
  }

  function getLatestNoteForId(itemId) {
    const entries =
      window.__CELLAR_GET_NOTES__?.() ||
      window.__MOCK_CELLAR__?.getEntries?.() ||
      [];
    if (!entries.length) return null;
    let latest = null;
    let latestKey = '';
    const target = String(itemId);
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (String(e.wine) !== target) continue;
      const k = String(e.updatedAt || e.date || '');
      if (!latest || k >= latestKey) {
        latest = e;
        latestKey = k;
      }
    }
    return latest;
  }

  const budgetCountCache = new Map();
  function computeBudgetCounts() {
    const stockVal = document.getElementById('stock')?.value ?? 'in';
    if (budgetCountCache.has(stockVal)) return budgetCountCache.get(stockVal);

    const catalogs = [window.CATALOG || [], window.LIQUOR_CATALOG || []];
    const prices = window.PRICES || {};
    const stock = window.STOCK || {};
    const counts = { '': 0, '0-20000': 0, '20000-30000': 0, '30000-50000': 0, '50000-100000': 0, '100000-': 0 };

    for (let c = 0; c < catalogs.length; c++) {
      const arr = catalogs[c];
      for (let i = 0; i < arr.length; i++) {
        const item = arr[i];
        const st = stock[item.id]?.[0] || 'unknown';
        if (stockVal === 'in' && st !== 'in') continue;
        if (stockVal === 'out' && st !== 'out') continue;
        if (stockVal === 'unknown' && st !== 'unknown') continue;

        const pEntry = prices[item.id];
        const price = Number((pEntry && pEntry[0] > 0 ? pEntry[0] : item.price) || 0);
        counts['']++;
        if (price > 0 && price <= 20000) counts['0-20000']++;
        else if (price > 20000 && price <= 30000) counts['20000-30000']++;
        else if (price > 30000 && price <= 50000) counts['30000-50000']++;
        else if (price > 50000 && price <= 100000) counts['50000-100000']++;
        else if (price > 100000) counts['100000-']++;
      }
    }
    budgetCountCache.set(stockVal, counts);
    return counts;
  }

  function mount() {
    const header = document.querySelector('header');
    const sourceTabs = document.getElementById('sourceTabs');
    const filtersEl = document.querySelector('.filters');
    const searchInput = document.getElementById('search');
    const typeSelect = document.getElementById('type');
    const stockSelect = document.getElementById('stock');
    const budgetSelect = document.getElementById('budget');
    const sortSelect = document.getElementById('sort');
    const saleBtn = document.getElementById('saleOnly');
    const listControls = document.querySelector('.list-controls');
    const grid = document.getElementById('grid');
    const detailDialog = document.getElementById('detail');

    const dispatchInput = el => {
      if (!el) return;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };

    // 0. Subtle header elevation on scroll
    const onScroll = () => {
      header?.classList.toggle('sp-scrolled', window.scrollY > 8);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // 1. Sliding Tab Indicator (#sourceTabs)
    let tabSlider = null;
    const syncTabSlider = () => {
      if (!sourceTabs || !tabSlider) return;
      const active = sourceTabs.querySelector('button.active');
      if (!active || active.offsetWidth === 0) {
        tabSlider.style.opacity = '0';
        return;
      }
      tabSlider.style.opacity = '1';
      tabSlider.style.width = `${active.offsetWidth}px`;
      tabSlider.style.transform = `translateX(${active.offsetLeft}px)`;
    };

    if (sourceTabs) {
      tabSlider = document.createElement('div');
      tabSlider.className = 'sp-tab-slider';
      tabSlider.setAttribute('aria-hidden', 'true');
      sourceTabs.prepend(tabSlider);

      const tabObserver = new MutationObserver(() => requestAnimationFrame(syncTabSlider));
      tabObserver.observe(sourceTabs, { attributes: true, subtree: true, attributeFilter: ['class', 'hidden'] });
      window.addEventListener('resize', syncTabSlider);
      requestAnimationFrame(syncTabSlider);
    }

    // 2. Expandable Search & '/' Shortcut
    const syncSearchState = () => {
      if (!filtersEl || !searchInput) return;
      filtersEl.classList.toggle('has-query', searchInput.value.trim().length > 0);
    };
    if (searchInput) {
      searchInput.addEventListener('focus', () => filtersEl?.classList.add('is-searching'));
      searchInput.addEventListener('blur', () => {
        filtersEl?.classList.remove('is-searching');
        syncSearchState();
      });
      searchInput.addEventListener('input', syncSearchState);
      syncSearchState();
    }

    // 3. Quick Budget Range Chips with Live Counts
    const budgetBar = document.createElement('div');
    budgetBar.className = 'sp-budget-bar';
    budgetBar.setAttribute('aria-label', '예산 빠른 선택');

    const BUDGET_OPTIONS = [
      { value: '', label: '전체' },
      { value: '0-20000', label: '~2만' },
      { value: '20000-30000', label: '2~3만' },
      { value: '30000-50000', label: '3~5만' },
      { value: '50000-100000', label: '5~10만' },
      { value: '100000-', label: '10만+' },
    ];

    const renderBudgetBar = () => {
      const counts = computeBudgetCounts();
      const cur = budgetSelect?.value || '';
      budgetBar.innerHTML = `<span class="sp-budget-label">빠른 예산</span>`;
      BUDGET_OPTIONS.forEach(opt => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sp-budget-chip' + (cur === opt.value ? ' is-active' : '');
        btn.setAttribute('aria-pressed', cur === opt.value ? 'true' : 'false');
        const cntText = Number(counts[opt.value] || 0).toLocaleString('ko-KR');
        btn.innerHTML = `<span>${opt.label}</span><span class="sp-budget-cnt">${cntText}</span>`;
        btn.addEventListener('click', () => {
          if (!budgetSelect) return;
          budgetSelect.value = opt.value;
          dispatchInput(budgetSelect, 'change');
          renderBudgetBar();
        });
        budgetBar.appendChild(btn);
      });
    };

    if (filtersEl && filtersEl.parentNode) {
      filtersEl.parentNode.insertBefore(budgetBar, filtersEl.nextSibling);
      renderBudgetBar();
    }

    // 4. Active Filter Pills Bar
    const filterBar = document.createElement('div');
    filterBar.className = 'sp-active-filters';
    filterBar.hidden = true;
    filterBar.setAttribute('aria-label', '적용된 필터');
    if (budgetBar.parentNode) {
      budgetBar.parentNode.insertBefore(filterBar, budgetBar.nextSibling);
    }

    const renderActiveFilters = () => {
      const chips = [];
      const q = searchInput?.value.trim() || '';
      if (q) {
        chips.push({
          label: '검색',
          value: q,
          clear: () => { searchInput.value = ''; dispatchInput(searchInput, 'input'); syncSearchState(); },
        });
      }
      if (typeSelect && typeSelect.value) {
        const text = typeSelect.options[typeSelect.selectedIndex]?.text || typeSelect.value;
        chips.push({
          label: '종류',
          value: text,
          clear: () => { typeSelect.value = ''; dispatchInput(typeSelect); },
        });
      }
      if (stockSelect && stockSelect.value !== 'in') {
        const text = stockSelect.options[stockSelect.selectedIndex]?.text || stockSelect.value;
        chips.push({
          label: '재고',
          value: text,
          clear: () => { stockSelect.value = 'in'; dispatchInput(stockSelect); },
        });
      }
      if (budgetSelect && budgetSelect.value) {
        const text = budgetSelect.options[budgetSelect.selectedIndex]?.text || budgetSelect.value;
        chips.push({
          label: '예산',
          value: text,
          clear: () => { budgetSelect.value = ''; dispatchInput(budgetSelect); },
        });
      }
      if (sortSelect && sortSelect.value !== 'recommend') {
        const text = sortSelect.options[sortSelect.selectedIndex]?.text || sortSelect.value;
        chips.push({
          label: '정렬',
          value: text,
          clear: () => { sortSelect.value = 'recommend'; dispatchInput(sortSelect); },
        });
      }
      if (saleBtn && saleBtn.getAttribute('aria-pressed') === 'true') {
        chips.push({
          label: '할인',
          value: '할인 중만',
          clear: () => saleBtn.click(),
        });
      }

      if (!chips.length) {
        filterBar.hidden = true;
        filterBar.innerHTML = '';
        return;
      }

      filterBar.hidden = false;
      filterBar.innerHTML = '';
      chips.forEach(c => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sp-filter-chip';
        btn.innerHTML = `<span>${escapeHtml(c.label)}</span> <b>${escapeHtml(c.value)}</b> <span class="sp-x" aria-hidden="true">×</span>`;
        btn.addEventListener('click', c.clear);
        filterBar.appendChild(btn);
      });

      if (chips.length >= 2) {
        const clearAll = document.createElement('button');
        clearAll.type = 'button';
        clearAll.className = 'sp-filter-clear';
        clearAll.textContent = '전체 초기화';
        clearAll.addEventListener('click', () => chips.forEach(c => c.clear()));
        filterBar.appendChild(clearAll);
      }
    };

    const onFilterChange = () => {
      renderActiveFilters();
      renderBudgetBar();
    };
    [typeSelect, stockSelect, budgetSelect, sortSelect].forEach(el => el?.addEventListener('change', onFilterChange));
    searchInput?.addEventListener('input', renderActiveFilters);
    saleBtn?.addEventListener('click', () => setTimeout(renderActiveFilters, 20));
    renderActiveFilters();

    // 5. Gallery <-> Compact Index List Density Switcher
    let viewToggle = null;
    const applyViewMode = mode => {
      const isList = mode === 'list';
      grid?.classList.toggle('sp-list-view', isList);
      try { window.localStorage.setItem(VIEW_MODE_KEY, isList ? 'list' : 'gallery'); } catch {}
      viewToggle?.querySelectorAll('.sp-view-btn').forEach(btn => {
        const active = btn.dataset.view === (isList ? 'list' : 'gallery');
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };

    if (listControls) {
      viewToggle = document.createElement('div');
      viewToggle.className = 'sp-view-toggle';
      viewToggle.setAttribute('role', 'group');
      viewToggle.setAttribute('aria-label', '보기 방식');
      viewToggle.innerHTML = `
        <button type="button" class="sp-view-btn is-active" data-view="gallery" aria-pressed="true" title="갤러리 카드 보기">⊞ 갤러리</button>
        <button type="button" class="sp-view-btn" data-view="list" aria-pressed="false" title="컴팩트 리스트 보기">≡ 리스트</button>
      `;
      viewToggle.querySelectorAll('.sp-view-btn').forEach(btn => {
        btn.addEventListener('click', () => applyViewMode(btn.dataset.view));
      });
      listControls.prepend(viewToggle);

      let savedView = 'gallery';
      try { savedView = window.localStorage.getItem(VIEW_MODE_KEY) || 'gallery'; } catch {}
      applyViewMode(savedView);
    }

    // 6. Card Enhancements: Multi-Aroma Pastel Glow, Memory Peek, Stagger, Highlight
    let gridFrame = 0;
    const enhanceGrid = () => {
      if (!grid) return;
      const cards = [...grid.querySelectorAll('.card')];
      const q = (searchInput?.value || '').trim();
      const tokens = q ? q.split(/\s+/).filter(t => t.length >= 1) : [];

      cards.forEach((card, i) => {
        const itemId = card.querySelector('[data-wish-toggle]')?.dataset.wishToggle || '';

        if (!card.dataset.spGlow) {
          const dots = [...card.querySelectorAll('.card-aroma-chip i')];
          const c1 = dots[0] ? getComputedStyle(dots[0]).backgroundColor : '';
          const c2 = dots[1] ? getComputedStyle(dots[1]).backgroundColor : c1;
          card.style.setProperty('--aroma-1', c1 || '#cbd5e1');
          card.style.setProperty('--aroma-2', c2 || c1 || '#e2e8f0');
          card.dataset.spGlow = '1';
        }

        card.querySelectorAll('.card-aroma-chip').forEach(chip => {
          if (!chip.title) chip.title = '클릭해서 이 향으로 바로 검색';
        });

        const myNoteBadge = card.querySelector('.card-my-note');
        if (myNoteBadge && !myNoteBadge.querySelector('.sp-memory-pop')) {
          const note = getLatestNoteForId(itemId);
          if (note) {
            const pop = document.createElement('div');
            pop.className = 'sp-memory-pop';
            pop.innerHTML = `
              <div class="sp-memory-head">
                <span class="sp-memory-stars">★ ${escapeHtml(note.stars || '-')}</span>
                <span class="sp-memory-date">${escapeHtml(note.date || '')}</span>
              </div>
              <p class="sp-memory-memo">${escapeHtml(note.memo || note.aromas || '기록된 메모가 없습니다.')}</p>
            `;
            myNoteBadge.appendChild(pop);
          }
        }

        if (!card.dataset.spAnimated) {
          card.dataset.spAnimated = '1';
          card.style.setProperty('--stagger', String(Math.min(i, 15)));
          card.classList.add('sp-enter');
        }

        highlightElementText(card.querySelector('.body b'), tokens);
        highlightElementText(card.querySelector('.body > small'), tokens);
      });
    };

    const scheduleEnhance = () => {
      if (gridFrame) cancelAnimationFrame(gridFrame);
      gridFrame = requestAnimationFrame(() => {
        gridFrame = 0;
        enhanceGrid();
        renderActiveFilters();
      });
    };

    if (grid) {
      const gridObserver = new MutationObserver(scheduleEnhance);
      gridObserver.observe(grid, { childList: true });
      enhanceGrid();

      grid.addEventListener('pointermove', e => {
        const photo = e.target.closest?.('.card .photo');
        if (!photo) return;
        const rect = photo.getBoundingClientRect();
        photo.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
        photo.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
      }, { passive: true });
    }

    // 7. Click Handling: Aroma Tag Drill-down + Wish/Compare Spring + Card Index
    let activeCardIndex = -1;
    const pulseSidebarWish = () => {
      const wishItem = [...document.querySelectorAll('#sidebar .sb-item')].find(el =>
        (el.textContent || '').includes('찜한 술')
      );
      if (!wishItem) return;
      wishItem.classList.remove('sp-pulse');
      void wishItem.offsetWidth;
      wishItem.classList.add('sp-pulse');
      setTimeout(() => wishItem.classList.remove('sp-pulse'), 520);
    };

    grid?.addEventListener('click', e => {
      const aromaChip = e.target.closest('.card-aroma-chip');
      if (aromaChip && searchInput) {
        e.preventDefault();
        e.stopPropagation();
        const aroma = (aromaChip.textContent || '').trim();
        if (aroma) {
          searchInput.value = aroma;
          dispatchInput(searchInput, 'input');
          syncSearchState();
          renderActiveFilters();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      const wishBtn = e.target.closest('.card-wish-btn');
      if (wishBtn) {
        wishBtn.classList.remove('sp-pop');
        void wishBtn.offsetWidth;
        wishBtn.classList.add('sp-pop');
        setTimeout(pulseSidebarWish, 30);
        return;
      }

      const cmpBtn = e.target.closest('.card-cmp-btn');
      if (cmpBtn) {
        cmpBtn.classList.remove('sp-pop');
        void cmpBtn.offsetWidth;
        cmpBtn.classList.add('sp-pop');
        return;
      }

      const card = e.target.closest('.card');
      if (card && grid) {
        const cards = [...grid.querySelectorAll('.card')];
        activeCardIndex = cards.indexOf(card);
        setTimeout(syncDetailNav, 30);
      }
    }, true);

    // 8. Detail Modal Continuous Prev / Next Navigation (← / →)
    let detailNav = null;
    let prevBtn = null;
    let nextBtn = null;
    let posLabel = null;

    const getCards = () => (grid ? [...grid.querySelectorAll('.card')] : []);

    const syncDetailNav = () => {
      if (!detailNav) return;
      const cards = getCards();
      if (!cards.length || activeCardIndex < 0 || activeCardIndex >= cards.length) {
        detailNav.hidden = true;
        return;
      }
      detailNav.hidden = false;
      posLabel.textContent = `${activeCardIndex + 1} / ${cards.length}`;
      prevBtn.disabled = activeCardIndex <= 0;
      nextBtn.disabled = activeCardIndex >= cards.length - 1;
    };

    const stepDetail = delta => {
      const cards = getCards();
      if (!cards.length) return;
      const nextIdx = activeCardIndex + delta;
      if (nextIdx < 0 || nextIdx >= cards.length) return;
      activeCardIndex = nextIdx;
      cards[nextIdx].click();
      syncDetailNav();
    };

    if (detailDialog) {
      const head = detailDialog.querySelector('.detail-dialog-head');
      const closeBtn = head?.querySelector('.close');
      if (head && closeBtn) {
        detailNav = document.createElement('div');
        detailNav.className = 'sp-detail-nav';
        detailNav.hidden = true;
        detailNav.innerHTML = `
          <button type="button" class="sp-nav-prev" title="이전 술 (←)">← 이전</button>
          <span class="sp-detail-pos">1 / 1</span>
          <button type="button" class="sp-nav-next" title="다음 술 (→)">다음 →</button>
        `;
        head.insertBefore(detailNav, closeBtn);
        prevBtn = detailNav.querySelector('.sp-nav-prev');
        nextBtn = detailNav.querySelector('.sp-nav-next');
        posLabel = detailNav.querySelector('.sp-detail-pos');
        prevBtn.addEventListener('click', () => stepDetail(-1));
        nextBtn.addEventListener('click', () => stepDetail(1));
      }
    }

    // Global Keyboard Navigation ('/', 'Escape', 'ArrowLeft', 'ArrowRight')
    window.addEventListener('keydown', e => {
      const tag = (e.target?.tagName || '').toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;

      if (e.key === '/' && !inInput && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        searchInput?.focus();
        searchInput?.select();
        return;
      }

      if (e.key === 'Escape' && document.activeElement === searchInput) {
        if (searchInput.value) {
          searchInput.value = '';
          dispatchInput(searchInput, 'input');
          syncSearchState();
        } else {
          searchInput.blur();
        }
        return;
      }

      if (detailDialog?.open && !inInput) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepDetail(-1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepDetail(1);
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
