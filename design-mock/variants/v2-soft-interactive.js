// V2.5 Soft Porcelain Interactive Engine (Full Suite)
// Non-invasive, fully reversible interaction layer mounted via Design Lab hooks.
// Includes:
//   1. Aroma-Color Ambient Tint + Pointer Porcelain Sheen (replaces drink-type guessing)
//   2. Clickable Aroma Tag Drill-down (click any aroma chip on card -> instant filter)
//   3. Instant Palate Peek (ultra-slim 3-axis taste spectrum bars sliding up on hover)
//   4. Gallery <-> Compact Index List Density Switcher
//   5. Quick Budget Range Chips with live item counts (synced with #budget)
//   6. Quick Memory Peek popover on "내 기록" badge (hover -> rating + memo)
//   + Sliding tab indicator, '/' search focus & live highlight, active filter chips,
//     stagger entrance, tactile wish/compare spring + sidebar pulse, detail ←/→ nav.

(function registerSoftPorcelainHook() {
  window.DESIGN_VARIANT_HOOKS = window.DESIGN_VARIANT_HOOKS || {};

  const VIEW_MODE_KEY = 'sp_view_mode_v1';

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

  // Extract top 3 real taste axes for a given product ID from window.TASTE / window.FLAVOR_INDEX
  function getPalateBarsForId(itemId) {
    if (!itemId) return null;
    const id = String(itemId);

    // 1. Official wine taste data (s=당도, a=산도, t=타닌, b=바디)
    const wineCode = id.startsWith('official-') ? id.slice('official-'.length) : null;
    const rawTaste = wineCode && window.TASTE ? window.TASTE[wineCode] : null;
    if (rawTaste) {
      const s = Array.isArray(rawTaste) ? rawTaste[0] : rawTaste.s;
      const a = Array.isArray(rawTaste) ? rawTaste[1] : rawTaste.a;
      const t = Array.isArray(rawTaste) ? rawTaste[2] : rawTaste.t;
      const b = Array.isArray(rawTaste) ? rawTaste[3] : rawTaste.b;
      const bars = [];
      if (b > 0) bars.push({ label: '바디', val: Math.min(5, Number(b)) });
      if (a > 0) bars.push({ label: '산도', val: Math.min(5, Number(a)) });
      if (t > 0) bars.push({ label: '타닌', val: Math.min(5, Number(t)) });
      if (s > 0 && bars.length < 3) bars.push({ label: '당도', val: Math.min(5, Number(s)) });
      if (bars.length >= 2) return bars.slice(0, 3);
    }

    // 2. Fallback to FLAVOR_INDEX axes (covers wines, whiskies, spirits, sake)
    const fi = window.FLAVOR_INDEX;
    const entry = fi?.items?.[id];
    if (entry && Array.isArray(entry.axes) && entry.axes.length) {
      const prof = entry.p || 'wine';
      const labels = fi?.meta?.[prof]?.axes || ['당도', '산도', '타닌', '바디', '여운'];
      const pairs = entry.axes
        .map((v, i) => ({ label: (labels[i] || '').replace(/·.*/, ''), val: Number(v) || 0 }))
        .filter(x => x.label && x.val > 0);
      if (pairs.length >= 2) {
        return pairs.slice(0, 3).map(x => ({ label: x.label, val: Math.min(5, x.val) }));
      }
    }
    return null;
  }

  // Get latest tasting note for a given product ID from Mock store
  function getLatestNoteForId(itemId) {
    const entries = window.__MOCK_CELLAR__?.getEntries?.() || [];
    const matched = entries.filter(e => String(e.wine) === String(itemId));
    if (!matched.length) return null;
    matched.sort((a, b) => String(b.updatedAt || b.date || '').localeCompare(String(a.updatedAt || a.date || '')));
    return matched[0];
  }

  // Compute live budget counts from dataset
  function computeBudgetCounts() {
    const all = [...(window.CATALOG || []), ...(window.LIQUOR_CATALOG || [])];
    const prices = window.PRICES || {};
    const stock = window.STOCK || {};
    const onlyInStock = document.getElementById('stock')?.value === 'in';
    const counts = { '': 0, '20000': 0, '30000': 0, '50000': 0 };

    for (const item of all) {
      if (onlyInStock) {
        const st = stock[item.id]?.[0];
        if (st !== 'in') continue;
      }
      const pEntry = prices[item.id];
      const price = Number((pEntry && pEntry[0] > 0 ? pEntry[0] : item.price) || 0);
      counts['']++;
      if (price > 0 && price <= 20000) counts['20000']++;
      if (price > 0 && price <= 30000) counts['30000']++;
      if (price > 0 && price <= 50000) counts['50000']++;
    }
    return counts;
  }

  window.DESIGN_VARIANT_HOOKS.v2SoftPorcelain = function mount() {
    const cleanups = [];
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

    const dispatchInput = (el, evt = 'change') => {
      if (!el) return;
      el.dispatchEvent(new Event(evt, { bubbles: true }));
    };

    // ─── 0. Subtle header elevation on scroll ───
    const onScroll = () => {
      header?.classList.toggle('sp-scrolled', window.scrollY > 8);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    cleanups.push(() => {
      window.removeEventListener('scroll', onScroll);
      header?.classList.remove('sp-scrolled');
    });

    // ─── 1. Sliding Tab Indicator (#sourceTabs) ───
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

      cleanups.push(() => {
        tabObserver.disconnect();
        window.removeEventListener('resize', syncTabSlider);
        tabSlider?.remove();
      });
    }

    // ─── 2. Expandable Search & '/' Shortcut ───
    const syncSearchState = () => {
      if (!filtersEl || !searchInput) return;
      filtersEl.classList.toggle('has-query', searchInput.value.trim().length > 0);
    };
    const onSearchFocus = () => filtersEl?.classList.add('is-searching');
    const onSearchBlur = () => {
      filtersEl?.classList.remove('is-searching');
      syncSearchState();
    };
    if (searchInput) {
      searchInput.addEventListener('focus', onSearchFocus);
      searchInput.addEventListener('blur', onSearchBlur);
      searchInput.addEventListener('input', syncSearchState);
      syncSearchState();
      cleanups.push(() => {
        searchInput.removeEventListener('focus', onSearchFocus);
        searchInput.removeEventListener('blur', onSearchBlur);
        searchInput.removeEventListener('input', syncSearchState);
        filtersEl?.classList.remove('is-searching', 'has-query');
      });
    }

    // ─── 3. Quick Budget Range Chips with Live Counts (Interaction ⑤) ───
    const budgetBar = document.createElement('div');
    budgetBar.className = 'sp-budget-bar';
    budgetBar.setAttribute('aria-label', '예산 빠른 선택');

    const BUDGET_OPTIONS = [
      { value: '', label: '전체' },
      { value: '20000', label: '~2만 원' },
      { value: '30000', label: '~3만 원' },
      { value: '50000', label: '~5만 원' },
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
        btn.innerHTML = `<span>${opt.label}</span><span class="sp-budget-cnt">${counts[opt.value] ?? 0}</span>`;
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
      cleanups.push(() => budgetBar.remove());
    }

    // ─── 4. Active Filter Pills Bar ───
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
    const filterInputs = [typeSelect, stockSelect, budgetSelect, sortSelect];
    filterInputs.forEach(el => el?.addEventListener('change', onFilterChange));
    searchInput?.addEventListener('input', renderActiveFilters);
    saleBtn?.addEventListener('click', () => setTimeout(renderActiveFilters, 20));
    renderActiveFilters();

    cleanups.push(() => {
      filterInputs.forEach(el => el?.removeEventListener('change', onFilterChange));
      searchInput?.removeEventListener('input', renderActiveFilters);
      filterBar.remove();
    });

    // ─── 5. Gallery <-> Compact Index List Density Switcher (Interaction ④) ───
    let viewToggle = null;
    const applyViewMode = mode => {
      const isList = mode === 'list';
      grid?.classList.toggle('sp-list-view', isList);
      try { window.sessionStorage.setItem(VIEW_MODE_KEY, isList ? 'list' : 'gallery'); } catch {}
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

      const savedView = window.sessionStorage.getItem(VIEW_MODE_KEY) || 'gallery';
      applyViewMode(savedView);

      cleanups.push(() => {
        grid?.classList.remove('sp-list-view');
        viewToggle?.remove();
      });
    }

    // ─── 6. Card Enhancements: Aroma Glow, Palate Peek, Memory Peek, Stagger, Highlight ───
    let gridFrame = 0;
    const enhanceGrid = () => {
      if (!grid) return;
      const cards = [...grid.querySelectorAll('.card')];
      const q = (searchInput?.value || '').trim();
      const tokens = q ? q.split(/\s+/).filter(t => t.length >= 1) : [];

      cards.forEach((card, i) => {
        const itemId = card.querySelector('[data-wish-toggle]')?.dataset.wishToggle || '';

        // ① Multi-Aroma Pastel Glow (from up to 2 real aroma dot colors on the card)
        if (!card.dataset.spGlow) {
          const dots = [...card.querySelectorAll('.card-aroma-chip i')];
          const c1 = dots[0] ? getComputedStyle(dots[0]).backgroundColor : '';
          const c2 = dots[1] ? getComputedStyle(dots[1]).backgroundColor : c1;
          card.style.setProperty('--aroma-1', c1 || '#cbd5e1');
          card.style.setProperty('--aroma-2', c2 || c1 || '#e2e8f0');
          card.dataset.spGlow = '1';
        }

        // ② Make aroma chips clearly interactive for Tag Drill-down
        card.querySelectorAll('.card-aroma-chip').forEach(chip => {
          if (!chip.title) chip.title = '클릭해서 이 향으로 바로 검색';
        });

        // ⑥ Quick Memory Peek Popover on "내 기록" badge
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

        // Stagger entrance
        if (!card.dataset.spAnimated) {
          card.dataset.spAnimated = '1';
          card.style.setProperty('--stagger', String(Math.min(i, 15)));
          card.classList.add('sp-enter');
        }

        // Live search highlight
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

      // Pointer Porcelain Sheen coordinate tracker
      const onPointerMove = e => {
        const photo = e.target.closest?.('.card .photo');
        if (!photo) return;
        const rect = photo.getBoundingClientRect();
        photo.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
        photo.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
      };
      grid.addEventListener('pointermove', onPointerMove, { passive: true });

      cleanups.push(() => {
        gridObserver.disconnect();
        grid.removeEventListener('pointermove', onPointerMove);
        if (gridFrame) cancelAnimationFrame(gridFrame);
        grid.querySelectorAll('.card').forEach(card => {
          delete card.dataset.spGlow;
          delete card.dataset.spPalate;
          delete card.dataset.spAnimated;
          card.classList.remove('sp-enter', 'has-palate');
          card.style.removeProperty('--stagger');
          card.style.removeProperty('--aroma-1');
          card.style.removeProperty('--aroma-2');
          card.querySelectorAll('.sp-palate-peek, .sp-memory-pop').forEach(el => el.remove());
          highlightElementText(card.querySelector('.body b'), []);
          highlightElementText(card.querySelector('.body > small'), []);
        });
      });
    }

    // ─── 7. Click Handling: Aroma Tag Drill-down + Wish/Compare Spring + Card Index ───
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

    const onGridClick = e => {
      // ② Aroma chip click -> instant search filter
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
    };

    grid?.addEventListener('click', onGridClick, true);
    cleanups.push(() => grid?.removeEventListener('click', onGridClick, true));

    // ─── 8. Detail Modal Continuous Prev / Next Navigation (← / →) ───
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

        cleanups.push(() => detailNav?.remove());
      }
    }

    // Global Keyboard Navigation ('/', 'Escape', 'ArrowLeft', 'ArrowRight')
    const onKeyDown = e => {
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
    };

    window.addEventListener('keydown', onKeyDown);
    cleanups.push(() => window.removeEventListener('keydown', onKeyDown));

    return () => {
      cleanups.forEach(fn => {
        try { fn(); } catch {}
      });
    };
  };
})();
