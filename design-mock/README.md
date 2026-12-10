# CellarNote Design Mock Lab

운영 중인 `dist/`를 전혀 건드리지 않고, 경량 더미 데이터(약 100KB, 54개 상품 + 시드 시음 기록 5건 + 찜 5건)로 **완벽히 동일한 앱 화면과 기능**을 재현하며 UI 베리에이션을 빠르게 실험할 수 있는 샌드박스입니다.

## 실행 방법

프로젝트 루트(`/Users/supercent/Documents/GitHub/cellarnote/jamsilcellar`)에서 로컬 서버를 실행합니다:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

브라우저에서 아래 주소로 접속합니다:

- **Mock 사이트**: `http://127.0.0.1:8000/design-mock/`
- **특정 베리에이션 바로 열기**: `http://127.0.0.1:8000/design-mock/?variant=baseline`

## 특징

- **프로덕션 로직 100% 재사용**: `../dist/app.js` 및 모든 기능 모듈(`tasting-sheet.js`, `search-filter.js`, `insights.js`, `share-card.js` 등)을 그대로 실행합니다.
- **완벽한 저장소 격리**: `mock-env.js`가 `/__entries` API와 `localStorage`를 가로채 격리하므로 실제 `user_data/entries/`나 프로덕션 IndexedDB/찜 목록을 오염시키지 않습니다.
- **우측 하단 Design Lab 툴바**:
  - 등록된 디자인 베리에이션을 클릭 한 번으로 즉시 전환
  - 상품 상세 / 시음 시트 / 향·맛 검색 / 내 셀러 대시보드 / 3종 비교 / 동기화 모달 등 주요 UI 상태를 원클릭으로 점검

## 새 베리에이션 추가하기

1. `design-mock/variants/v1-이름.css` 파일을 작성합니다.
2. `design-mock/variants/manifest.js`의 `window.DESIGN_VARIANTS` 배열에 항목을 추가합니다:
   ```js
   {
     id: 'v1-bright-gallery',
     name: 'V1 · Bright Gallery',
     note: '화이트 갤러리 + 웜 스톤 + 절제된 타이포',
     mode: 'override', // 기존 style.css 위에 덮어쓰기 ('replace'는 완전 교체)
     href: 'variants/v1-bright-gallery.css',
   }
   ```
3. 브라우저를 새로고침하고 우측 하단 **Design Lab**에서 전환하며 확인합니다.
