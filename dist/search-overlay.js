/**
 * Dedicated Naver-style Search Overlay with:
 * - Real-time autocomplete (products, food pairings, drink kinds)
 * - Recent search history (with individual × delete & clear all)
 * - 3 empty-state recommendation hubs:
 *     a. 음식 따라 추천 (8 major -> 32+ sub pairings, soft-boost scoring)
 *     b. 먹고 싶은 술 종류 기반 추천 (8 major -> sub kinds, soft-boost scoring)
 *     c. 내가 좋아할만한 술 추천 (personal taste profile / quick mood)
 */

const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const RECENT_SEARCH_KEY = 'cellarnote-recent-searches-v1';
const RECENT_SEARCH_MAX = 8;

export const FOOD_TREE = [
  {
    id: 'meat',
    label: '고기 · 구이',
    icon: '🥩',
    subs: [
      { id: 'steak', label: '소고기 · 스테이크', icon: '🥩', desc: '묵직한 레드 · 버번 · 셰리 싱글몰트',
        kinds: ['레드와인', '싱글몰트위스키', '버번위스키'],
        keywords: ['스테이크', '소고기', '비프', '한우', '등심', '안심', '육류', '그릴'],
        taste: { 바디: [4, 5], 타닌: [3, 5], 당도: [1, 2], '오크·바디': [4, 5] } },
      { id: 'pork', label: '삼겹살 · 돼지구이', icon: '🥓', desc: '상큼한 화이트 · 소주 · 라거 · 레드',
        kinds: ['레드와인', '화이트와인', '증류주', '라거', '스파클링와인'],
        keywords: ['돼지', '삼겹', '목살', '돼지 갈비', '바비큐', '바베큐', '구이'],
        taste: { 산도: [3, 5], 당도: [1, 2], '탄산·청량': [4, 5], 깔끔함: [4, 5] } },
      { id: 'gopchang', label: '소곱창 · 막창', icon: '🔥', desc: '고산도 스파클링 · 화이트 · 증류식 소주 · 하이볼',
        kinds: ['스파클링와인', '화이트와인', '증류주', '라거', '하이볼'],
        keywords: ['곱창', '막창', '대창', '내장', '구이'],
        taste: { 산도: [4, 5], 당도: [1, 2], '탄산·청량': [4, 5], 깔끔함: [4, 5] } },
      { id: 'lamb', label: '양고기 · 양갈비', icon: '🍖', desc: '쉬라즈 · 까베르네 · 피트 위스키',
        kinds: ['레드와인', '싱글몰트위스키'],
        keywords: ['양고기', '양갈비', '램', '갈비', '향신료'],
        taste: { 바디: [4, 5], 타닌: [4, 5], 당도: [1, 2], 스파이시: [3, 5] } },
      { id: 'duck', label: '오리구이 · 훈제오리', icon: '🦆', desc: '피노누아 · 로제 · 셰리 캐스크 · 준마이',
        kinds: ['레드와인', '로제와인', '싱글몰트위스키', '일본술'],
        keywords: ['오리', '오리 스테이크', '훈제오리', '덕', '가금류'],
        taste: { 산도: [3, 5], 바디: [2, 4], 당도: [1, 2], 타닌: [2, 3] } },
      { id: 'stew', label: '소고기 스튜 · 찜', icon: '🥘', desc: '보르도 · 바롤로 · 스타우트 · 셰리 위스키',
        kinds: ['레드와인', '싱글몰트위스키', '브랜디', '에일'],
        keywords: ['스튜', '소고기 스튜', '라구', '브레이징', '갈비찜', '장조림'],
        taste: { 바디: [4, 5], 타닌: [3, 5], 여운: [4, 5], 당도: [1, 2] } },
      { id: 'chicken', label: '치킨 · 닭요리', icon: '🍗', desc: '스파클링 · 라거 · IPA · 소비뇽 블랑',
        kinds: ['스파클링와인', '라거', '에일', '화이트와인', '로제와인'],
        keywords: ['치킨', '후라이드', '닭', '가금류', '튀김'],
        taste: { 산도: [4, 5], 당도: [1, 2], '탄산·청량': [4, 5], '홉·향': [3, 5] } },
      { id: 'charcuterie', label: '샤퀴테리 · 하몽', icon: '🧀', desc: '피노누아 · 리오하 · 스파클링 · 진',
        kinds: ['레드와인', '스파클링와인', '로제와인', '주정강화와인', '진'],
        keywords: ['하몽', '샤퀴테리', '살라미', '프로슈토', '햄', '콜드컷'],
        taste: { 산도: [3, 5], 바디: [2, 4], 당도: [1, 2] } },
    ],
  },
  {
    id: 'japanese',
    label: '일식 · 회',
    icon: '🍣',
    subs: [
      { id: 'sashimi', label: '사시미 · 초밥', icon: '🍣', desc: '사케 · 샤블리/화이트 · 샴페인 · 증류식 소주',
        kinds: ['일본술', '화이트와인', '스파클링와인', '증류주', '약주'],
        keywords: ['회', '사시미', '스시', '초밥', '해산물', '생선'],
        taste: { 산도: [4, 5], 당도: [1, 2], 깔끔함: [4, 5], 향화려함: [3, 5] } },
      { id: 'yakitori', label: '야키토리 · 꼬치', icon: '🍢', desc: '하이볼용 위스키 · 사케 · 피노누아 · 에일',
        kinds: ['블렌디드위스키', '일본위스키', '일본술', '에일', '레드와인'],
        keywords: ['야키토리', '꼬치', '구이', '닭', '이자카야'],
        taste: { 바디: [2, 4], 당도: [1, 2], 감칠맛: [3, 5] } },
      { id: 'tempura', label: '튀김 · 덴푸라', icon: '🍤', desc: '스파클링 · 드라이 화이트 · 라거 · 진',
        kinds: ['스파클링와인', '화이트와인', '라거', '진', '일본술'],
        keywords: ['튀김', '덴푸라', '가라아게', '피시앤칩스', '새우튀김'],
        taste: { 산도: [4, 5], 당도: [1, 2], '탄산·청량': [4, 5], 드라이: [4, 5] } },
      { id: 'nabe', label: '나베 · 전골', icon: '🍲', desc: '감칠맛 준마이 사케 · 약주 · 부드러운 화이트',
        kinds: ['일본술', '약주', '청주', '화이트와인', '증류주'],
        keywords: ['나베', '전골', '스키야키', '샤브샤브', '국물', '어묵탕'],
        taste: { 감칠맛: [3, 5], 바디: [2, 4], 당도: [1, 2] } },
      { id: 'unagi', label: '장어구이 · 덮밥', icon: '🍱', desc: '숙성 사케 · 피노누아 · 오크 샤르도네 · 셰리 위스키',
        kinds: ['일본술', '레드와인', '화이트와인', '싱글몰트위스키', '약주'],
        keywords: ['장어', '우나기', '덮밥', '데리야키', '민물장어'],
        taste: { 바디: [3, 5], 감칠맛: [4, 5], 여운: [3, 5], 당도: [2, 3] } },
      { id: 'ramen', label: '라멘 · 우동 · 소바', icon: '🍜', desc: '라거 · 하이볼 · 깔끔한 혼죠조 사케 · 증류주',
        kinds: ['라거', '일본술', '하이볼', '블렌디드위스키', '증류주'],
        keywords: ['라멘', '우동', '소바', '면요리', '돈코츠'],
        taste: { '탄산·청량': [4, 5], 깔끔함: [4, 5], 당도: [1, 2] } },
    ],
  },
  {
    id: 'korean',
    label: '한식 · 안주',
    icon: '🥘',
    subs: [
      { id: 'jeon', label: '전 · 부침개', icon: '🥞', desc: '막걸리 · 약주 · 드라이 스파클링',
        kinds: ['발효주', '약주', '청주', '스파클링와인', '화이트와인'],
        keywords: ['전', '파전', '부침', '빈대떡', '굴전', '튀김'],
        taste: { '곡물·누룩': [3, 5], 산미: [3, 5], 산도: [4, 5] } },
      { id: 'bossam', label: '보쌈 · 족발', icon: '🍖', desc: '증류식 소주 · 막걸리 · 피노누아 · 로제',
        kinds: ['증류주', '발효주', '약주', '레드와인', '로제와인'],
        keywords: ['보쌈', '족발', '수육', '돼지', '편육'],
        taste: { 깔끔함: [3, 5], 산도: [3, 5], 바디: [2, 4] } },
      { id: 'bulgogi', label: '불고기 · 갈비찜', icon: '🥘', desc: '부드러운 메를로 · 말벡 · 오크 소주 · 버번',
        kinds: ['레드와인', '증류주', '버번위스키', '약주'],
        keywords: ['불고기', '양념 소 갈비', '갈비찜', '떡갈비', '소고기'],
        taste: { 바디: [3, 5], 당도: [1, 3], 타닌: [2, 4] } },
      { id: 'spicy_kr', label: '제육 · 매운 볶음', icon: '🌶️', desc: '달콤한 리슬링 · 모스카토 · 막걸리 · 라거',
        kinds: ['화이트와인', '발효주', '라거', '로제와인', '스파클링와인'],
        keywords: ['제육', '제육 불고기', '매운', '볶음', '주꾸미', '낙지볶음'],
        taste: { 당도: [2, 5], 산도: [3, 5], 단맛: [3, 5] } },
      { id: 'tteokbokki', label: '떡볶이 · 분식', icon: '🍢', desc: '스파클링 · 모스카토 · 막걸리 · 에일 · 사이더',
        kinds: ['스파클링와인', '발효주', '라거', '사이더', '로제와인'],
        keywords: ['떡볶이', '분식', '순대', '어묵', '매콤'],
        taste: { 당도: [2, 4], '탄산·청량': [4, 5], 산도: [3, 5] } },
      { id: 'dakbal', label: '닭발 · 매운 국물안주', icon: '🔥', desc: '증류식 소주 · 막걸리 · 라거 · 오프드라이 화이트',
        kinds: ['증류주', '발효주', '라거', '화이트와인'],
        keywords: ['닭발', '닭볶음탕', '찌개', '매운탕', '해물탕', '국물'],
        taste: { 깔끔함: [4, 5], '탄산·청량': [4, 5], 당도: [2, 4] } },
      { id: 'yukhoe', label: '육회 · 육사시미', icon: '🥩', desc: '증류식 소주 · 약주 · 샴페인 · 피노누아',
        kinds: ['증류주', '약주', '스파클링와인', '레드와인', '일본술'],
        keywords: ['육회', '육사시미', '카르파치오', '타르타르', '생고기'],
        taste: { 깔끔함: [4, 5], 산도: [3, 5], 바디: [2, 3], 당도: [1, 2] } },
    ],
  },
  {
    id: 'chinese',
    label: '중식 · 아시안',
    icon: '🥟',
    subs: [
      { id: 'mala', label: '마라 · 사천요리', icon: '🌶️', desc: '백주(고량주) · 오프드라이 화이트 · IPA · 라거',
        kinds: ['중국술', '화이트와인', '에일', '라거', '스파클링와인'],
        keywords: ['마라', '마라탕', '마라샹궈', '사천', '훠궈', '향신료'],
        taste: { 향화려함: [4, 5], 당도: [2, 4], '홉·향': [3, 5] } },
      { id: 'tangsuyuk', label: '탕수육 · 깐풍기', icon: '🍗', desc: '연태고량주 · 스파클링 · 라거 · 리슬링',
        kinds: ['중국술', '스파클링와인', '라거', '화이트와인'],
        keywords: ['탕수육', '깐풍기', '유린기', '중식', '튀김'],
        taste: { 산도: [4, 5], '탄산·청량': [4, 5] } },
      { id: 'dongpo', label: '동파육 · 중식 고기', icon: '🍖', desc: '고량주 · 묵직한 레드 · 셰리 위스키 · 소흥주',
        kinds: ['중국술', '레드와인', '싱글몰트위스키', '브랜디'],
        keywords: ['동파육', '어향육사', '고추잡채', '중식', '돼지'],
        taste: { 바디: [4, 5], 여운: [4, 5], 스파이시: [3, 5] } },
      { id: 'lamb_skewer', label: '양꼬치 · 향신료', icon: '🍢', desc: '중국술(백주) · 라거 · 쉬라즈 · 스파이시 럼',
        kinds: ['중국술', '라거', '레드와인', '에일'],
        keywords: ['양꼬치', '양고기', '쯔란', '향신료', '구이'],
        taste: { 스파이시: [3, 5], '탄산·청량': [4, 5], 바디: [3, 5] } },
      { id: 'dimsum', label: '딤섬 · 만두', icon: '🥟', desc: '샴페인 · 맑은 사케 · 약주 · 라거 · 화이트',
        kinds: ['스파클링와인', '일본술', '화이트와인', '라거', '중국술'],
        keywords: ['딤섬', '만두', '교자', '샤오롱바오', '중식'],
        taste: { 산도: [3, 5], 깔끔함: [4, 5], 바디: [1, 3], 당도: [1, 2] } },
      { id: 'asian', label: '태국 · 베트남 요리', icon: '🍜', desc: '소비뇽 블랑 · 리슬링 · 로제 · 라거 · 진',
        kinds: ['화이트와인', '로제와인', '라거', '진'],
        keywords: ['아시안', '태국', '베트남', '팟타이', '쌀국수', '커리', '고수'],
        taste: { 산도: [4, 5], 시트러스: [4, 5], 당도: [2, 3] } },
    ],
  },
  {
    id: 'cheese',
    label: '치즈',
    icon: '🧀',
    subs: [
      { id: 'soft_cheese', label: '브리 · 까망베르', icon: '🧀', desc: '샤르도네 · 샴페인 · 피노누아',
        kinds: ['화이트와인', '스파클링와인', '레드와인'],
        keywords: ['브리', '까망베르', '연성 치즈', '크림 치즈', '치즈'],
        taste: { 산도: [3, 5], 바디: [2, 4], 당도: [1, 2] } },
      { id: 'hard_cheese', label: '숙성 치즈 · 파르미지아노', icon: '🧀', desc: '바롤로 · 까베르네 · 싱글몰트 · 꼬냑',
        kinds: ['레드와인', '싱글몰트위스키', '브랜디', '주정강화와인'],
        keywords: ['파르미지아노', '파마산', '고다', '체다', '숙성 치즈', '치즈'],
        taste: { 바디: [4, 5], 여운: [4, 5], 타닌: [3, 5], 당도: [1, 2] } },
      { id: 'blue_cheese', label: '블루치즈 · 고르곤졸라', icon: '🧀', desc: '포트와인 · 소테른/디저트 · 셰리 위스키 · 꼬냑',
        kinds: ['주정강화와인', '디저트와인', '싱글몰트위스키', '브랜디'],
        keywords: ['블루치즈', '고르곤졸라', '로크포르', '치즈', '꿀'],
        taste: { 당도: [4, 5], 단맛: [4, 5], 바디: [4, 5] } },
      { id: 'fresh_cheese', label: '리코타 · 페타 · 염소치즈', icon: '🥗', desc: '소비뇽 블랑 · 로제 · 스파클링 · 진',
        kinds: ['화이트와인', '로제와인', '스파클링와인', '진'],
        keywords: ['리코타', '페타', '고트', '염소치즈', '부라타', '모짜렐라'],
        taste: { 산도: [4, 5], 당도: [1, 2], 바디: [1, 3] } },
    ],
  },
  {
    id: 'western',
    label: '양식',
    icon: '🍝',
    subs: [
      { id: 'tomato_pasta', label: '토마토 파스타 · 피자', icon: '🍕', desc: '산지오베제/이탈리아 레드 · 로제 · 라거',
        kinds: ['레드와인', '로제와인', '스파클링와인', '라거'],
        keywords: ['파스타', '피자', '토마토', '볼로네제', '마르게리타'],
        taste: { 산도: [4, 5], 바디: [3, 4], 당도: [1, 2] } },
      { id: 'cream_pasta', label: '크림 · 오일 파스타', icon: '🍝', desc: '오크 샤르도네 · 피노그리지오 · 스파클링',
        kinds: ['화이트와인', '스파클링와인'],
        keywords: ['크림 파스타', '오일 파스타', '까르보나라', '봉골레', '알리오'],
        taste: { 산도: [3, 5], 바디: [3, 4], 당도: [1, 2] } },
      { id: 'risotto', label: '리조또 · 버섯 요리', icon: '🍄', desc: '피노누아 · 네비올로 · 오크 샤르도네 · 사케',
        kinds: ['레드와인', '화이트와인', '일본술'],
        keywords: ['리조또', '버섯', '트러플', '포르치니', '뇨끼'],
        taste: { 바디: [3, 4], 감칠맛: [4, 5], 여운: [3, 5], 당도: [1, 2] } },
      { id: 'salad', label: '샐러드 · 카나페 · 브루스케타', icon: '🥗', desc: '소비뇽 블랑 · 프로세코 · 로제 · 진토닉',
        kinds: ['화이트와인', '스파클링와인', '로제와인', '진', '내츄럴와인'],
        keywords: ['샐러드', '카나페', '브루스케타', '애피타이저', '식전', '브런치'],
        taste: { 산도: [4, 5], 바디: [1, 2], 당도: [1, 2], 깔끔함: [4, 5] } },
      { id: 'gambas', label: '감바스 · 타파스', icon: '🍤', desc: '까바 · 화이트 · 로제 · 드라이 셰리 · 진',
        kinds: ['스파클링와인', '화이트와인', '로제와인', '주정강화와인', '진'],
        keywords: ['감바스', '타파스', '올리브오일', '바게트', '스페인'],
        taste: { 산도: [4, 5], 바디: [2, 3], 당도: [1, 2] } },
    ],
  },
  {
    id: 'seafood',
    label: '해산물',
    icon: '🦐',
    subs: [
      { id: 'oyster', label: '생굴 · 조개', icon: '🦪', desc: '샤블리 · 소비뇽 블랑 · 샴페인 · 진',
        kinds: ['화이트와인', '스파클링와인', '일본술', '진'],
        keywords: ['굴', '생굴', '오이스터', '조개', '바지락', '가리비'],
        taste: { 산도: [4, 5], 당도: [1, 2], 드라이: [4, 5] } },
      { id: 'lobster', label: '랍스터 · 새우 · 전복', icon: '🦞', desc: '오크 샤르도네 · 샴페인 · 준마이다이긴죠',
        kinds: ['화이트와인', '스파클링와인', '일본술', '로제와인'],
        keywords: ['랍스터', '바닷가재', '전복', '새우', '꽃게', '대게', '갑각류'],
        taste: { 바디: [3, 4], 산도: [3, 5], 여운: [4, 5], 당도: [1, 2] } },
      { id: 'salmon', label: '연어 · 참치', icon: '🐟', desc: '피노누아 · 로제 · 샤르도네 · 사케 · 보드카',
        kinds: ['화이트와인', '로제와인', '레드와인', '일본술', '보드카'],
        keywords: ['연어', '참치', '마구로', '생선', '해산물'],
        taste: { 산도: [3, 5], 바디: [2, 3], 당도: [1, 2], 깔끔함: [4, 5] } },
      { id: 'grilled_fish', label: '구운 생선 · 해물찜', icon: '🐟', desc: '바디감 있는 화이트 · 준마이 · 증류식 소주',
        kinds: ['화이트와인', '일본술', '증류주', '약주'],
        keywords: ['생선구이', '구운 생선', '흰살 생선', '해물찜', '아구찜'],
        taste: { 산도: [3, 5], 바디: [3, 4], 당도: [1, 2] } },
      { id: 'octopus', label: '문어 · 오징어 숙회', icon: '🐙', desc: '알바리뇨 · 스파클링 · 드라이 사케 · 증류식 소주',
        kinds: ['화이트와인', '스파클링와인', '일본술', '증류주', '약주'],
        keywords: ['문어', '오징어', '숙회', '쭈꾸미', '낙지', '한치'],
        taste: { 산도: [4, 5], 깔끔함: [4, 5], 바디: [1, 3], 당도: [1, 2] } },
    ],
  },
  {
    id: 'snack',
    label: '스낵 · 홈파티',
    icon: '🥨',
    subs: [
      { id: 'taco', label: '타코 · 나초 · 멕시칸', icon: '🌮', desc: '데킬라 · 메즈칼 · 라거 · IPA · 하이볼',
        kinds: ['데킬라', '메즈칼', '라거', '에일', '하이볼'],
        keywords: ['타코', '나초', '멕시칸', '브리또', '퀘사디아', '살사'],
        taste: { 시트러스: [4, 5], '탄산·청량': [4, 5], 스파이시: [3, 5] } },
      { id: 'chips', label: '감자칩 · 팝콘 · 프레첼', icon: '🥨', desc: '스파클링 · 라거 · 하이볼 · 보드카',
        kinds: ['스파클링와인', '라거', '하이볼', '보드카', '사이더'],
        keywords: ['감자칩', '팝콘', '프레첼', '스낵', '과자', '크래커'],
        taste: { '탄산·청량': [4, 5], 산도: [4, 5], 깔끔함: [4, 5] } },
      { id: 'nuts', label: '견과류 · 올리브', icon: '🥜', desc: '위스키 · 브랜디 · 진 · 포트/셰리',
        kinds: ['싱글몰트위스키', '블렌디드위스키', '버번위스키', '브랜디', '진', '주정강화와인'],
        keywords: ['견과류', '올리브', '아몬드', '피스타치오', '호두'],
        taste: { '오크·바디': [3, 5], 여운: [4, 5] } },
      { id: 'jerky', label: '육포 · 건어물 · 먹태', icon: '🦑', desc: '버번 · 블렌디드 위스키 · 라거 · 증류식 소주',
        kinds: ['버번위스키', '블렌디드위스키', '라거', '증류주', '하이볼'],
        keywords: ['육포', '건어물', '먹태', '노가리', '쥐포', '오징어'],
        taste: { 스파이시: [3, 5], '탄산·청량': [4, 5], 바디: [3, 5] } },
    ],
  },
  {
    id: 'dessert',
    label: '과일 · 디저트',
    icon: '🍰',
    subs: [
      { id: 'chocolate', label: '다크 초콜릿 · 브라우니', icon: '🍫', desc: '셰리 싱글몰트 · 포트와인 · 다크 럼 · 꼬냑 · 스타우트',
        kinds: ['싱글몰트위스키', '주정강화와인', '럼', '브랜디', '에일'],
        keywords: ['다크 초콜릿', '초콜릿', '브라우니', '카카오', '가나슈'],
        taste: { 바디: [4, 5], 단맛: [3, 5], '오크·바디': [4, 5], '오크·숙성': [4, 5] } },
      { id: 'cake', label: '케이크 · 타르트', icon: '🍰', desc: '모스카토 · 디저트와인 · 크림/커피 리큐르 · 로제',
        kinds: ['디저트와인', '스파클링와인', '리큐르', '로제와인', '주정강화와인'],
        keywords: ['케이크', '타르트', '마카롱', '페이스트리', '디저트'],
        taste: { 당도: [4, 5], '크림·디저트': [3, 5] } },
      { id: 'cheesecake', label: '치즈케이크 · 티라미수', icon: '🍮', desc: '디저트와인 · 커피 리큐르 · 셰리 · 다크 럼',
        kinds: ['디저트와인', '리큐르', '주정강화와인', '럼', '브랜디'],
        keywords: ['치즈케이크', '티라미수', '크렘브륄레', '푸딩', '크림'],
        taste: { 당도: [3, 5], '크림·디저트': [4, 5], 바디: [3, 5] } },
      { id: 'fruit', label: '생과일 · 베리', icon: '🍓', desc: '스파클링 · 모스카토 · 화이트 · 과일 리큐르 · 사이더',
        kinds: ['스파클링와인', '화이트와인', '로제와인', '리큐르', '사이더'],
        keywords: ['생과일', '딸기', '복숭아', '멜론', '과일'],
        taste: { 당도: [3, 5], '과일·꽃': [4, 5] } },
      { id: 'icecream', label: '아이스크림 · 젤라또', icon: '🍨', desc: '크림 리큐르 · 모스카토 · 포트와인 · 아포가토용 커피 리큐르',
        kinds: ['리큐르', '디저트와인', '주정강화와인', '스파클링와인', '럼'],
        keywords: ['아이스크림', '젤라또', '소르베', '빙수', '샤베트'],
        taste: { 당도: [4, 5], '크림·디저트': [4, 5], 단맛: [4, 5] } },
    ],
  },
];

