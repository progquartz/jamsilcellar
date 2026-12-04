import json
from urllib.request import Request, urlopen


def _post(url, payload):
    request = Request(
        url,
        data=json.dumps(payload).encode(),
        headers={
            'Content-Type': 'application/json',
            'x-ssp-channel': '3',
            'x-ssp-gateway-service-id': 'BOTTLEBUNKER',
            'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        },
    )
    with urlopen(request, timeout=90) as response:
        result = json.load(response)
    if result.get('code') != 'S0000':
        raise ValueError(f"Unexpected Bottle Bunker response: {result.get('code')}")
    return result['data']


def fetch(path, payload):
    return _post('https://www.bottlebunker.biz/apis/web/' + path, payload)


def fetch_app(path, payload):
    return _post('https://www.bottlebunker.biz/apis/app/' + path, payload)


def fetch_app_events(item_tp='WINE', str_cd='2361'):
    """Fetch official Bottle Bunker mobile-web live prices & active event discounts (price, evt_prc, evt_type_cd)."""
    endpoint = 'search/wine/result/list' if item_tp == 'WINE' else 'search/liquor/result/list'
    limit = 12000 if item_tp == 'WINE' else 5000
    query = {
        'pageNo': 1,
        'limitCnt': limit,
        'itemTp': item_tp,
        'keyword': '',
        'fromPrice': '0',
        'toPrice': '9999999999',
        'strCd': str_cd,
    }
    out = {}
    while True:
        page = fetch_app(endpoint, query)
        for item in page.get('result_list') or []:
            code = str(item.get('item_cd') or '').strip()
            if not code:
                continue
            base_prc = int(item.get('price') or 0)
            evt_prc = int(item.get('evt_prc') or 0)
            evt_cd = str(item.get('str_evt_type_cd') or '').strip()
            if base_prc > 0 or evt_prc > 0:
                out[code] = (base_prc, evt_prc, evt_cd)
        if query['pageNo'] >= int(page.get('totalpage') or 1):
            break
        query['pageNo'] += 1
    return out
