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

    const catalogs = [window.CATALOG || [], window.LIQUOR_CATALOG || [], window.DAILYSHOT_CATALOG || []];
    const prices = window.PRICES || {};
    const offers = window.OFFERS || {};
    const stock = window.STOCK || {};
    const counts = { '': 0, '0-20000': 0, '20000-30000': 0, '30000-50000': 0, '50000-100000': 0, '100000-': 0 };

    for (let c = 0; c < catalogs.length; c++) {
      const arr = catalogs[c];
      for (let i = 0; i < arr.length; i++) {
        const item = arr[i];
        if (item.source === 'jamsil') continue;
        const itemOffers = offers[item.id];
        const st = item.source === 'dailyshot'
          ? 'in'
          : (stock[item.id]?.[0] === 'in' || itemOffers?.some(o => o[3] === 'in') ? 'in' : (stock[item.id]?.[0] || 'unknown'));
        if (stockVal === 'in' && st !== 'in') continue;
        if (stockVal === 'out' && st !== 'out') continue;
        if (stockVal === 'unknown' && st !== 'unknown') continue;

        const pEntry = prices[item.id];
        const price = Number((itemOffers?.[0]?.[1] > 0 ? itemOffers[0][1] : (pEntry && pEntry[0] > 0 ? pEntry[0] : item.price)) || 0);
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

    // 2. Expandable Search, Rolling Warm Prompts, Magnifier Icon, '/' Shortcut & Clear (×) Button
    let searchClearBtn = null;
    let searchTickerEl = null;
    const SEARCH_PROMPTS = [
      '오늘은 어떤 술이 드시고 싶으신가요?',
      '오늘은 스테이크랑 먹을 술을 찾아볼까요…',
      '꿀향 가득한 위스키 한 잔 어때요?',
      '삼겹살에 어울리는 시원한 술 찾아보기',
      '달달하고 가볍게 마실 술이 필요해요…',
      '술 이름, 향·맛, 음식으로 편하게 검색해 보세요',
    ];
    const syncSearchState = () => {
      if (!filtersEl || !searchInput) return;
      const hasQuery = searchInput.value.trim().length > 0;
      const bubbleBar = document.getElementById('recBubbleBar');
      const hasBubbles = Boolean(bubbleBar && !bubbleBar.hidden);
      filtersEl.classList.toggle('has-query', hasQuery);
      if (searchClearBtn) searchClearBtn.hidden = !hasQuery;
      if (searchTickerEl) {
        const showTicker = !hasQuery && !hasBubbles;
        searchTickerEl.hidden = !showTicker;
        searchInput.classList.toggle('has-ticker', showTicker);
      }
    };
    if (searchInput) {
      const searchWrap = document.getElementById('searchWrap');
      if (searchWrap) {
        // Left magnifier icon so search bar stands out unmistakably
        const mag = document.createElement('span');
        mag.className = 'sp-search-ico';
        mag.setAttribute('aria-hidden', 'true');
        mag.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="6"/><path d="M13.6 13.6L17.5 17.5"/></svg>';
        searchWrap.prepend(mag);

        // Rolling prompt ticker
        searchTickerEl = document.createElement('span');
        searchTickerEl.className = 'sp-search-ticker';
        searchTickerEl.setAttribute('aria-hidden', 'true');
        const lineA = document.createElement('span');
        lineA.className = 'sp-ticker-line is-current';
        lineA.textContent = SEARCH_PROMPTS[0];
        searchTickerEl.appendChild(lineA);
        searchWrap.appendChild(searchTickerEl);

        let promptIdx = 0;
        let currentLine = lineA;
        setInterval(() => {
          if (!searchTickerEl || searchTickerEl.hidden || document.hidden) return;
          promptIdx = (promptIdx + 1) % SEARCH_PROMPTS.length;
          const nextLine = document.createElement('span');
          nextLine.className = 'sp-ticker-line is-entering';
          nextLine.textContent = SEARCH_PROMPTS[promptIdx];
          searchTickerEl.appendChild(nextLine);
          void nextLine.offsetWidth;
          currentLine.classList.remove('is-current');
          currentLine.classList.add('is-leaving');
          nextLine.classList.remove('is-entering');
          nextLine.classList.add('is-current');
          const oldLine = currentLine;
          currentLine = nextLine;
          setTimeout(() => oldLine.remove(), 460);
        }, 3400);

        const bubbleBar = document.getElementById('recBubbleBar');
        if (bubbleBar) {
          const bObs = new MutationObserver(syncSearchState);
          bObs.observe(bubbleBar, { attributes: true, attributeFilter: ['hidden'] });
        }

        searchClearBtn = document.createElement('button');
        searchClearBtn.type = 'button';
        searchClearBtn.className = 'sp-search-clear';
        searchClearBtn.setAttribute('aria-label', '검색어 지우기');
        searchClearBtn.title = '검색어 지우기 (Esc)';
        searchClearBtn.textContent = '×';
        searchClearBtn.hidden = true;
        searchClearBtn.addEventListener('click', e => {
          e.stopPropagation();
          delete searchInput.dataset.recBoost;
          searchInput.value = '';
          dispatchInput(searchInput);
          syncSearchState();
        });
        searchWrap.appendChild(searchClearBtn);
      }
      searchInput.addEventListener('focus', () => filtersEl?.classList.add('is-searching'));
      searchInput.addEventListener('blur', () => {
        filtersEl?.classList.remove('is-searching');
        syncSearchState();
      });
      searchInput.addEventListener('input', syncSearchState);
      syncSearchState();
    }

    // 3. Spring-Animated Continuous Target-Price Slider (±30% neighborhood, preemptive & non-blocking)
    const PRICE_MIN = 5000;
    const PRICE_MAX = 500000;
    const ALL_ZONE = 0.04;
    const LOG_RATIO = Math.log(PRICE_MAX / PRICE_MIN);

    const priceToPos = price => {
      if (!price || price <= 0) return 0;
      const clamped = Math.max(PRICE_MIN, Math.min(PRICE_MAX, price));
      const u = Math.log(clamped / PRICE_MIN) / LOG_RATIO;
      return ALL_ZONE + u * (1 - ALL_ZONE);
    };

    const posToPrice = pos => {
      if (pos < ALL_ZONE * 0.75) return 0;
      const u = Math.max(0, Math.min(1, (pos - ALL_ZONE) / (1 - ALL_ZONE)));
      const raw = PRICE_MIN * Math.exp(u * LOG_RATIO);
      if (raw >= 485000) return 500000;
      if (raw < 30000) return Math.max(PRICE_MIN, Math.round(raw / 1000) * 1000);
      if (raw < 100000) return Math.round(raw / 2000) * 2000;
      if (raw < 200000) return Math.round(raw / 5000) * 5000;
      return Math.round(raw / 10000) * 10000;
    };

    const formatPriceLabel = target => {
      if (!target || target <= 0) return '전체 가격대';
      if (target >= 500000) return '50만 원대+';
      if (target < 10000) {
        const cheon = target / 1000;
        const numStr = Number.isInteger(cheon) ? String(cheon) : cheon.toFixed(1).replace(/\.0$/, '');
        return `${numStr}천 원대`;
      }
      const man = target / 10000;
      const numStr = Number.isInteger(man) ? String(man) : man.toFixed(1).replace(/\.0$/, '');
      return `${numStr}만 원대`;
    };

    const calcBudgetDelta = target => (
      target < 10000
        ? Math.max(2000, Math.round(target * 0.35))
        : Math.max(5000, Math.round(target * 0.3))
    );

    const priceToRangeStr = target => {
      if (!target || target <= 0) return '';
      if (target >= 500000) return '350000-';
      const delta = calcBudgetDelta(target);
      const lo = Math.max(0, target - delta);
      const hi = target + delta;
      return `${lo}-${hi}`;
    };

    const TICKS = [
      { price: 5000, label: '5천' },
      { price: 10000, label: '1만' },
      { price: 20000, label: '2만' },
      { price: 50000, label: '5만' },
      { price: 120000, label: '12만' },
      { price: 500000, label: '50만+' },
    ];

    const budgetBar = document.createElement('div');
    budgetBar.className = 'sp-price-slider-bar';
    budgetBar.setAttribute('aria-label', '오늘의 예산 선택');
    budgetBar.innerHTML = `
      <span class="sp-ps-title">오늘의 예산</span>
      <button type="button" class="sp-ps-all is-active" aria-pressed="true">전체</button>
      <div class="sp-ps-track-wrap">
        <div class="sp-ps-custom-track" role="presentation">
          <div class="sp-ps-rail">
            <div class="sp-ps-fill"></div>
            <div class="sp-ps-band"></div>
          </div>
          <div class="sp-ps-thumb">
            <span class="sp-ps-thumb-core"></span>
            <span class="sp-ps-bubble" aria-hidden="true">전체 가격대</span>
          </div>
          <input type="range" class="sp-ps-range" min="0" max="1000" step="1" value="0" aria-label="오늘의 예산 선택">
        </div>
        <div class="sp-ps-ticks">
          ${TICKS.map(t => `<button type="button" class="sp-ps-tick" data-tick-price="${t.price}" style="left:${(priceToPos(t.price) * 100).toFixed(2)}%">${t.label}</button>`).join('')}
        </div>
      </div>
      <div class="sp-ps-readout">
        <strong class="sp-ps-val">전체 가격대</strong>
      </div>
    `;

    const psTrack = budgetBar.querySelector('.sp-ps-custom-track');
    const psFill = budgetBar.querySelector('.sp-ps-fill');
    const psBand = budgetBar.querySelector('.sp-ps-band');
    const psThumb = budgetBar.querySelector('.sp-ps-thumb');
    const psBubble = budgetBar.querySelector('.sp-ps-bubble');
    const psRange = budgetBar.querySelector('.sp-ps-range');
    const psAllBtn = budgetBar.querySelector('.sp-ps-all');
    const psValEl = budgetBar.querySelector('.sp-ps-val');

    let targetPos = 0;
    let visualPos = 0;
    let velocity = 0;
    let springRaf = 0;
    let commitTimer = 0;
    let isDragging = false;
    let lastCommittedRange = '';

    const setBudgetValue = (rangeVal, labelText) => {
      if (!budgetSelect) return;
      if (rangeVal === lastCommittedRange && budgetSelect.value === rangeVal) return;
      lastCommittedRange = rangeVal;
      if (rangeVal && ![...budgetSelect.options].some(o => o.value === rangeVal)) {
        const opt = document.createElement('option');
        opt.value = rangeVal;
        opt.textContent = labelText;
        budgetSelect.appendChild(opt);
      }
      budgetSelect.value = rangeVal;
      dispatchInput(budgetSelect);
    };

    const paintSliderAt = (pos, vel) => {
      const clamped = Math.max(0, Math.min(1, pos));
      const pct = clamped * 100;
      psThumb.style.left = `${pct.toFixed(3)}%`;
      psFill.style.width = `${pct.toFixed(3)}%`;

      const price = posToPrice(clamped);
      if (price > 0) {
        const delta = calcBudgetDelta(price);
        const loPrice = price >= 500000 ? 350000 : Math.max(PRICE_MIN, price - delta);
        const hiPrice = price >= 500000 ? PRICE_MAX : Math.min(PRICE_MAX, price + delta);
        const loPct = priceToPos(loPrice) * 100;
        const hiPct = priceToPos(hiPrice) * 100;
        psBand.style.opacity = '1';
        psBand.style.left = `${loPct.toFixed(2)}%`;
        psBand.style.width = `${Math.max(4, hiPct - loPct).toFixed(2)}%`;
      } else {
        psBand.style.opacity = '0';
        psBand.style.width = '0%';
      }

      const tilt = Math.max(-13, Math.min(13, vel * 240));
      psBubble.style.setProperty('--tilt', `${tilt.toFixed(2)}deg`);
    };

    const stepSpring = () => {
      const diff = targetPos - visualPos;
      velocity = (velocity + diff * 0.24) * 0.70;
      visualPos += velocity;

      if (Math.abs(diff) < 0.0006 && Math.abs(velocity) < 0.0006) {
        visualPos = targetPos;
        velocity = 0;
        paintSliderAt(visualPos, 0);
        springRaf = 0;
        return;
      }
      paintSliderAt(visualPos, velocity);
      springRaf = requestAnimationFrame(stepSpring);
    };

    const kickSpring = () => {
      if (!springRaf) springRaf = requestAnimationFrame(stepSpring);
    };

    const updateReadout = pos => {
      const price = posToPrice(pos);
      const isAll = price === 0;
      const lbl = formatPriceLabel(price);
      psAllBtn.classList.toggle('is-active', isAll);
      psAllBtn.setAttribute('aria-pressed', isAll ? 'true' : 'false');
      budgetBar.classList.toggle('is-active', !isAll);
      psValEl.textContent = lbl;
      psBubble.textContent = lbl;
      psRange.value = String(Math.round(pos * 1000));
    };

    const scheduleBudgetCommit = (pos, immediate = false) => {
      const price = posToPrice(pos);
      const rangeVal = priceToRangeStr(price);
      const lbl = price === 0 ? '' : formatPriceLabel(price);
      if (commitTimer) clearTimeout(commitTimer);
      if (immediate) {
        setBudgetValue(rangeVal, lbl);
      } else {
        commitTimer = setTimeout(() => {
          commitTimer = 0;
          setBudgetValue(rangeVal, lbl);
        }, 90);
      }
    };

    const setTargetPos = (nextPos, { immediateCommit = false, snapMagnetic = false } = {}) => {
      let clamped = Math.max(0, Math.min(1, nextPos));
      if (snapMagnetic) {
        for (const t of TICKS) {
          const tp = priceToPos(t.price);
          if (Math.abs(clamped - tp) < 0.022) {
            clamped = tp;
            break;
          }
        }
      }
      targetPos = clamped;
      updateReadout(targetPos);
      kickSpring();
      scheduleBudgetCommit(targetPos, immediateCommit);
    };

    const posFromClientX = clientX => {
      const rect = psTrack.getBoundingClientRect();
      if (!rect.width) return 0;
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    };

    psTrack.addEventListener('pointerdown', e => {
      if (e.button && e.button !== 0) return;
      isDragging = true;
      budgetBar.classList.add('is-dragging');
      psTrack.setPointerCapture?.(e.pointerId);
      setTargetPos(posFromClientX(e.clientX), { immediateCommit: false });
    });

    psTrack.addEventListener('pointermove', e => {
      if (!isDragging) return;
      setTargetPos(posFromClientX(e.clientX), { immediateCommit: false });
    });

    const endDrag = e => {
      if (!isDragging) return;
      isDragging = false;
      budgetBar.classList.remove('is-dragging');
      if (e?.pointerId != null) psTrack.releasePointerCapture?.(e.pointerId);
      setTargetPos(targetPos, { immediateCommit: true, snapMagnetic: true });
    };

    psTrack.addEventListener('pointerup', endDrag);
    psTrack.addEventListener('pointercancel', endDrag);

    // Keyboard accessibility via overlaid range input
    psRange.addEventListener('input', () => {
      if (isDragging) return;
      setTargetPos((Number(psRange.value) || 0) / 1000, { immediateCommit: false });
    });

    budgetBar.querySelectorAll('.sp-ps-tick').forEach(btn => {
      btn.addEventListener('click', () => {
        const price = Number(btn.dataset.tickPrice) || 0;
        setTargetPos(priceToPos(price), { immediateCommit: true });
      });
    });

    psAllBtn.addEventListener('click', () => {
      setTargetPos(0, { immediateCommit: true });
    });

    const renderBudgetBar = () => {
      const cur = budgetSelect?.value || '';
      if (!cur) {
        if (targetPos !== 0 && !isDragging) {
          targetPos = 0;
          updateReadout(0);
          kickSpring();
        }
        return;
      }
      if (cur === lastCommittedRange) return;
      // External budget change (e.g. active filter pill removal or preset)
      if (cur.endsWith('-')) {
        targetPos = 1;
      } else {
        const [a, b] = cur.split('-').map(Number);
        const mid = Number.isFinite(a) && Number.isFinite(b) ? (a + b) / 2 : Number(cur) || 0;
        targetPos = priceToPos(mid);
      }
      lastCommittedRange = cur;
      updateReadout(targetPos);
      kickSpring();
    };

    paintSliderAt(0, 0);

    // Restructure .filters into clean 2-row compact toolbar:
    // Row 1: [Search Bar] + [Target Price Slider]
    // Row 2: [Channel Tabs] (left) + [Sort] [Sale] [Exclude Store] [Flavor] (right)
    if (filtersEl) {
      const searchWrap = document.getElementById('searchWrap');
      const sourceTabsEl = document.getElementById('sourceTabs');
      const filterCard = document.createElement('div');
      filterCard.className = 'sp-filter-card';
      const rowPrimary = document.createElement('div');
      rowPrimary.className = 'sp-filter-row-primary';
      rowPrimary.appendChild(budgetBar);

      if (searchWrap) {
        searchWrap.classList.add('sp-hero-search');
        if (!searchWrap.querySelector('.sp-hero-search-btn')) {
          const goBtn = document.createElement('button');
          goBtn.type = 'button';
          goBtn.className = 'sp-hero-search-btn';
          goBtn.setAttribute('aria-label', '검색 열기');
          goBtn.innerHTML = '<kbd class="sp-hero-kbd" aria-hidden="true">/</kbd><span>검색</span>';
          goBtn.addEventListener('click', () => {
            const inp = document.getElementById('search');
            if (inp) { inp.focus(); inp.click(); }
          });
          searchWrap.appendChild(goBtn);
        }
      }

      const rowSecondary = document.createElement('div');
      rowSecondary.className = 'sp-filter-row-secondary';
      if (sourceTabsEl) rowSecondary.appendChild(sourceTabsEl);

      const controlsGroup = document.createElement('div');
      controlsGroup.className = 'sp-filter-controls';
      const mobFilterToggle = document.createElement('button');
      mobFilterToggle.type = 'button';
      mobFilterToggle.id = 'mobFilterToggle';
      mobFilterToggle.className = 'sp-mob-filter-toggle';
      mobFilterToggle.setAttribute('aria-expanded', 'false');
      mobFilterToggle.innerHTML = '필터 <span class="sp-mf-cnt" hidden></span><span class="sp-mf-arrow" aria-hidden="true">▾</span>';
      mobFilterToggle.addEventListener('click', () => {
        const open = filtersEl.classList.toggle('is-mob-filters-open');
        mobFilterToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        const arrow = mobFilterToggle.querySelector('.sp-mf-arrow');
        if (arrow) arrow.textContent = open ? '▴' : '▾';
      });
      [budgetSelect, sortSelect, mobFilterToggle, saleBtn, document.getElementById('excludeStore'), document.getElementById('flavorFilterBtn')].forEach(el => {
        if (el) controlsGroup.appendChild(el);
      });
      rowSecondary.appendChild(controlsGroup);

      filtersEl.classList.add('sp-filters-2row');
      if (searchWrap) filtersEl.appendChild(searchWrap);
      filterCard.appendChild(rowPrimary);
      filterCard.appendChild(rowSecondary);
      filtersEl.appendChild(filterCard);
      renderBudgetBar();
    }

    // 4. Active Filter Pills Bar
    const filterBar = document.createElement('div');
    filterBar.className = 'sp-active-filters';
    filterBar.hidden = true;
    filterBar.setAttribute('aria-label', '적용된 필터');
    if (filtersEl && filtersEl.parentNode) {
      filtersEl.parentNode.insertBefore(filterBar, filtersEl.nextSibling);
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
          label: '오늘의 예산',
          value: text,
          clear: () => { budgetSelect.value = ''; dispatchInput(budgetSelect); },
        });
      }
      if (sortSelect && sortSelect.value !== 'recommend' && sortSelect.value !== 'relevance') {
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
          value: '지금 할인 중',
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

    const updateMobFilterBadge = () => {
      const btn = document.getElementById('mobFilterToggle');
      if (!btn) return;
      const excludeBtn = document.getElementById('excludeStore');
      const flavorBtn = document.getElementById('flavorFilterBtn');
      let cnt = 0;
      if (typeSelect?.value) cnt += 1;
      if (stockSelect && stockSelect.value !== 'in') cnt += 1;
      if (saleBtn?.getAttribute('aria-pressed') === 'true') cnt += 1;
      if (excludeBtn && excludeBtn.getAttribute('aria-pressed') === 'false') cnt += 1;
      if (flavorBtn?.classList.contains('active')) cnt += 1;
      const badge = btn.querySelector('.sp-mf-cnt');
      if (badge) {
        badge.hidden = cnt === 0;
        badge.textContent = cnt ? String(cnt) : '';
      }
      btn.classList.toggle('has-active', cnt > 0);
    };

    const onFilterChange = () => {
      renderActiveFilters();
      renderBudgetBar();
      updateMobFilterBadge();
    };
    [typeSelect, stockSelect, budgetSelect, sortSelect].forEach(el => el?.addEventListener('change', onFilterChange));
    searchInput?.addEventListener('input', renderActiveFilters);
    saleBtn?.addEventListener('click', () => setTimeout(() => { renderActiveFilters(); updateMobFilterBadge(); }, 20));
    document.getElementById('excludeStore')?.addEventListener('click', () => setTimeout(updateMobFilterBadge, 20));
    document.getElementById('flavorFilterBtn')?.addEventListener('click', () => setTimeout(updateMobFilterBadge, 20));
    renderActiveFilters();
    updateMobFilterBadge();

    // 5. Gallery View (List view toggle removed for cleaner UI)
    grid?.classList.remove('sp-list-view');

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
      const wishItem = document.querySelector('#sidebar .sb-item[data-cat="wishlist"]') || [...document.querySelectorAll('#sidebar .sb-item')].find(el =>
        (el.textContent || '').includes('마셔보고 싶은') || (el.textContent || '').includes('찜한 술')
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

      // 8b. Mobile Horizontal Swipe inside Detail Modal (swipe left = next, swipe right = prev)
      let swX = 0, swY = 0, swT = 0, swActive = false;
      detailDialog.addEventListener('touchstart', e => {
        if (!detailDialog.open || e.touches.length !== 1) { swActive = false; return; }
        const t = e.target;
        if (t?.closest('input, textarea, select, .detail-rating-strip, .pair-chip-row')) {
          swActive = false;
          return;
        }
        swX = e.touches[0].clientX;
        swY = e.touches[0].clientY;
        swT = Date.now();
        swActive = true;
      }, { passive: true });
      detailDialog.addEventListener('touchcancel', () => { swActive = false; }, { passive: true });
      detailDialog.addEventListener('touchend', e => {
        if (!swActive || !detailDialog.open || !e.changedTouches.length) return;
        swActive = false;
        const dt = Date.now() - swT;
        if (dt > 650) return;
        const dx = e.changedTouches[0].clientX - swX;
        const dy = e.changedTouches[0].clientY - swY;
        if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
        const delta = dx < 0 ? 1 : -1;
        const prevIdx = activeCardIndex;
        stepDetail(delta);
        if (activeCardIndex !== prevIdx) {
          const inside = detailDialog.querySelector('#inside');
          if (inside) {
            const cls = delta > 0 ? 'is-swipe-next' : 'is-swipe-prev';
            inside.classList.remove('is-swipe-next', 'is-swipe-prev');
            void inside.offsetWidth;
            inside.classList.add(cls);
            setTimeout(() => inside.classList.remove(cls), 260);
          }
        }
      }, { passive: true });
    }

    // Global Keyboard Navigation ('/', 'Escape', 'ArrowLeft', 'ArrowRight')
    window.addEventListener('keydown', e => {
      const tag = (e.target?.tagName || '').toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;

      if (e.key === '/' && !inInput && !document.querySelector('dialog[open]')) {
        e.preventDefault();
        if (typeof window.__CELLAR_OPEN_SEARCH__ === 'function') {
          window.__CELLAR_OPEN_SEARCH__();
        } else {
          searchInput?.focus();
          searchInput?.select();
        }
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