export const DRINK_TREE = [
  {
    id: 'wine',
    label: '와인',
    icon: '🍷',
    category: 'wine',
    subs: [
      { id: 'red', kind: '레드와인', label: '레드와인', icon: '🍷', desc: '풍부한 타닌과 과실미' },
      { id: 'white', kind: '화이트와인', label: '화이트와인', icon: '🥂', desc: '산뜻한 산미와 시트러스' },
      { id: 'champagne', kind: '스파클링와인', subFilter: 'champagne', label: '샴페인', icon: '🍾', desc: '프랑스 샹파뉴 정통 기포와 브리오슈' },
      { id: 'sparkling', kind: '스파클링와인', label: '스파클링와인', icon: '✨', desc: '청량한 버블 · 프로세코 · 까바' },
      { id: 'rose', kind: '로제와인', label: '로제와인', icon: '🌸', desc: '화사한 베리와 가벼운 바디' },
      { id: 'natural', kind: '내츄럴와인', label: '내츄럴와인', icon: '🌿', desc: '자연 발효의 개성 있는 풍미' },
      { id: 'fortified', kind: '주정강화와인', label: '포트 · 셰리', icon: '🏺', desc: '농밀한 건과일과 깊은 여운' },
      { id: 'sweet_wine', kind: '디저트와인', subFilter: 'sweet_wine', label: '스위트 · 모스카토', icon: '🍯', desc: '꿀·복숭아처럼 달콤한 한 잔' },
      { id: 'nonalc', kind: '논알콜와인', label: '논알콜와인', icon: '🍇', desc: '부담 없이 즐기는 무알콜' },
    ],
  },
  {
    id: 'whisky',
    label: '위스키',
    icon: '🥃',
    category: 'whisky',
    subs: [
      { id: 'singlemalt', kind: '싱글몰트위스키', label: '싱글몰트', icon: '🥃', desc: '증류소 고유의 몰트·오크 개성' },
      { id: 'sherry_whisky', kind: '싱글몰트위스키', subFilter: 'sherry_whisky', label: '셰리 위스키', icon: '🍒', desc: '건과일·초콜릿의 진한 셰리 캐스크' },
      { id: 'peat', kind: '싱글몰트위스키', subFilter: 'peat', label: '피트 · 아일라', icon: '🔥', desc: '강렬한 스모크·피트·바다 내음' },
      { id: 'bourbon', kind: '버번위스키', subFilter: 'bourbon', label: '버번 위스키', icon: '🌽', desc: '달콤한 바닐라·카라멜·오크' },
      { id: 'rye', kind: '버번위스키', subFilter: 'rye', label: '라이 위스키', icon: '🌾', desc: '알싸한 호밀 스파이스와 드라이함' },
      { id: 'blended', kind: '블렌디드위스키', label: '블렌디드', icon: '🧊', desc: '부드러운 밸런스와 하이볼' },
      { id: 'japanese', kind: '일본위스키', label: '재패니즈 위스키', icon: '🗾', desc: '섬세하고 우아한 밸런스' },
      { id: 'irish', kind: '블렌디드위스키', subFilter: 'irish', label: '아이리시 위스키', icon: '☘️', desc: '3회 증류의 매끄럽고 가벼운 목넘김' },
    ],
  },
  {
    id: 'gin_vodka',
    label: '진 · 보드카',
    icon: '🍸',
    category: 'gin_vodka',
    subs: [
      { kind: '진', label: '진 (Gin)', icon: '🌿', desc: '주니퍼·시트러스 보태니컬' },
      { kind: '보드카', label: '보드카 (Vodka)', icon: '❄️', desc: '잡미 없이 깔끔·크리미한 순수함' },
    ],
  },
  {
    id: 'rum_tequila',
    label: '럼 · 데킬라',
    icon: '🏝️',
    category: 'rum_tequila',
    subs: [
      { kind: '럼', label: '럼 (Rum)', icon: '🥥', desc: '사탕수수·당밀·열대과일·바닐라' },
      { kind: '데킬라', label: '데킬라', icon: '🌵', desc: '100% 블루 아가베와 라임' },
      { kind: '메즈칼', label: '메즈칼', icon: '🔥', desc: '화덕에 구운 스모키 아가베' },
    ],
  },
  {
    id: 'brandy_liqueur',
    label: '브랜디 · 리큐르',
    icon: '🍹',
    category: 'brandy_liqueur',
    subs: [
      { kind: '브랜디', label: '브랜디 · 꼬냑', icon: '🍇', desc: '우아한 건과일과 란시오 여운' },
      { kind: '리큐르', label: '리큐르', icon: '🍊', desc: '과일·허브·크림·커피 홈텐딩' },
      { kind: '버무스', label: '버무스 · 식전주', icon: '🫒', desc: '허브·비터 아페리티프' },
      { kind: '하이볼', label: '하이볼 · RTD', icon: '🍋', desc: '바로 따서 마시는 청량감' },
    ],
  },
  {
    id: 'sake_baijiu',
    label: '사케 · 중국술',
    icon: '🍶',
    category: 'sake',
    subs: [
      { kind: '일본술', label: '사케 (일본술)', icon: '🍶', desc: '화려한 긴죠향과 깔끔한 키레' },
      { kind: '중국술', label: '백주 · 고량주', icon: '🐉', desc: '파인애플·곡물의 진한 여운' },
    ],
  },
  {
    id: 'beer',
    label: '맥주 · 사이더',
    icon: '🍺',
    category: 'beer',
    subs: [
      { kind: '라거', label: '라거 · 필스너', icon: '🍺', desc: '시원한 탄산과 깔끔한 목넘김' },
      { kind: '에일', label: 'IPA · 에일 · 스타우트', icon: '🌾', desc: '화사한 홉향부터 진한 흑맥주' },
      { kind: '사워', label: '사워 · 프루트', icon: '🍒', desc: '상큼·짜릿한 과일 산미' },
      { kind: '사이더', label: '사이더', icon: '🍏', desc: '사과 발효의 상쾌한 청량감' },
    ],
  },
  {
    id: 'korean',
    label: '전통주 · 우리술',
    icon: '🏺',
    category: 'korean',
    subs: [
      { kind: '증류주', label: '증류식 소주', icon: '🥃', desc: '깔끔한 쌀 증류 · 오크 숙성' },
      { kind: '발효주', label: '막걸리 · 탁주', icon: '🥣', desc: '구수한 누룩과 부드러운 바디' },
      { kind: '약주', label: '약주 · 청주', icon: '🍶', desc: '맑고 은은한 곡물 감칠맛' },
      { kind: '미드', label: '미드 (벌꿀술)', icon: '🍯', desc: '천연 벌꿀의 화사한 달콤함' },
    ],
  },
];

