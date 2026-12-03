import json
from urllib.request import Request, urlopen


def fetch(path, payload):
    request = Request(
        'https://www.bottlebunker.biz/apis/web/' + path,
        data=json.dumps(payload).encode(),
        headers={
            'Content-Type': 'application/json',
            'x-ssp-channel': '3',
            'x-ssp-gateway-service-id': 'BOTTLEBUNKER',
        },
    )
    with urlopen(request, timeout=90) as response:
        result = json.load(response)
    if result.get('code') != 'S0000':
        raise ValueError(f"Unexpected Bottle Bunker response: {result.get('code')}")
    return result['data']
