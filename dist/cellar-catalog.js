const scopeNames = { jamsil: '잠실점', official: '전 지점 합산' };

export async function loadCellarCatalog() {
  if (!Array.isArray(window.CATALOG)) throw new Error('와인 카탈로그를 읽을 수 없습니다.');
  let inventory = window.STOCK || {};
  if (window.CELLARNOTE_LOCAL) {
    try {
      const response = await fetch('./__cellar/stock', { cache: 'no-store' });
      if (response.ok) inventory = await response.json();
    } catch {
      // The static projection ships with the catalog and survives a local server restart.
    }
  }
  return window.CATALOG.map((row) => {
    const [stock, stockCheckedAt, quantity] = inventory[row.id] || ['unknown', null];
    const official = row.source === 'official';
    const src = String(row.img || '');
    const photo = /^(https:\/\/|(?:\.\/)?(?:assets|images|thumbs)\/)/i.test(src) ? src : '';
    return {
      ...row,
      id: String(row.id),
      photo,
      img: photo,
      stock,
      stockCheckedAt,
      quantity,
      stockScope: scopeNames[row.source] || row.source,
      stockSource: '보틀벙커 재고',
      stockUrl: row.url,
      priceSource: official ? '보틀벙커 공식 표시가' : '데일리샷 잠실점 등재가',
      priceUrl: official ? row.url : row.dataSourceUrl || '',
      ratingCheckedAt: row.vivinoChecked,
      descriptionSource: row.dataSourceUrl ? '카탈로그 상품 정보' : '',
      descriptionUrl: row.dataSourceUrl,
      photoSource: photo ? '카탈로그 상품 사진' : '',
      photoSourceUrl: row.dataSourceUrl || row.url,
    };
  });
}