export const FAVORITE_AROMAS = [
  { id: 'citrus', label: '상큼 시트러스', icon: '🍋', sub: '레몬 · 라임 · 자몽 · 유자',
    match: ['레몬', '라임', '자몽', '오렌지', '유자', '시트러스', '레몬·라임', '라임·시트러스', '자몽·시트러스', '유자·감귤', '오렌지필'] },
  { id: 'stone_fruit', label: '복숭아 · 살구', icon: '🍑', sub: '달큰하고 부드러운 핵과향',
    match: ['복숭아', '살구', '살구·복숭아', '복숭아·자두'] },
  { id: 'orchard', label: '사과 · 배', icon: '🍏', sub: '청량한 과수원 과실향',
    match: ['사과', '청사과', '배', '사과·배', '배·사과', '청포도', '포도·머스캣', '참외·멜론', '멜론'] },
  { id: 'red_berry', label: '딸기 · 체리', icon: '🍓', sub: '화사한 붉은 베리향',
    match: ['딸기', '체리', '라즈베리', '딸기·라즈베리', '베리·라즈베리', '베리·체리', '석류·크랜베리'] },
  { id: 'dark_berry', label: '블랙베리 · 자두', icon: '🫐', sub: '진하고 농축된 검은 과실',
    match: ['블랙베리', '자두', '자두·프룬', '카시스·베리', '카시스·블루베리', '베리·복분자', '건포도·셰리', '건포도·건과일', '잼', '포도'] },
  { id: 'tropical', label: '열대과일', icon: '🍍', sub: '파인애플 · 망고 · 코코넛',
    match: ['파인애플', '망고', '바나나', '코코넛', '망고·열대과일', '파인애플·망고', '파인애플·열대', '리치·패션프루트'] },
  { id: 'floral', label: '꽃 · 플로럴', icon: '🌸', sub: '흰 꽃 · 장미 · 엘더플라워',
    match: ['흰 꽃', '장미', '아카시아', '엘더플라워', '라벤더', '바이올렛', '바이올렛·제비꽃', '꽃·헤더', '꽃·플로럴', '엘더플라워·꽃', '장미·라벤더', '국화·흰 꽃'] },
  { id: 'herb', label: '허브 · 주니퍼', icon: '🌿', sub: '민트 · 솔잎 · 보태니컬',
    match: ['허브', '주니퍼', '민트', '로즈마리', '솔잎·유칼립투스', '솔잎·허브', '민트·허브', '허브·민트', '바질·타임', '오이', '풀', '약초·비터', '녹차·홍차', '녹차·산초', '구운 아가베'] },
  { id: 'vanilla', label: '바닐라 · 크림', icon: '🍦', sub: '부드럽고 크리미한 달콤함',
    match: ['바닐라', '우유', '크림·우유', '크림·치즈', '요거트', '요거트·유산균', '감자·크리미', '오크·바닐라'] },
  { id: 'honey', label: '꿀 · 카라멜', icon: '🍯', sub: '달콤한 꿀 · 토피 · 흑설탕',
    match: ['꿀', '카라멜', '카라멜·토피', '카라멜·꿀', '꿀·아몬드', '흑설탕', '사탕수수·당밀'] },
  { id: 'oak', label: '오크 · 우디', icon: '🪵', sub: '숙성된 오크통 · 나무향',
    match: ['오크', '토스트 오크', '오크·나무', '오크·바닐라', '오크·스파이스', '나무', '삼나무(다루)'] },
  { id: 'choco', label: '초콜릿 · 커피', icon: '🍫', sub: '진한 카카오 · 에스프레소',
    match: ['초콜릿', '초콜릿·카카오', '초콜릿·커피', '커피', '커피·에스프레소'] },
  { id: 'nutty', label: '견과 · 곡물', icon: '🥜', sub: '아몬드 · 몰트 · 쌀 · 브리오슈',
    match: ['아몬드', '견과류', '아몬드·견과류', '아몬드·헤이즐넛', '견과류·밤', '빵', '빵·비스킷', '몰트·곡물', '밀·곡물', '호밀·빵', '갓 지은 밥', '누룩', '누룩(코지)'] },
  { id: 'spice', label: '스파이스 · 후추', icon: '🌶️', sub: '시나몬 · 후추 · 생강 · 정향',
    match: ['향신료', '시나몬', '후추', '생강', '정향·후추', '정향·육두구', '정향·스파이스', '카다멈·정향', '후추·칠리', '시나몬·스파이스', '시나몬·생강', '스파이스·생강', '아니스·감초'] },
  { id: 'smoke', label: '스모크 · 피트', icon: '🔥', sub: '피트 훈연 · 가죽 · 미네랄',
    match: ['피트 스모크', '요오드·정로환', '스모크·화덕', '스모크·구운향', '가죽', '시가', '시가·란시오', '바다소금', '미네랄', '미네랄·청량', '미네랄·소금', '돌·자갈', '흙', '흙·어시'] },
];

