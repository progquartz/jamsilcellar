# CellarNote

보틀벙커 와인의 가격, Vivino 평점, 재고를 비교하고 시음 기록을 남기는 웹 앱입니다. 운영 버전 v9의 소스 커밋 `3d3cdfc944a60cbcccde7cf2426762b3c7c480c3`을 기반으로 합니다.

## 로컬 실행

Python 3.9 이상이 설치된 환경에서 이 폴더를 열고 실행합니다.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

브라우저에서 http://127.0.0.1:8000 을 엽니다. 시음 기록은 해당 브라우저와 주소의 IndexedDB에 저장됩니다. 기존 사이트에서 작성한 개인 시음 기록은 ZIP에 포함되지 않습니다.

## Git 저장소 시작

```sh
git init -b main
git add .
git commit -m "Import CellarNote v9"
```

## 데이터와 갱신

- `dist/`에는 바로 서비스할 수 있는 HTML, JavaScript, CSS, 상품 이미지와 카탈로그가 있습니다.
- `data/stock.sqlite`의 `stock` 테이블에 상품 ID, 공식 상품 코드, 재고 범위, 상태, 수량, 마지막 조회 시각을 저장합니다. 수량은 전 지점 합산 목록에서 제공됩니다.
- `dist/stock.js`는 웹 화면에서 읽는 재고 데이터입니다. 기본 필터는 ‘재고 있음만’입니다.
- `scripts/refresh_stock.py`는 보틀벙커 API를 조회해 SQLite와 웹 화면용 파일을 함께 갱신합니다. 잠실점은 공식 상품 코드가 연결된 상품을 개별 조회합니다.

```sh
python3 scripts/refresh_stock.py
```

스크립트가 끝나면 페이지를 새로고침합니다. 정적 호스팅을 이용하는 경우 갱신된 dist 폴더를 다시 배포합니다.
