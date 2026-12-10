// Floating Design Variation Switcher & Quick State Inspector
// Designed to stay completely out of the way of the app's own CSS.

(function initDesignLab() {
  const VARIANT_STORAGE_KEY = 'design_lab_active_variant';
  const OPEN_STORAGE_KEY = 'design_lab_panel_open';

  function getVariants() {
    return Array.isArray(window.DESIGN_VARIANTS) && window.DESIGN_VARIANTS.length
      ? window.DESIGN_VARIANTS
      : [{ id: 'baseline', name: 'Baseline (현재 운영 v9)', note: 'dist/style.css', mode: 'baseline', href: '' }];
  }

  const baseLink = document.getElementById('appBaseCss');
  const variantLink = document.getElementById('appVariantCss');
  let activeCleanup = null;
  const loadedScripts = new Set();

  function runVariantHook(chosen) {
    if (typeof activeCleanup === 'function') {
      try { activeCleanup(); } catch {}
      activeCleanup = null;
    }
    if (!chosen.script || !chosen.hookName) return;

    const activate = () => {
      const hook = window.DESIGN_VARIANT_HOOKS?.[chosen.hookName];
      if (typeof hook === 'function') {
        const cleanup = hook();
        if (typeof cleanup === 'function') activeCleanup = cleanup;
      }
    };

    if (loadedScripts.has(chosen.script)) {
      activate();
      return;
    }

    const s = document.createElement('script');
    s.src = `${chosen.script}?t=${Date.now()}`;
    s.onload = () => {
      loadedScripts.add(chosen.script);
      if (document.documentElement.dataset.designVariant === chosen.id) {
        activate();
      }
    };
    document.head.appendChild(s);
  }

  function applyVariant(id, { updateUrl = true } = {}) {
    const variants = getVariants();
    const chosen = variants.find(v => v.id === id) || variants[0];
    document.documentElement.dataset.designVariant = chosen.id;

    if (chosen.mode === 'replace') {
      baseLink.disabled = true;
      variantLink.href = chosen.href ? `${chosen.href}?t=${Date.now()}` : '';
    } else if (chosen.mode === 'override') {
      baseLink.disabled = false;
      variantLink.href = chosen.href ? `${chosen.href}?t=${Date.now()}` : '';
    } else {
      baseLink.disabled = false;
      variantLink.href = '';
    }

    runVariantHook(chosen);

    try {
      window.sessionStorage.setItem(VARIANT_STORAGE_KEY, chosen.id);
    } catch {}

    if (updateUrl) {
      const url = new URL(window.location.href);
      if (chosen.id === 'baseline') url.searchParams.delete('variant');
      else url.searchParams.set('variant', chosen.id);
      window.history.replaceState({}, '', url);
    }

    renderActiveState(chosen);
  }

  function renderActiveState(chosen) {
    const badge = document.getElementById('dlabCurrentBadge');
    if (badge) badge.textContent = chosen.name;
    document.querySelectorAll('.dlab-var-btn').forEach(btn => {
      const active = btn.dataset.variantId === chosen.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function triggerTab(tabKey) {
    const btn = document.querySelector(`#sourceTabs button[data-tab="${tabKey}"]`);
    if (btn) btn.click();
  }

  function triggerQuickAction(action) {
    if (action === 'tab-official') return triggerTab('official');
    if (action === 'tab-jamsil') return triggerTab('jamsil');
    if (action === 'tab-cellar') return triggerTab('notes');
    if (action === 'tab-wish') return triggerTab('wishlist');
    if (action === 'open-detail') {
      const firstCard = document.querySelector('#grid .card');
      if (firstCard) firstCard.click();
      return;
    }
    if (action === 'open-tasting') {
      const firstCard = document.querySelector('#grid .card');
      if (firstCard) {
        firstCard.click();
        setTimeout(() => {
          const btn = document.querySelector('#detail .ts-open-btn');
          if (btn) btn.click();
        }, 120);
      }
      return;
    }
    if (action === 'open-flavor') {
      document.getElementById('flavorFilterBtn')?.click();
      return;
    }
    if (action === 'open-compare') {
      const cmpBtns = [...document.querySelectorAll('#grid .card .cmp-btn, #grid .card [data-compare]')];
      cmpBtns.slice(0, 3).forEach(b => {
        if (b.getAttribute('aria-pressed') !== 'true') b.click();
      });
      setTimeout(() => {
        document.querySelector('#compareTray .cmp-open, #compareTray button.primary, #compareTray button')?.click();
      }, 120);
      return;
    }
    if (action === 'open-sync') {
      document.getElementById('syncOpen')?.click();
      return;
    }
    if (action === 'reset-seed') {
      window.__MOCK_CELLAR__?.resetSeed();
    }
  }

  function mountToolbar() {
    const variants = getVariants();
    const root = document.createElement('aside');
    root.id = 'designLabRoot';
    root.className = 'dlab-root';
    root.setAttribute('aria-label', 'Design Variation Lab');

    root.innerHTML = `
      <button type="button" class="dlab-fab" id="dlabToggle" aria-expanded="false">
        <span class="dlab-dot"></span>
        <span>Design Lab</span>
        <strong id="dlabCurrentBadge">Baseline</strong>
      </button>
      <div class="dlab-panel" id="dlabPanel" hidden>
        <div class="dlab-head">
          <div>
            <strong>CellarNote Design Lab</strong>
            <small>Mock 54종 · 시음 5건 · 찜 5건</small>
          </div>
          <button type="button" class="dlab-close" id="dlabClose" aria-label="패널 닫기">×</button>
        </div>

        <div class="dlab-section">
          <div class="dlab-label">베리에이션 전환</div>
          <div class="dlab-var-list">
            ${variants.map(v => `
              <button type="button" class="dlab-var-btn" data-variant-id="${v.id}">
                <span class="dlab-var-name">${v.name}</span>
                <small class="dlab-var-note">${v.note || v.mode}</small>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="dlab-section">
          <div class="dlab-label">UI 상태 빠른 점검</div>
          <div class="dlab-actions">
            <button type="button" data-dlab-act="tab-official">보틀벙커</button>
            <button type="button" data-dlab-act="tab-jamsil">잠실점</button>
            <button type="button" data-dlab-act="tab-cellar">내 셀러</button>
            <button type="button" data-dlab-act="tab-wish">찜한 술</button>
            <button type="button" data-dlab-act="open-detail">상품 상세</button>
            <button type="button" data-dlab-act="open-tasting">시음 시트</button>
            <button type="button" data-dlab-act="open-flavor">향·맛 검색</button>
            <button type="button" data-dlab-act="open-compare">3종 비교</button>
            <button type="button" data-dlab-act="open-sync">동기화 모달</button>
            <button type="button" data-dlab-act="reset-seed" class="dlab-danger">더미 초기화</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(root);

    const toggleBtn = root.querySelector('#dlabToggle');
    const panel = root.querySelector('#dlabPanel');
    const closeBtn = root.querySelector('#dlabClose');

    function setOpen(open) {
      panel.hidden = !open;
      toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      try { window.sessionStorage.setItem(OPEN_STORAGE_KEY, open ? '1' : '0'); } catch {}
    }

    toggleBtn.addEventListener('click', () => setOpen(panel.hidden));
    closeBtn.addEventListener('click', () => setOpen(false));

    root.querySelectorAll('.dlab-var-btn').forEach(btn => {
      btn.addEventListener('click', () => applyVariant(btn.dataset.variantId));
    });

    root.querySelectorAll('[data-dlab-act]').forEach(btn => {
      btn.addEventListener('click', () => triggerQuickAction(btn.dataset.dlabAct));
    });

    const params = new URLSearchParams(window.location.search);
    const initial =
      params.get('variant') ||
      window.sessionStorage.getItem(VARIANT_STORAGE_KEY) ||
      variants[0].id;
    applyVariant(initial, { updateUrl: false });

    if (window.sessionStorage.getItem(OPEN_STORAGE_KEY) === '1') {
      setOpen(true);
    }
  }

  // Load manifest.js dynamically before mounting
  const script = document.createElement('script');
  script.src = 'variants/manifest.js';
  script.onload = mountToolbar;
  script.onerror = mountToolbar;
  document.head.appendChild(script);
})();