export const TASTE_INTENTS = [
  { id: 'sweet', icon: '🍯', label: '달콤하고 부드러운 술', badge: '🍯 달콤·부드러운',
    keywords: ['달달', '달콤', '스위트', '단맛', 'sweet'],
    taste: { 당도: [4, 5], 단맛: [4, 5] } },
  { id: 'crisp', icon: '🍋', label: '상큼하고 청량한 술', badge: '🍋 상큼·청량한',
    keywords: ['상큼', '산미', '청량', '시원', '신맛', '짜릿'],
    taste: { 산도: [4, 5], 산미: [4, 5], '탄산·청량': [4, 5], 시트러스: [4, 5] } },
  { id: 'bold', icon: '🪵', label: '묵직하고 진한 술', badge: '🪵 묵직·풀바디',
    keywords: ['묵직', '풀바디', '진한', '무거운', '헤비'],
    taste: { 바디: [4, 5], '오크·바디': [4, 5], 여운: [4, 5] } },
  { id: 'light', icon: '🍃', label: '가볍고 산뜻한 술', badge: '🍃 가볍고 산뜻한',
    keywords: ['가벼운', '가볍', '라이트', '산뜻', '순한', '입문'],
    taste: { 바디: [1, 2], '오크·바디': [1, 2], 알코올감: [1, 2] } },
  { id: 'dry', icon: '🧊', label: '드라이하고 깔끔한 술', badge: '🧊 드라이·깔끔한',
    keywords: ['드라이', '깔끔', '안단', '단맛없', '깨끗', 'dry'],
    taste: { 당도: [1, 2], 단맛: [1, 2], 드라이: [4, 5], 깔끔함: [4, 5] } },
  { id: 'smooth', icon: '🥛', label: '부드럽고 크리미한 술', badge: '🥛 부드러운·크리미',
    keywords: ['부드러', '크리미', '실키', '목넘김'],
    taste: { 부드러움: [4, 5], '크림·디저트': [4, 5] } },
  { id: 'spicy', icon: '🌶️', label: '스파이시하고 알싸한 술', badge: '🌶️ 스파이시',
    keywords: ['스파이시', '알싸', '매콤', '후추', '향신료'],
    taste: { 스파이시: [4, 5], 스파이스: [4, 5] } },
  { id: 'bitter', icon: '🌿', label: '쌉싸름하고 개성 있는 술', badge: '🌿 쌉싸름·비터',
    keywords: ['쌉싸름', '씁쓸', '비터', '쓴맛', '약초'],
    taste: { 비터: [4, 5], '허브·비터': [4, 5], 쓴맛: [4, 5] } },
];

