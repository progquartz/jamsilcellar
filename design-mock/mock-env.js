// Isolated Mock Environment for CellarNote Design Lab
// - Keeps production localStorage / IndexedDB / user_data completely untouched
// - Intercepts /__entries API calls with in-memory + sessionStorage seeded tasting notes
// - Pre-seeds wishlist so My Cellar, Taste Dashboard, Compare, and Share Card work out-of-the-box

(function initMockEnv() {
  const MOCK_PREFIX = 'design_mock::';
  const ENTRIES_KEY = 'design_mock_entries_v1';
  const WISHLIST_KEY = 'cellarnote-wishlist-v1';
  const MIGRATE_FLAG = 'cellarnote-migrated-to-files';

  // 1. Isolate localStorage keys for cellarnote-* so production state is never touched
  const origGet = Storage.prototype.getItem;
  const origSet = Storage.prototype.setItem;
  const origRemove = Storage.prototype.removeItem;

  function mapKey(storage, key) {
    if (storage === window.localStorage && typeof key === 'string' && !key.startsWith(MOCK_PREFIX)) {
      return MOCK_PREFIX + key;
    }
    return key;
  }

  Storage.prototype.getItem = function (key) {
    if (this === window.localStorage && key === MIGRATE_FLAG) return '1';
    return origGet.call(this, mapKey(this, key));
  };
  Storage.prototype.setItem = function (key, val) {
    return origSet.call(this, mapKey(this, key), val);
  };
  Storage.prototype.removeItem = function (key) {
    return origRemove.call(this, mapKey(this, key));
  };

  // 2. Seeded tasting entries (matching real mock-data.js item IDs)
  function createSeedEntries() {
    return [
      {
        id: 'mock-note-0001-0000-0000-000000000001',
        wine: 'official-1001016300',
        profileType: 'wine',
        date: '2026-11-28',
        number: '1',
        stars: '4.4',
        aromaStars: '4.5',
        tasteStars: '4.3',
        name: '유원 프리미티보 만두리아',
        kind: '레드와인',
        method: '디캔팅 30분',
        grapes: 'Primitivo',
        region: '이탈리아 · 풀리아',
        vintage: '2022',
        alc: '14.5%',
        price: '28,900원',
        where: '잠실 보틀벙커',
        with: '주말 저녁 홈파티',
        pairing: '양갈비 스테이크, 숙성 고다 치즈',
        color: '#6e1d2f',
        aromas: '블랙베리, 자두, 바닐라, 오크, 초콜릿',
        sweetness: '2',
        acidity: '3',
        tannin: '4',
        body: '5',
        finish: '4',
        memo: '잘 익은 검은 과실향에 바닐라와 다크 초콜릿 뉘앙스가 부드럽게 이어진다. 30분 정도 열어두니 타닌이 둥글어지고 여운이 길게 남아 가성비 풀바디 레드로 만족도가 높았다.',
        updatedAt: '2026-11-28T13:20:00.000Z',
      },
      {
        id: 'mock-note-0002-0000-0000-000000000002',
        wine: 'official-1000861382',
        profileType: 'wine',
        date: '2026-12-01',
        number: '2',
        stars: '4.1',
        aromaStars: '4.2',
        tasteStars: '4.0',
        name: '롱 반 캘리포니아 피노 누아',
        kind: '레드와인',
        method: '칠링 15분',
        grapes: 'Pinot Noir',
        region: '미국 · 캘리포니아',
        vintage: '2022',
        alc: '13.5%',
        price: '16,900원',
        where: '잠실 보틀벙커',
        with: '평일 가벼운 저녁',
        pairing: '오리 로스트, 버섯 리조또',
        color: '#a32838',
        aromas: '체리, 딸기, 장미, 바닐라, 흙',
        sweetness: '2',
        acidity: '4',
        tannin: '2',
        body: '3',
        finish: '3',
        memo: '산뜻한 레드 체리와 딸기 잼 같은 향이 먼저 올라오고, 은은한 오크 터치가 감싸준다. 데일리 피노 누아로 부담 없이 마시기 좋은 균형감.',
        updatedAt: '2026-12-01T12:10:00.000Z',
      },
      {
        id: 'mock-note-0003-0000-0000-000000000003',
        wine: 'official-1001041827',
        profileType: 'wine',
        date: '2026-12-04',
        number: '3',
        stars: '4.6',
        aromaStars: '4.6',
        tasteStars: '4.7',
        name: '신퀀타 꼴레지오네',
        kind: '레드와인',
        method: '브리딩 40분',
        grapes: 'Primitivo, Negroamaro',
        region: '이탈리아 · 풀리아',
        vintage: 'NV',
        alc: '14.5%',
        price: '45,000원',
        where: '잠실 보틀벙커',
        with: '기념일 디너',
        pairing: '한우 채끝 스테이크, 트러플 파스타',
        color: '#561526',
        aromas: '블랙베리, 잼, 바닐라, 커피, 초콜릿, 향신료',
        sweetness: '2',
        acidity: '3',
        tannin: '4',
        body: '5',
        finish: '5',
        memo: '농축된 검은 베리와 에스프레소, 다크 카카오의 복합미가 돋보인다. 묵직하지만 산도가 받쳐주어 끝맛이 깔끔하다.',
        updatedAt: '2026-12-04T14:40:00.000Z',
      },
      {
        id: 'mock-note-0004-0000-0000-000000000004',
        wine: 'liquor-1000575440',
        profileType: 'whisky',
        date: '2026-12-06',
        number: '4',
        stars: '4.5',
        aromaStars: '4.6',
        tasteStars: '4.4',
        name: '발베니 12년',
        kind: '싱글몰트위스키',
        method: '니트 (글렌캐런)',
        grapes: '몰트',
        region: '스코틀랜드 · 스페이사이드',
        vintage: '12YO',
        alc: '40%',
        price: '115,000원',
        where: '잠실 보틀벙커',
        with: '늦은 밤 독서',
        pairing: '다크 초콜릿, 구운 아몬드',
        color: '#d48a2e',
        aromas: '꿀, 바닐라, 건포도·셰리, 시나몬, 토스트 오크',
        sweetness: '4',
        fruitFloral: '4',
        spice: '3',
        peat: '1',
        body: '4',
        finish: '4',
        memo: '더블우드 특유의 꿀과 바닐라 향이 부드럽게 퍼지고, 셰리 캐스크에서 오는 은은한 건과일과 시나몬 피니시가 포근하다.',
        updatedAt: '2026-12-06T15:05:00.000Z',
      },
      {
        id: 'mock-note-0005-0000-0000-000000000005',
        wine: 'liquor-1000876866',
        profileType: 'whisky',
        date: '2026-12-08',
        number: '5',
        stars: '4.7',
        aromaStars: '4.8',
        tasteStars: '4.6',
        name: '히비키 하모니 EA',
        kind: '일본위스키',
        method: '니트 + 물 한 방울',
        grapes: '블렌디드',
        region: '일본 · 산토리',
        vintage: 'NAS',
        alc: '43%',
        price: '150,400원',
        where: '잠실 보틀벙커',
        with: '친구와 테이스팅',
        pairing: '유자 셔벗, 흰살 생선 사시미',
        color: '#dfaa42',
        aromas: '꽃·헤더, 꿀, 시트러스, 바닐라, 토스트 오크',
        sweetness: '3',
        fruitFloral: '5',
        spice: '2',
        peat: '1',
        body: '3',
        finish: '4',
        memo: '화사한 꽃향기와 오렌지 필, 미즈나라 오크의 은은한 백단향이 정교하게 어우러진다. 실키한 질감이 압권.',
        updatedAt: '2026-12-08T11:30:00.000Z',
      },
    ];
  }

  function loadMockEntries() {
    try {
      const raw = window.sessionStorage.getItem(ENTRIES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    const seeded = createSeedEntries();
    try {
      window.sessionStorage.setItem(ENTRIES_KEY, JSON.stringify(seeded));
    } catch {}
    return seeded;
  }

  function saveMockEntries(list) {
    try {
      window.sessionStorage.setItem(ENTRIES_KEY, JSON.stringify(list));
    } catch {}
  }

  // Seed default wishlist if empty
  function seedWishlistIfEmpty() {
    if (!window.localStorage.getItem(WISHLIST_KEY)) {
      const now = new Date().toISOString();
      const seedWishlist = {
        items: {
          'official-1001016300': now,
          'official-1000072317': now,
          'official-1000922593': now,
          'liquor-1000575440': now,
          'liquor-1000730801': now,
        },
        deleted: {},
      };
      window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(seedWishlist));
    }
  }
  seedWishlistIfEmpty();

  let mockEntries = loadMockEntries();

  // 3. Intercept /__entries API so dist/storage.js uses our isolated mock store
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : input?.url || '';
    const method = (init?.method || (typeof input !== 'string' ? input?.method : '') || 'GET').toUpperCase();

    if (url === '/__entries' || url.startsWith('/__entries?')) {
      return new Response(JSON.stringify({ storage: 'file', entries: mockEntries }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.startsWith('/__entries/')) {
      const id = decodeURIComponent(url.slice('/__entries/'.length).split('?')[0]);
      if (method === 'PUT') {
        const body = JSON.parse(init?.body || '{}');
        const idx = mockEntries.findIndex(e => String(e.id) === String(id));
        if (idx >= 0) mockEntries[idx] = body;
        else mockEntries.push(body);
        saveMockEntries(mockEntries);
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'DELETE') {
        mockEntries = mockEntries.filter(e => String(e.id) !== String(id));
        saveMockEntries(mockEntries);
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    return origFetch(input, init);
  };

  // Expose helper for Design Lab toolbar
  window.__MOCK_CELLAR__ = {
    resetSeed() {
      mockEntries = createSeedEntries();
      saveMockEntries(mockEntries);
      window.localStorage.removeItem(WISHLIST_KEY);
      seedWishlistIfEmpty();
      window.location.reload();
    },
    getEntries() {
      return mockEntries.slice();
    },
  };
})();