export function loadRecentSearches(safeGet) {
  try {
    const raw = JSON.parse(safeGet(RECENT_SEARCH_KEY, '[]'));
    return Array.isArray(raw) ? raw.filter(x => typeof x === 'string' && x.trim()).slice(0, RECENT_SEARCH_MAX) : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(q, safeGet, safeSet) {
  const clean = String(q || '').trim();
  if (!clean) return loadRecentSearches(safeGet);
  const next = [clean, ...loadRecentSearches(safeGet).filter(x => x !== clean)].slice(0, RECENT_SEARCH_MAX);
  safeSet(RECENT_SEARCH_KEY, JSON.stringify(next));
  return next;
}

export function removeRecentSearch(q, safeGet, safeSet) {
  const next = loadRecentSearches(safeGet).filter(x => x !== q);
  safeSet(RECENT_SEARCH_KEY, JSON.stringify(next));
  return next;
}

export function clearRecentSearches(safeSet) {
  safeSet(RECENT_SEARCH_KEY, '[]');
  return [];
}

const RE_PEAT = /피트|peat|아일라|islay|아드벡|ardbeg|라프로익|laphroaig|라가불린|lagavulin|옥토모어|octomore|포트샬롯|port\s*charlotte|킬호만|kilchoman|탈리스커|talisker|보모어|bowmore|쿨일라|caol\s*ila|부나하벤|bunnahabhain|브룩라디|bruichladdich|스모크헤드|빅\s*피트|빅피트/i;
const RE_RYE = /라이\s*위스키|라이$|\brye\b|라이\s*\d|불렛\s*라이|우드포드.*라이|와일드\s*터키.*라이|미처스.*라이|사제락|sazerac|휘슬피그|whistlepig|템플턴|templeton|노브\s*크릭.*라이|올드\s*포레스터.*라이|잭\s*다니엘.*라이|라이\s*캐스크/i;
const RE_BOURBON = /버번|bourbon|테네시|tennessee|잭\s*다니엘|jack\s*daniel|와일드\s*터키|wild\s*turkey|메이커스|maker'?s|버팔로\s*트레이스|buffalo\s*trace|우드포드|woodford|짐\s*빔|jim\s*beam|노브\s*크릭|knob\s*creek|일라이저|elijah|포\s*로지스|four\s*roses|에반\s*윌리엄스|블랜튼|blanton|이글\s*레어|eagle\s*rare|불렛|bulleit|올드\s*포레스터|러셀|russell/i;
const RE_SHERRY_WHISKY = /셰리|쉐리|sherry|올로로소|oloroso|페드로\s*히메네즈|\bpx\b|글렌드로낙|glendronach|글렌알라키|glenallachie|맥캘란|macallan|아벨라워|aberlour|탐두|tamdhu|글렌파클라스|glenfarclas|카발란\s*솔리스트\s*셰리/i;
const RE_IRISH = /아이리시|irish|제임슨|jameson|부쉬밀|bushmills|레드브레스트|redbreast|미들턴|midleton|티링|teeling|스팟|green\s*spot|yellow\s*spot|툴라모어|tullamore|프로퍼\s*트웰브|코너맥/i;
const RE_CHAMPAGNE = /샴페인|champagne|돔\s*페리뇽|dom\s*p[eé]rignon|크루그|krug|모엣|mo[eë]t|뵈브\s*클리코|veuve\s*clicquot|볼랭저|bollinger|루이나|ruinart|페리에\s*주에|perrier|로랑\s*페리에|파이퍼\s*하이직|폴\s*로저|테탕저|taittinger|살롱|salon|앙드레\s*끌루에|드라피에|빌까르|고세|gosset|떼땅져/i;
const RE_SWEET_WINE = /모스카토|moscato|아이스와인|ice\s*wine|소테른|sauternes|토카이|tokaj|귀부|스위트|sweet|다스티|d'?asti|아스티|asti|브라케토|brachetto|리슬링\s*아우스레제|베렌아우스레제|트로켄베렌/i;

function normalizeKindAlias(k) {
  const s = String(k || '').trim();
  if (s === '레드') return '레드와인';
  if (s === '화이트') return '화이트와인';
  if (s === '스파클링') return '스파클링와인';
  if (s === '로제') return '로제와인';
  return s;
}

/**
 * HARD FILTER for drink-type ('kind') selections.
 * Guarantees e.g. selecting "싱글몰트" ONLY returns single malts, never red wine or moscato.
 */
export function matchesDrinkBoost(w, boost, { getMergedFlavor, getItemCategory } = {}) {
  if (!boost || boost.type !== 'kind') return true;
  const k = normalizeKindAlias(w.kind);
  const cat = getItemCategory ? getItemCategory(w) : (w.category || 'wine');
  const txt = `${w.name || ''} ${w.en || ''} ${w.kind || ''} ${w.region || ''} ${w.country || ''}`;

  if (boost.subFilter) {
    const isWhisky = cat === 'whisky' || /위스키/.test(k);
    if (boost.subFilter === 'peat') {
      if (!isWhisky) return false;
      if (RE_PEAT.test(txt)) return true;
      const flav = getMergedFlavor?.(w, null, true);
      if (flav?.aromas?.size) {
        const top3 = [...flav.aromas.entries()].sort((a, b) => (b[1].intensity || 0) - (a[1].intensity || 0)).slice(0, 3);
        return top3.some(([nm, info]) => (info.intensity || 0) >= 2 && /피트|스모크|스모키|훈연/.test(nm));
      }
      return false;
    }
    if (boost.subFilter === 'rye') {
      return isWhisky && RE_RYE.test(txt);
    }
    if (boost.subFilter === 'bourbon') {
      if (!isWhisky) return false;
      const isPureRye = RE_RYE.test(`${w.name || ''} ${w.en || ''}`) && !/버번|bourbon/i.test(`${w.name || ''} ${w.en || ''}`);
      if (isPureRye) return false;
      return k === '버번위스키' || RE_BOURBON.test(txt);
    }
    if (boost.subFilter === 'sherry_whisky') {
      return isWhisky && RE_SHERRY_WHISKY.test(txt);
    }
    if (boost.subFilter === 'irish') {
      return isWhisky && RE_IRISH.test(txt);
    }
    if (boost.subFilter === 'champagne') {
      return (k === '스파클링와인' || cat === 'wine') && RE_CHAMPAGNE.test(txt);
    }
    if (boost.subFilter === 'sweet_wine') {
      if (k === '디저트와인') return true;
      if (cat !== 'wine') return false;
      if (RE_SWEET_WINE.test(txt)) return true;
      const flav = getMergedFlavor?.(w, null, true);
      return Number(flav?.taste?.['당도']?.val || 0) >= 4;
    }
  }

  if (boost.kind) {
    return k === normalizeKindAlias(boost.kind);
  }
  if (boost.kinds && boost.kinds.length) {
    const allowed = new Set(boost.kinds.map(normalizeKindAlias));
    if (allowed.has(k)) return true;
    return Boolean(boost.category && cat === boost.category);
  }
  if (boost.category) {
    return cat === boost.category;
  }
  return true;
}

/**
 * Cross-palette taste concept mapping covering all 11 drink palettes
 * (wine, whisky, vodka, gin, rum, tequila, brandy, liqueur, sake, beer, korean).
 * When an item doesn't have the exact axis name, falls back to its semantic equivalent.
 */
const TASTE_CONCEPT_AXES = {
  당도: ['당도', '단맛', '크림·디저트', '바닐라·카라멜'],
  단맛: ['단맛', '당도', '크림·디저트', '바닐라·카라멜'],
  산도: ['산도', '산미', '시트러스', '탄산·청량'],
  산미: ['산미', '산도', '시트러스'],
  바디: ['바디', '오크·바디', '오크·숙성', '오크·바닐라'],
  '오크·바디': ['오크·바디', '바디', '오크·숙성', '오크·바닐라'],
  타닌: ['타닌', '쓴맛', '스파이시', '스파이스', '허브·비터', '드라이'],
  스파이시: ['스파이시', '스파이스', '허브·스파이스', '피트', '스모크'],
  깔끔함: ['깔끔함', '드라이', '부드러움', '탄산·청량'],
  드라이: ['드라이', '깔끔함'],
  여운: ['여운', '감칠맛'],
  '탄산·청량': ['탄산·청량', '산도', '산미', '시트러스', '깔끔함'],
  '과일·꽃': ['과일·꽃', '향화려함', '플로럴', '열대과일', '건과일'],
};

function resolveTasteAxisVal(tasteObj, ax) {
  if (!tasteObj) return 0;
  const direct = Number(tasteObj[ax]?.val || 0);
  if (direct > 0) return direct;
  const aliases = TASTE_CONCEPT_AXES[ax];
  if (!aliases) return 0;
  for (const alt of aliases) {
    const v = Number(tasteObj[alt]?.val || 0);
    if (v > 0) return v;
  }
  return 0;
}

/**
 * Compute continuous taste-axis fit (-1..+1 average across matched/resolved axes).
 * In-range = +1, 1 step away = 0, 2+ steps away = proportional mismatch penalty.
 */
function computeTasteProfileFit(tasteObj, targetTaste) {
  if (!tasteObj || !targetTaste) return { fit: 0, checked: 0 };
  let fitSum = 0;
  let checked = 0;
  const usedValues = new Set();
  for (const [ax, [lo, hi]] of Object.entries(targetTaste)) {
    const v = resolveTasteAxisVal(tasteObj, ax);
    if (v > 0) {
      // Avoid double-counting when two target keys map to the same canonical concept
      const conceptKey = (TASTE_CONCEPT_AXES[ax]?.[0] || ax) + ':' + lo + '-' + hi;
      if (usedValues.has(conceptKey)) continue;
      usedValues.add(conceptKey);
      checked += 1;
      if (v >= lo && v <= hi) {
        fitSum += 1;
      } else {
        const dist = v < lo ? (lo - v) : (v - hi);
        if (dist >= 2) fitSum -= (dist - 1) * 0.85;
      }
    }
  }
  return { fit: checked > 0 ? fitSum / checked : 0, checked };
}

/**
 * Compute strong priority boost score for an item given one or more soft recommendation boosts
 * (food pairing, aroma, taste intent, personal profile).
 * Returns a signed number: positive = strong match, negative = explicit mismatch.
 */
export function computeBoostScore(w, boosts, { getMergedFlavor, bunkerTaste, getTasteBonus, userTasteProfile }) {
  const list = Array.isArray(boosts) ? boosts : (boosts ? [boosts] : []);
  if (!list.length) return 0;

  let total = 0;
  for (const boost of list) {
    if (!boost || boost.type === 'kind') continue;

    if (boost.type === 'personal') {
      if (boost.tasteIntent) {
        const flav = getMergedFlavor(w, null, true);
        if (!flav?.taste) continue;
        const { fit, checked } = computeTasteProfileFit(flav.taste, boost.tasteIntent.taste);
        if (checked > 0) total += Math.round(fit * 120);
        continue;
      }
      if (boost.aroma) {
        const flav = getMergedFlavor(w, null, true);
        if (!flav?.aromas?.size) continue;
        // Only boost when the target aroma is in the bottle's TOP 3 MAIN aromas (intensity >= 2)
        const topMain = [...flav.aromas.entries()]
          .sort((a, b) => (b[1].intensity || 0) - (a[1].intensity || 0))
          .slice(0, 3);
        const matchSet = new Set(boost.aroma.match || []);
        let bestRank = -1;
        let maxInten = 0;
        let hitCount = 0;
        for (let i = 0; i < topMain.length; i++) {
          const [nm, info] = topMain[i];
          if (matchSet.has(nm) && (info.intensity || 0) >= 2) {
            hitCount += 1;
            if (bestRank < 0) bestRank = i;
            if (info.intensity > maxInten) maxInten = info.intensity;
          }
        }
        if (bestRank >= 0) {
          const base = bestRank === 0 && maxInten === 3 ? 130 : maxInten === 3 ? 112 : bestRank === 0 ? 96 : 80;
          total += Math.min(145, base + Math.min(15, (hitCount - 1) * 8));
        }
        continue;
      }
      if (userTasteProfile?.hasTasteSignals) {
        const { bonus, signalCount } = getTasteBonus(w);
        total += Math.max(0, Math.round(bonus * 3.2 + Math.min(20, signalCount * 4)));
      }
      continue;
    }

    if (boost.type === 'food') {
      const sub = boost.sub;
      if (!sub) continue;
      let score = 0;
      const k = normalizeKindAlias(w.kind);
      const flav = getMergedFlavor(w, null, true);

      if (sub.kinds && sub.kinds.includes(k)) score += 75;

      const pairingText = `${w.pairings || ''} ${bunkerTaste(w)?.pairings || ''} ${w.notes || ''}`.toLowerCase();
      if (pairingText.trim() && sub.keywords) {
        let kwHits = 0;
        for (const kw of sub.keywords) {
          if (pairingText.includes(kw)) kwHits += 1;
        }
        if (kwHits > 0) score += Math.min(65, 35 + kwHits * 12);
      }

      // Cross-palette continuous taste-axis fit (all 11 drink palettes)
      if (flav?.taste && sub.taste) {
        const { fit, checked } = computeTasteProfileFit(flav.taste, sub.taste);
        if (checked > 0) {
          score += Math.round(fit * 55);
        }
      }
      total += Math.max(-95, Math.min(180, score));
    }
  }

  return total;
}

const DESC_PAIRING_RULES = [
  { re: /스테이크|안심|등심|소고기|한우|비프|로스트\s*비프/i, label: '소고기 · 스테이크', icon: '🥩', foodKey: 'meat:steak' },
  { re: /삼겹살|돼지고기|목살|포크|돼지\s*갈비|바비큐|바베큐|BBQ/i, label: '삼겹살 · 돼지구이', icon: '🥓', foodKey: 'meat:pork' },
  { re: /곱창|막창|대창/i, label: '소곱창 · 막창', icon: '🔥', foodKey: 'meat:gopchang' },
  { re: /양고기|양갈비|램\s*찹/i, label: '양고기 · 양갈비', icon: '🍖', foodKey: 'meat:lamb' },
  { re: /오리\s*스테이크|오리\s*구이|훈제\s*오리|오리고기/i, label: '오리구이 · 훈제오리', icon: '🦆', foodKey: 'meat:duck' },
  { re: /소고기\s*스튜|비프\s*스튜|스튜|라구/i, label: '소고기 스튜 · 찜', icon: '🥘', foodKey: 'meat:stew' },
  { re: /치킨|후라이드|닭요리|닭고기|가금류|칠면조/i, label: '치킨 · 닭요리', icon: '🍗', foodKey: 'meat:chicken' },
  { re: /하몽|샤퀴테리|살라미|프로슈토|콜드컷|햄/i, label: '샤퀴테리 · 하몽', icon: '🧀', foodKey: 'meat:charcuterie' },
  { re: /사시미|생선회|초밥|스시/i, label: '사시미 · 초밥', icon: '🍣', foodKey: 'japanese:sashimi' },
  { re: /야키토리|꼬치구이|꼬치/i, label: '야키토리 · 꼬치', icon: '🍢', foodKey: 'japanese:yakitori' },
  { re: /덴푸라|튀김|피시앤칩스|가라아게|새우튀김/i, label: '튀김 · 덴푸라', icon: '🍤', foodKey: 'japanese:tempura' },
  { re: /나베|전골|스키야키|샤브샤브|어묵탕/i, label: '나베 · 전골', icon: '🍲', foodKey: 'japanese:nabe' },
  { re: /장어|우나기/i, label: '장어구이 · 덮밥', icon: '🍱', foodKey: 'japanese:unagi' },
  { re: /라멘|우동|소바/i, label: '라멘 · 우동 · 소바', icon: '🍜', foodKey: 'japanese:ramen' },
  { re: /파전|부침개|빈대떡|굴전|전\s*요리/i, label: '전 · 부침개', icon: '🥞', foodKey: 'korean:jeon' },
  { re: /보쌈|족발|수육/i, label: '보쌈 · 족발', icon: '🍖', foodKey: 'korean:bossam' },
  { re: /불고기|갈비찜|떡갈비|양념\s*소\s*갈비/i, label: '불고기 · 갈비찜', icon: '🥘', foodKey: 'korean:bulgogi' },
  { re: /제육|주꾸미|낙지볶음|매운\s*볶음/i, label: '제육 · 매운 볶음', icon: '🌶️', foodKey: 'korean:spicy_kr' },
  { re: /떡볶이|분식/i, label: '떡볶이 · 분식', icon: '🍢', foodKey: 'korean:tteokbokki' },
  { re: /닭발|닭볶음탕|매운탕/i, label: '닭발 · 매운 국물안주', icon: '🔥', foodKey: 'korean:dakbal' },
  { re: /육회|육사시미|카르파치오|타르타르/i, label: '육회 · 육사시미', icon: '🥩', foodKey: 'korean:yukhoe' },
  { re: /마라|사천|훠궈/i, label: '마라 · 사천요리', icon: '🌶️', foodKey: 'chinese:mala' },
  { re: /탕수육|깐풍기|유린기/i, label: '탕수육 · 깐풍기', icon: '🍗', foodKey: 'chinese:tangsuyuk' },
  { re: /동파육|어향육사|고추잡채/i, label: '동파육 · 중식 고기', icon: '🍖', foodKey: 'chinese:dongpo' },
  { re: /양꼬치/i, label: '양꼬치 · 향신료', icon: '🍢', foodKey: 'chinese:lamb_skewer' },
  { re: /딤섬|만두|교자|샤오롱바오/i, label: '딤섬 · 만두', icon: '🥟', foodKey: 'chinese:dimsum' },
  { re: /팟타이|쌀국수|태국\s*요리|베트남\s*요리/i, label: '태국 · 베트남 요리', icon: '🍜', foodKey: 'chinese:asian' },
  { re: /브리\s*치즈|까망베르|연성\s*치즈|크림\s*치즈/i, label: '브리 · 까망베르', icon: '🧀', foodKey: 'cheese:soft_cheese' },
  { re: /파르미지아노|파마산|고다|체다|숙성\s*치즈|경성\s*치즈/i, label: '숙성 치즈 · 파르미지아노', icon: '🧀', foodKey: 'cheese:hard_cheese' },
  { re: /블루\s*치즈|고르곤졸라|로크포르/i, label: '블루치즈 · 고르곤졸라', icon: '🧀', foodKey: 'cheese:blue_cheese' },
  { re: /리코타|페타\s*치즈|염소\s*치즈|고트\s*치즈|부라타/i, label: '리코타 · 페타 · 염소치즈', icon: '🥗', foodKey: 'cheese:fresh_cheese' },
  { re: /토마토\s*파스타|볼로네제|피자/i, label: '토마토 파스타 · 피자', icon: '🍕', foodKey: 'western:tomato_pasta' },
  { re: /크림\s*파스타|오일\s*파스타|봉골레|까르보나라|파스타/i, label: '크림 · 오일 파스타', icon: '🍝', foodKey: 'western:cream_pasta' },
  { re: /리조또|버섯\s*요리|트러플\s*파스타|버섯\s*샐러드/i, label: '리조또 · 버섯 요리', icon: '🍄', foodKey: 'western:risotto' },
  { re: /샐러드|카나페|브루스케타|애피타이저/i, label: '샐러드 · 카나페 · 브루스케타', icon: '🥗', foodKey: 'western:salad' },
  { re: /생굴|굴\s*요리|오이스터|조개|가리비/i, label: '생굴 · 조개', icon: '🦪', foodKey: 'seafood:oyster' },
  { re: /랍스터|바닷가재|전복|새우|꽃게|대게|갑각류/i, label: '랍스터 · 새우 · 전복', icon: '🦞', foodKey: 'seafood:lobster' },
  { re: /연어|참치|마구로/i, label: '연어 · 참치', icon: '🐟', foodKey: 'seafood:salmon' },
  { re: /생선구이|구운\s*생선|흰살\s*생선|해물찜/i, label: '구운 생선 · 해물찜', icon: '🐟', foodKey: 'seafood:grilled_fish' },
  { re: /문어|오징어\s*숙회|숙회/i, label: '문어 · 오징어 숙회', icon: '🐙', foodKey: 'seafood:octopus' },
  { re: /감바스|타파스/i, label: '감바스 · 타파스', icon: '🍤', foodKey: 'western:gambas' },
  { re: /타코|나초|멕시칸|브리또/i, label: '타코 · 나초 · 멕시칸', icon: '🌮', foodKey: 'snack:taco' },
  { re: /감자칩|팝콘|프레첼/i, label: '감자칩 · 팝콘 · 프레첼', icon: '🥨', foodKey: 'snack:chips' },
  { re: /올리브|견과류|아몬드\s*안주/i, label: '견과류 · 올리브', icon: '🥜', foodKey: 'snack:nuts' },
  { re: /육포|건어물|먹태|노가리|어포/i, label: '육포 · 건어물 · 먹태', icon: '🦑', foodKey: 'snack:jerky' },
  { re: /다크\s*초콜릿\s*(?:과|와|에|등)|브라우니|초콜릿\s*케이크/i, label: '다크 초콜릿 · 브라우니', icon: '🍫', foodKey: 'dessert:chocolate' },
  { re: /치즈케이크|티라미수/i, label: '치즈케이크 · 티라미수', icon: '🍮', foodKey: 'dessert:cheesecake' },
  { re: /케이크|타르트|디저트|마카롱|페이스트리/i, label: '케이크 · 타르트', icon: '🍰', foodKey: 'dessert:cake' },
  { re: /생과일|과일\s*샐러드|과일\s*타르트/i, label: '생과일 · 베리', icon: '🍓', foodKey: 'dessert:fruit' },
  { re: /아이스크림|젤라또|소르베/i, label: '아이스크림 · 젤라또', icon: '🍨', foodKey: 'dessert:icecream' },
];

const STYLE_FOOD_BONUSES = [
  { re: /소비뇽\s*블랑|sauvignon|샤블리|chablis|뮈스까데|알바리뇨|피노\s*그리지오/i, keys: ['seafood:oyster', 'cheese:fresh_cheese', 'western:salad', 'seafood:octopus'] },
  { re: /샤르도네|chardonnay|뫼르소|몽라셰/i, keys: ['seafood:lobster', 'western:cream_pasta', 'western:risotto', 'cheese:soft_cheese'] },
  { re: /피노\s*누아|pinot\s*noir|부르고뉴|보졸레/i, keys: ['meat:duck', 'western:risotto', 'seafood:salmon', 'korean:yukhoe'] },
  { re: /까베르네|cabernet|말벡|malbec|쉬라즈|syrah|shiraz|바롤로|보르도|나파/i, keys: ['meat:steak', 'meat:lamb', 'meat:stew', 'cheese:hard_cheese'] },
  { re: /산지오베제|끼안티|네비올로|프리미티보|몬테풀치아노/i, keys: ['western:tomato_pasta', 'meat:steak', 'meat:charcuterie', 'western:risotto'] },
  { re: /모스카토|moscato|소테른|아이스와인|토카이|디저트와인|브라케토/i, keys: ['dessert:cake', 'dessert:fruit', 'dessert:cheesecake', 'cheese:blue_cheese'] },
  { re: /리슬링|riesling|게뷔르츠/i, keys: ['korean:spicy_kr', 'chinese:asian', 'korean:tteokbokki', 'seafood:oyster'] },
  { re: /샴페인|champagne|까바|프로세코|크레망|스파클링/i, keys: ['seafood:lobster', 'seafood:oyster', 'western:salad', 'western:gambas', 'meat:gopchang'] },
  { re: /포트|port|셰리|sherry|주정강화/i, keys: ['dessert:chocolate', 'cheese:blue_cheese', 'dessert:cheesecake', 'snack:nuts'] },
  { re: /피트|peat|아일라|islay|아드벡|라프로익|라가불린|탈리스커/i, keys: ['meat:lamb', 'seafood:oyster', 'cheese:hard_cheese', 'dessert:chocolate'] },
  { re: /버번|bourbon|테네시|잭\s*다니엘|메이커스|와일드\s*터키/i, keys: ['meat:steak', 'snack:jerky', 'snack:nuts', 'dessert:chocolate'] },
  { re: /데킬라|tequila|메즈칼|mezcal/i, keys: ['snack:taco', 'seafood:oyster', 'western:gambas'] },
];

export function findDrinkBoostByCategory(catId) {
  if (!catId) return null;
  const maj = DRINK_TREE.find(x => x.category === catId || x.id === catId);
  if (!maj) return null;
  return {
    id: `drink:${maj.id}:all`,
    type: 'kind',
    label: `${maj.icon} ${maj.label} 전체`,
    badge: `${maj.icon} ${maj.label}`,
    category: maj.category,
    kinds: [...new Set(maj.subs.map(s => s.kind))],
  };
}

export function findFoodBoostByKey(foodKey) {
  if (!foodKey || !String(foodKey).includes(':')) return null;
  const [mId, sId] = String(foodKey).split(':');
  const maj = FOOD_TREE.find(x => x.id === mId);
  const sub = maj?.subs.find(x => x.id === sId);
  if (!sub) return null;
  return { id: `food:${mId}:${sId}`, type: 'food', label: `${sub.icon} ${sub.label} 추천`, badge: `${sub.icon} ${sub.label}`, sub };
}

function matchFoodKeyForText(label) {
  const s = String(label || '');
  for (const r of DESC_PAIRING_RULES) {
    if (r.re.test(s)) return { icon: r.icon, foodKey: r.foodKey };
  }
  return { icon: '🍽️', foodKey: '' };
}

/**
 * 3-Tier Hybrid Food Pairing Resolver (100% drink coverage):
 *   Tier 1 ('official'): Official Bottle Bunker / Dailyshot pairings
 *   Tier 2 ('extracted'): Stage B — real food mentions parsed from notes/desc text
 *   Tier 3 ('inferred'):  Stage A — taste + aroma + grape/style scoring across FOOD_TREE
 */
export function resolveDrinkPairings(w, { getMergedFlavor, bunkerTaste, liquorProfile }) {
  const bt = bunkerTaste?.(w);
  const lp = liquorProfile?.(w);

  // Tier 1: Official pairings
  const rawOfficial = `${w.pairings || ''},${bt?.pairings || ''}`
    .split(/[,/|·]+/)
    .map(s => s.trim())
    .filter(s => s.length >= 2 && s !== '미확인');
  if (rawOfficial.length) {
    const seen = new Set();
    const items = [];
    for (const lbl of rawOfficial) {
      if (seen.has(lbl)) continue;
      seen.add(lbl);
      const { icon, foodKey } = matchFoodKeyForText(lbl);
      items.push({ label: lbl, icon, foodKey });
      if (items.length >= 6) break;
    }
    return { source: 'official', sourceLabel: '공식 추천 페어링', items };
  }

  // Tier 2 (Stage B): Extract explicit food mentions from description/tasting notes
  const descText = `${w.notes || ''} ${bt?.note || ''} ${lp?.desc || ''}`.trim();
  const extracted = [];
  if (descText) {
    const seenKey = new Set();
    for (const rule of DESC_PAIRING_RULES) {
      if (rule.re.test(descText) && !seenKey.has(rule.foodKey)) {
        seenKey.add(rule.foodKey);
        extracted.push({ label: rule.label, icon: rule.icon, foodKey: rule.foodKey });
        if (extracted.length >= 5) break;
      }
    }
  }
  if (extracted.length >= 2) {
    return { source: 'extracted', sourceLabel: '설명 기반 추천 페어링', items: extracted };
  }

  // Tier 3 (Stage A): Infer top pairings from 11-palette taste + aroma + grape/style
  const styleText = `${w.name || ''} ${w.en || ''} ${w.grapes || ''} ${w.kind || ''} ${w.region || ''}`;
  const bonusKeys = new Set();
  for (const rule of STYLE_FOOD_BONUSES) {
    if (rule.re.test(styleText)) {
      for (const k of rule.keys) bonusKeys.add(k);
    }
  }
  const scored = [];
  const ctx = { getMergedFlavor, bunkerTaste: bunkerTaste || (() => null), getTasteBonus: () => ({ bonus: 0, signalCount: 0 }), userTasteProfile: null };
  for (const maj of FOOD_TREE) {
    for (const sub of maj.subs) {
      const foodKey = `${maj.id}:${sub.id}`;
      let s = computeBoostScore(w, { type: 'food', sub }, ctx);
      if (bonusKeys.has(foodKey)) s += 38;
      scored.push({ majId: maj.id, foodKey, label: sub.label, icon: sub.icon, score: s });
    }
  }
  scored.sort((a, b) => b.score - a.score);

  const items = [...extracted];
  const usedKeys = new Set(items.map(x => x.foodKey));
  const usedMajors = new Set(items.map(x => x.foodKey.split(':')[0]));

  // First pass: pick top diverse pairings across different major food categories
  for (const cand of scored) {
    if (items.length >= 4) break;
    if (usedKeys.has(cand.foodKey) || usedMajors.has(cand.majId)) continue;
    if (cand.score <= 0 && items.length >= 2) break;
    usedKeys.add(cand.foodKey);
    usedMajors.add(cand.majId);
    items.push({ label: cand.label, icon: cand.icon, foodKey: cand.foodKey });
  }
  // Second pass: fill up to 4 if needed
  for (const cand of scored) {
    if (items.length >= 4) break;
    if (usedKeys.has(cand.foodKey)) continue;
    usedKeys.add(cand.foodKey);
    items.push({ label: cand.label, icon: cand.icon, foodKey: cand.foodKey });
  }

  return {
    source: extracted.length ? 'extracted' : 'inferred',
    sourceLabel: extracted.length ? '설명 · 맛 기반 추천 페어링' : '맛·향 기반 추천 페어링',
    items,
  };
}

/**
 * Mount and control the Naver-style Search Overlay dialog.
 */
export function createSearchOverlay({
  dialogEl,
  getPool,
  img,
  money,
  compileSearchQuery,
  matchesCompiledQuery,
  scoreSearchRelevance,
  safeGet,
  safeSet,
  getUserTasteProfile,
  getActiveBoosts,
  onRemoveBoost,
  onSelectQuery,
  onSelectProduct,
  onSelectBoost,
}) {
  let activeTab = 'food'; // 'food' | 'drink' | 'personal'
  let selectedFoodMajor = null;
  let selectedDrinkMajor = null;
  let currentText = '';

  function renderAutocomplete(q) {
    const pool = getPool();
    const compiled = compileSearchQuery(q);
    if (!compiled) return '';

    // 1. Detect non-naming semantic intent ("~한 술을 찾으시나요?")
    const ql = q.toLowerCase();
    const qlBase = ql.replace(/(향기|풍미|느낌|향|맛|한|스러운|같은|어울리는|술)+$/g, '').trim() || ql;
    const isSensoryQuery = /(향기|풍미|느낌|향|맛|달달|달콤|상큼|묵직|가벼|드라이|깔끔|부드러|스모키|피트|스파이시|쌉싸름|씁쓸|청량|시원|산미|스위트)$/.test(ql);
    const intentSuggestions = [];
    const quickTags = [];

    for (const ti of TASTE_INTENTS) {
      if (ti.keywords.some(k => ql.includes(k) || qlBase.includes(k))) {
        intentSuggestions.push({
          kind: 'taste',
          id: ti.id,
          icon: ti.icon,
          question: `${ti.label}을 찾으시나요?`,
          sub: '맛 프로필이 잘 맞는 술에 우선 가점을 적용해요',
        });
      }
    }
    for (const ar of FAVORITE_AROMAS) {
      if (
        ar.label.toLowerCase().includes(qlBase) ||
        ar.sub.toLowerCase().includes(qlBase) ||
        ar.match.some(m => m.toLowerCase().includes(qlBase))
      ) {
        if (intentSuggestions.length < 2) {
          intentSuggestions.push({
            kind: 'aroma',
            id: ar.id,
            icon: ar.icon,
            question: `${ar.label} 향이 풍부한 술을 찾으시나요?`,
            sub: ar.sub,
          });
        }
        quickTags.push({ kind: 'aroma', aromaId: ar.id, icon: ar.icon, label: ar.label });
      }
    }
    for (const maj of FOOD_TREE) {
      for (const sub of maj.subs) {
        if (sub.label.toLowerCase().includes(qlBase) || maj.label.toLowerCase().includes(qlBase) || sub.keywords.some(k => ql.includes(k) || k.includes(qlBase))) {
          if (intentSuggestions.length < 2) {
            intentSuggestions.push({
              kind: 'food',
              id: `${maj.id}:${sub.id}`,
              icon: sub.icon,
              question: `${sub.label}에 잘 어울리는 술을 찾으시나요?`,
              sub: sub.desc,
            });
          }
          quickTags.push({ kind: 'food', majId: maj.id, subId: sub.id, icon: sub.icon, label: sub.label });
        }
      }
    }
    for (const maj of DRINK_TREE) {
      for (const sub of maj.subs) {
        const subKey = sub.id || sub.kind;
        if (sub.label.toLowerCase().includes(qlBase) || sub.kind.toLowerCase().includes(qlBase) || maj.label.toLowerCase().includes(qlBase)) {
          if (intentSuggestions.length < 2 && !isSensoryQuery) {
            intentSuggestions.push({
              kind: 'drink',
              id: `${maj.id}:${subKey}`,
              icon: sub.icon,
              question: `${sub.label}만 모아볼까요?`,
              sub: sub.desc,
            });
          }
          quickTags.push({ kind: 'drink', majId: maj.id, subKind: subKey, icon: sub.icon, label: sub.label });
        }
      }
    }

    // 2. Top matching products
    const hits = [];
    let hasStrongNameHit = false;
    for (const w of pool) {
      if (matchesCompiledQuery(w, compiled)) {
        const s = scoreSearchRelevance(w, q, compiled);
        if (s >= 450) hasStrongNameHit = true;
        hits.push({ w, s });
      }
    }
    hits.sort((a, b) => b.s - a.s || (b.w.rating || 0) - (a.w.rating || 0));
    const topHits = hits.slice(0, 7);

    // Show at most 1 sleek 1-line "~한 술을 찾으시나요?" suggestion when query looks non-naming
    const showIntentPrompt = intentSuggestions.length > 0 && (!hasStrongNameHit || isSensoryQuery);
    const topIntent = showIntentPrompt ? intentSuggestions[0] : null;
    const intentHtml = topIntent
      ? (() => {
          const attr = topIntent.kind === 'taste'
            ? `data-taste-intent="${esc(topIntent.id)}"`
            : topIntent.kind === 'aroma'
              ? `data-aroma-pick="${esc(topIntent.id)}"`
              : topIntent.kind === 'food'
                ? `data-ac-food="${esc(topIntent.id)}"`
                : `data-ac-drink="${esc(topIntent.id)}"`;
          return `<button type="button" class="so-intent-line" ${attr}>
            <span class="so-il-icon">${topIntent.icon}</span>
            <span class="so-il-text"><strong>${esc(topIntent.question)}</strong></span>
            <span class="so-il-cta">추천 보기 →</span>
          </button>`;
        })()
      : '';

    const prodHtml = topHits.length
      ? '<div class="so-ac-list">'
        + topHits.slice(0, 6).map(({ w }) => `
          <button type="button" class="so-ac-item" data-ac-item="${esc(w.id)}">
            <span class="so-ac-thumb">${img(w)}</span>
            <span class="so-ac-info">
              <strong>${esc(w.name)}</strong>
              <small>${esc(w.kind || '')}</small>
            </span>
            <span class="so-ac-price">${money(w.price)}</span>
          </button>
        `).join('')
        + '</div>'
      : '<div class="so-ac-empty">일치하는 상품이 없어요 · Enter로 오타 보정 검색</div>';

    return `
      <div class="so-ac-wrap">
        ${intentHtml}
        ${prodHtml}
        <button type="button" class="so-ac-footer-btn" data-ac-submit="1">
          <span><strong>"${esc(q)}"</strong> 전체 결과 보기 (${hits.length.toLocaleString()}건)</span>
          <span class="so-ac-enter">Enter ↵</span>
        </button>
      </div>
    `;
  }

  function renderEmptyState() {
    const recents = loadRecentSearches(safeGet);
    const visibleRecents = window.innerWidth <= 640 ? recents.slice(0, 4) : recents;
    const recentHtml = visibleRecents.length
      ? `<div class="so-recent">
          <div class="so-recent-head">
            <span>최근 검색어</span>
            <button type="button" class="so-recent-clear" data-so-clear-recent="1">전체삭제</button>
          </div>
          <div class="so-recent-chips">
            ${visibleRecents.map(r => `
              <span class="so-recent-chip">
                <button type="button" class="so-rc-text" data-so-recent="${esc(r)}">${esc(r)}</button>
                <button type="button" class="so-rc-del" data-so-del-recent="${esc(r)}" aria-label="삭제">×</button>
              </span>
            `).join('')}
          </div>
        </div>`
      : '';

    let panelHtml = '';
    if (activeTab === 'food') {
      if (!selectedFoodMajor) {
        panelHtml = `
          <div class="so-tile-grid">
            ${FOOD_TREE.map(m => `
              <button type="button" class="so-tile" data-food-major="${esc(m.id)}">
                <span class="so-tile-icon">${m.icon}</span>
                <span class="so-tile-name">${esc(m.label)}</span>
              </button>
            `).join('')}
          </div>
        `;
      } else {
        const maj = FOOD_TREE.find(x => x.id === selectedFoodMajor);
        panelHtml = `
          <div class="so-sub-head">
            <button type="button" class="so-back-btn" data-food-back="1">← 전체</button>
            <strong>${maj.icon} ${esc(maj.label)}</strong>
          </div>
          <div class="so-sub-chips">
            ${maj.subs.map(s => `
              <button type="button" class="so-chip-btn" data-food-sub="${esc(maj.id)}:${esc(s.id)}">
                <span>${s.icon}</span><span>${esc(s.label)}</span>
              </button>
            `).join('')}
          </div>
        `;
      }
    } else if (activeTab === 'drink') {
      if (!selectedDrinkMajor) {
        panelHtml = `
          <div class="so-tile-grid">
            ${DRINK_TREE.map(m => `
              <button type="button" class="so-tile" data-drink-major="${esc(m.id)}">
                <span class="so-tile-icon">${m.icon}</span>
                <span class="so-tile-name">${esc(m.label)}</span>
              </button>
            `).join('')}
          </div>
        `;
      } else {
        const maj = DRINK_TREE.find(x => x.id === selectedDrinkMajor);
        panelHtml = `
          <div class="so-sub-head">
            <button type="button" class="so-back-btn" data-drink-back="1">← 전체</button>
            <strong>${maj.icon} ${esc(maj.label)}</strong>
            <button type="button" class="so-all-major-btn" data-drink-all="${esc(maj.id)}">전체 추천</button>
          </div>
          <div class="so-sub-chips">
            ${maj.subs.map(s => `
              <button type="button" class="so-chip-btn" data-drink-sub="${esc(maj.id)}:${esc(s.id || s.kind)}">
                <span>${s.icon}</span><span>${esc(s.label)}</span>
              </button>
            `).join('')}
          </div>
        `;
      }
    } else {
      const prof = getUserTasteProfile?.();
      const hasSignals = Boolean(prof && prof.hasTasteSignals);
      const personalLabel = prof?.totalNotes > 0 && prof?.wishlistCount > 0
        ? `내 기록(${prof.totalNotes}) · 찜(${prof.wishlistCount}) 기반 맞춤 추천`
        : prof?.totalNotes > 0
          ? `내 시음 기록(${prof.totalNotes}건) 기반 맞춤 추천`
          : `내 찜 목록(${prof?.wishlistCount || 0}종) 기반 맞춤 추천`;
      panelHtml = `
        ${hasSignals ? `
          <button type="button" class="so-intent-line" data-personal-go="1">
            <span class="so-il-icon">✨</span>
            <span class="so-il-text"><strong>${personalLabel}</strong></span>
            <span class="so-il-cta">적용 →</span>
          </button>
        ` : ''}
        <div class="so-aroma-pills">
          ${FAVORITE_AROMAS.map(a => `
            <button type="button" class="so-chip-btn" data-aroma-pick="${esc(a.id)}" title="${esc(a.sub)}">
              <span>${a.icon}</span><span>${esc(a.label)}</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    const activeList = getActiveBoosts ? (getActiveBoosts() || []) : [];
    const activeBubblesHtml = activeList.length
      ? `<div class="so-active-bubbles">
          <span class="so-ab-label">적용 중</span>
          ${activeList.map(b => `
            <span class="rec-bubble rec-bubble--${esc(b.type)}">
              <span>${esc(b.badge || b.label)}</span>
              <button type="button" class="rec-bubble-x" data-so-remove-boost="${esc(b.id)}" aria-label="${esc(b.badge || b.label)} 해제">×</button>
            </span>
          `).join('')}
        </div>`
      : '';

    return `
      ${activeBubblesHtml}
      ${recentHtml}
      <div class="so-mode-tabs" role="tablist" aria-label="추천 방식 선택">
        <button type="button" role="tab" class="so-mode-tab ${activeTab === 'food' ? 'is-active' : ''}" data-so-tab="food" aria-selected="${activeTab === 'food'}">음식 페어링</button>
        <button type="button" role="tab" class="so-mode-tab ${activeTab === 'drink' ? 'is-active' : ''}" data-so-tab="drink" aria-selected="${activeTab === 'drink'}">술 종류</button>
        <button type="button" role="tab" class="so-mode-tab ${activeTab === 'personal' ? 'is-active' : ''}" data-so-tab="personal" aria-selected="${activeTab === 'personal'}">좋아하는 향</button>
        <button type="button" class="so-kbd-hide-btn" data-so-hide-kbd="1" aria-label="키보드 닫기">키보드 닫기 ⌄</button>
      </div>
      <div class="so-panel">${panelHtml}</div>
    `;
  }

  function renderBody() {
    const body = dialogEl.querySelector('#soBody');
    const clearBtn = dialogEl.querySelector('#soClear');
    if (clearBtn) clearBtn.hidden = !currentText.trim();
    if (!body) return;
    body.innerHTML = currentText.trim() ? renderAutocomplete(currentText.trim()) : renderEmptyState();
  }

  const inp = dialogEl.querySelector('#soInput');
  const clearBtn = dialogEl.querySelector('#soClear');
  const closeBtn = dialogEl.querySelector('#soClose');
  const submitBtn = dialogEl.querySelector('#soSubmit');
  const bodyEl = dialogEl.querySelector('#soBody');

  const dismissKeyboard = () => {
    if (inp && document.activeElement === inp) inp.blur();
  };

  let vvBound = false;
  const syncViewport = () => {
    if (!dialogEl.open) return;
    const isMobile = window.innerWidth <= 640;
    const vv = window.visualViewport;
    if (isMobile && vv) {
      dialogEl.style.setProperty('--so-vv-h', `${Math.max(240, Math.round(vv.height))}px`);
      dialogEl.style.setProperty('--so-vv-top', `${Math.max(0, Math.round(vv.offsetTop))}px`);
      const kbdOpen = (window.innerHeight - vv.height) > 110;
      dialogEl.classList.toggle('is-kbd-open', kbdOpen);
    } else {
      dialogEl.style.removeProperty('--so-vv-h');
      dialogEl.style.removeProperty('--so-vv-top');
      dialogEl.classList.remove('is-kbd-open');
    }
  };

  const bindViewport = () => {
    if (vvBound) return;
    vvBound = true;
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    syncViewport();
  };

  const unbindViewport = () => {
    if (!vvBound) return;
    vvBound = false;
    window.visualViewport?.removeEventListener('resize', syncViewport);
    window.visualViewport?.removeEventListener('scroll', syncViewport);
    window.removeEventListener('resize', syncViewport);
    dialogEl.style.removeProperty('--so-vv-h');
    dialogEl.style.removeProperty('--so-vv-top');
    dialogEl.classList.remove('is-kbd-open');
  };

  dialogEl.addEventListener('close', unbindViewport);

  // Dismiss mobile virtual keyboard when the user scrolls/swipes inside the recommendation body
  let touchStartY = 0;
  bodyEl?.addEventListener('touchstart', e => {
    touchStartY = e.touches?.[0]?.clientY ?? 0;
  }, { passive: true });
  bodyEl?.addEventListener('touchmove', e => {
    const y = e.touches?.[0]?.clientY ?? 0;
    if (Math.abs(y - touchStartY) > 10) dismissKeyboard();
  }, { passive: true });
  bodyEl?.addEventListener('scroll', () => {
    if ((bodyEl.scrollTop || 0) > 6) dismissKeyboard();
  }, { passive: true });

  function open(initialQuery = '') {
    currentText = initialQuery || '';
    selectedFoodMajor = null;
    selectedDrinkMajor = null;
    if (inp) inp.value = currentText;
    renderBody();
    if (!dialogEl.open) dialogEl.showModal();
    bindViewport();
    requestAnimationFrame(() => {
      inp?.focus();
      if (inp && currentText) inp.setSelectionRange(currentText.length, currentText.length);
      syncViewport();
    });
  }

  function close() {
    unbindViewport();
    if (dialogEl.open) dialogEl.close();
  }

  let acTimer = 0;
  inp?.addEventListener('input', () => {
    currentText = inp.value;
    if (clearBtn) clearBtn.hidden = !currentText.trim();
    if (acTimer) clearTimeout(acTimer);
    acTimer = setTimeout(renderBody, 60);
  });

  inp?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = inp.value.trim();
      if (q) saveRecentSearch(q, safeGet, safeSet);
      close();
      onSelectQuery(q);
    }
  });

  clearBtn?.addEventListener('click', () => {
    currentText = '';
    if (inp) inp.value = '';
    renderBody();
    inp?.focus();
  });

  closeBtn?.addEventListener('click', close);

  submitBtn?.addEventListener('click', () => {
    const q = (inp?.value || '').trim();
    if (q) saveRecentSearch(q, safeGet, safeSet);
    close();
    onSelectQuery(q);
  });

  dialogEl.addEventListener('click', e => {
    if (e.target === dialogEl) { close(); return; }
    if (e.target.closest('[data-so-hide-kbd]')) {
      dismissKeyboard();
      return;
    }
    const tabBtn = e.target.closest('[data-so-tab]');
    if (tabBtn) {
      dismissKeyboard();
      activeTab = tabBtn.dataset.soTab;
      selectedFoodMajor = null;
      selectedDrinkMajor = null;
      renderBody();
      return;
    }
    const foodMaj = e.target.closest('[data-food-major]');
    if (foodMaj) { dismissKeyboard(); selectedFoodMajor = foodMaj.dataset.foodMajor; renderBody(); return; }
    if (e.target.closest('[data-food-back]')) { dismissKeyboard(); selectedFoodMajor = null; renderBody(); return; }

    const remBoost = e.target.closest('[data-so-remove-boost]');
    if (remBoost) {
      onRemoveBoost?.(remBoost.dataset.soRemoveBoost);
      renderBody();
      return;
    }

    const foodSub = e.target.closest('[data-food-sub]') || e.target.closest('[data-ac-food]');
    if (foodSub) {
      const [mId, sId] = (foodSub.dataset.foodSub || foodSub.dataset.acFood).split(':');
      const maj = FOOD_TREE.find(x => x.id === mId);
      const sub = maj?.subs.find(x => x.id === sId);
      if (sub) {
        close();
        onSelectBoost({ id: `food:${mId}:${sId}`, type: 'food', label: `${sub.icon} ${sub.label} 추천`, badge: `${sub.icon} ${sub.label}`, sub });
      }
      return;
    }

    const drinkMaj = e.target.closest('[data-drink-major]');
    if (drinkMaj) { dismissKeyboard(); selectedDrinkMajor = drinkMaj.dataset.drinkMajor; renderBody(); return; }
    if (e.target.closest('[data-drink-back]')) { dismissKeyboard(); selectedDrinkMajor = null; renderBody(); return; }

    const drinkAll = e.target.closest('[data-drink-all]');
    if (drinkAll) {
      const maj = DRINK_TREE.find(x => x.id === drinkAll.dataset.drinkAll);
      if (maj) {
        close();
        onSelectBoost({
          id: `drink:${maj.id}:all`,
          type: 'kind',
          label: `${maj.icon} ${maj.label} 전체`,
          badge: `${maj.icon} ${maj.label}`,
          category: maj.category,
          kinds: [...new Set(maj.subs.map(s => s.kind))],
        });
      }
      return;
    }

    const drinkSub = e.target.closest('[data-drink-sub]') || e.target.closest('[data-ac-drink]');
    if (drinkSub) {
      const [mId, subKey] = (drinkSub.dataset.drinkSub || drinkSub.dataset.acDrink).split(':');
      const maj = DRINK_TREE.find(x => x.id === mId);
      const sub = maj?.subs.find(x => (x.id || x.kind) === subKey || x.kind === subKey);
      if (sub) {
        close();
        onSelectBoost({
          id: `drink:${maj.id}:${sub.id || sub.kind}`,
          type: 'kind',
          label: `${sub.icon} ${sub.label}`,
          badge: `${sub.icon} ${sub.label}`,
          category: maj.category,
          kind: sub.kind,
          subFilter: sub.subFilter || '',
        });
      }
      return;
    }

    if (e.target.closest('[data-personal-go]')) {
      close();
      onSelectBoost({ id: 'personal:profile', type: 'personal', label: '✨ 내가 좋아할만한 술 추천', badge: '✨ 취향 추천' });
      return;
    }

    const tasteBtn = e.target.closest('[data-taste-intent]');
    if (tasteBtn) {
      const ti = TASTE_INTENTS.find(x => x.id === tasteBtn.dataset.tasteIntent);
      if (ti) {
        close();
        onSelectBoost({ id: `taste:${ti.id}`, type: 'personal', label: `${ti.icon} ${ti.label} 추천`, badge: ti.badge, tasteIntent: ti });
      }
      return;
    }

    const aromaBtn = e.target.closest('[data-aroma-pick]');
    if (aromaBtn) {
      const aroma = FAVORITE_AROMAS.find(x => x.id === aromaBtn.dataset.aromaPick);
      if (aroma) {
        close();
        onSelectBoost({ id: `aroma:${aroma.id}`, type: 'personal', label: `${aroma.icon} ${aroma.label} 향 추천`, badge: `${aroma.icon} ${aroma.label}`, aroma });
      }
      return;
    }

    const acItem = e.target.closest('[data-ac-item]');
    if (acItem) {
      const q = (inp?.value || '').trim();
      if (q) saveRecentSearch(q, safeGet, safeSet);
      close();
      onSelectProduct(acItem.dataset.acItem);
      return;
    }

    if (e.target.closest('[data-ac-submit]')) {
      const q = (inp?.value || '').trim();
      if (q) saveRecentSearch(q, safeGet, safeSet);
      close();
      onSelectQuery(q);
      return;
    }

    const recText = e.target.closest('[data-so-recent]');
    if (recText) {
      const q = recText.dataset.soRecent;
      close();
      onSelectQuery(q);
      return;
    }

    const recDel = e.target.closest('[data-so-del-recent]');
    if (recDel) {
      removeRecentSearch(recDel.dataset.soDelRecent, safeGet, safeSet);
      renderBody();
      return;
    }

    if (e.target.closest('[data-so-clear-recent]')) {
      clearRecentSearches(safeSet);
      renderBody();
    }
  });

  return { open, close };
}
