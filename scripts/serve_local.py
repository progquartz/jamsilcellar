"""CellarNote local server with tab-lifecycle auto-shutdown and background stock refresh."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import queue
import re
import signal
import socket
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
DIST_DIR = ROOT / 'dist'
REFRESH_SCRIPT = ROOT / 'scripts' / 'refresh_stock.py'
USER_DATA_DIR = Path(os.environ.get('CELLARNOTE_USER_DIR') or (ROOT / 'user_data'))
USER_ENTRIES_DIR = USER_DATA_DIR / 'entries'
UUID_RE = re.compile(r'^[a-f0-9-]{36}$')
MAX_ENTRY_BYTES = 10 * 1024 * 1024
HOST = '127.0.0.1'
PORT = 8000
BASE_URL = f'http://{HOST}:{PORT}'
APP_ID = 'cellarnote'

SHUTDOWN_GRACE_SEC = 4.0
STARTUP_TIMEOUT_SEC = 45.0
SSE_PING_SEC = 2.0

CLIENT_BRIDGE_SNIPPET = """
<style>
#cn-local-toast{position:fixed;right:18px;bottom:18px;z-index:9999;max-width:340px;padding:10px 14px;border-radius:10px;background:#243d34;color:#f6f4ee;font:13px/1.45 Inter,'Malgun Gothic',sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.22);display:none;align-items:center;gap:8px}
#cn-local-toast.show{display:flex}
#cn-local-toast.err{background:#7d2e38}
#cn-local-toast .dot{width:8px;height:8px;border-radius:50%;background:#b8e0c8;flex:none;animation:cnPulse 1.1s infinite ease-in-out}
#cn-local-toast.done .dot,#cn-local-toast.err .dot{animation:none}
@keyframes cnPulse{0%,100%{opacity:.35;transform:scale(.85)}50%{opacity:1;transform:scale(1.15)}}
</style>
<div id="cn-local-toast" role="status" aria-live="polite"><span class="dot"></span><span class="msg"></span></div>
<script>
(()=>{
 const cid=(crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2)+Date.now());
 const toast=document.getElementById('cn-local-toast');
 const msgEl=toast&&toast.querySelector('.msg');
 let hideTimer=null;
 function showToast(state,text){
  if(!toast||!msgEl)return;
  clearTimeout(hideTimer);
  toast.className='show '+(state||'');
  msgEl.textContent=text;
  if(state==='err')hideTimer=setTimeout(()=>{toast.className=''},6000);
 }
 const es=new EventSource('/__session?cid='+encodeURIComponent(cid));
 es.addEventListener('refresh',e=>{
  try{
   const d=JSON.parse(e.data);
   if(d.state==='running'){
    showToast('running',d.message||'보틀벙커 재고 갱신 중…');
   }else if(d.state==='done'){
    showToast('done','재고 갱신 완료 · 새로고침 중…');
    setTimeout(()=>location.reload(),400);
   }else if(d.state==='error'){
    showToast('err',d.message||'재고 갱신 실패 (기존 데이터 유지)');
   }
  }catch{}
 });
 let left=false;
 function leave(){
  if(left)return;
  left=true;
  try{es.close();}catch{}
  try{navigator.sendBeacon('/__leave?cid='+encodeURIComponent(cid));}catch{}
 }
 window.addEventListener('pagehide',leave);
 window.addEventListener('beforeunload',leave);
})();
</script>
"""


class ServerState:
    """Tracks connected browser tabs and background stock refresh jobs."""

    def __init__(self):
        self.lock = threading.Lock()
        self.file_lock = threading.Lock()
        self.clients = {}  # cid -> Queue
        self.ever_connected = False
        self.started_at = time.monotonic()
        self.last_empty_at = None
        self.grace_until = 0.0
        self.shutdown_event = threading.Event()

        self.refresh_running = False
        self.refresh_message = ''
        self.refresh_proc = None

    def add_client(self, cid):
        q = queue.Queue()
        with self.lock:
            self.clients[cid] = q
            self.ever_connected = True
            self.last_empty_at = None
            self.grace_until = 0.0
            if self.refresh_running:
                q.put(('refresh', {'state': 'running', 'message': self.refresh_message}))
        return q

    def remove_client(self, cid):
        with self.lock:
            q = self.clients.pop(cid, None)
            if q is not None:
                q.put(None)
            if not self.clients and self.ever_connected:
                self.last_empty_at = time.monotonic()

    def broadcast(self, event_name, payload):
        with self.lock:
            targets = list(self.clients.values())
        for q in targets:
            q.put((event_name, payload))

    def should_shutdown(self):
        if self.shutdown_event.is_set():
            return True
        now = time.monotonic()
        with self.lock:
            if now < self.grace_until:
                return False
            if not self.ever_connected:
                return (now - self.started_at) >= STARTUP_TIMEOUT_SEC
            if not self.clients and self.last_empty_at is not None:
                return (now - self.last_empty_at) >= SHUTDOWN_GRACE_SEC
        return False

    def start_refresh(self):
        with self.lock:
            self.grace_until = max(self.grace_until, time.monotonic() + 20.0)
            if self.refresh_running:
                return False, self.refresh_message
            self.refresh_running = True
            self.refresh_message = '보틀벙커 재고 갱신 중…'
        self.broadcast('refresh', {'state': 'running', 'message': '보틀벙커 재고 갱신 중…'})
        thread = threading.Thread(target=self._run_refresh, daemon=True)
        thread.start()
        return True, '보틀벙커 재고 갱신 중…'

    def _run_refresh(self):
        proc = None
        error_line = ''
        try:
            proc = subprocess.Popen(
                [sys.executable, str(REFRESH_SCRIPT)],
                cwd=str(ROOT),
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )
            with self.lock:
                self.refresh_proc = proc

            if proc.stdout is not None:
                for raw in proc.stdout:
                    line = raw.strip()
                    if not line:
                        continue
                    if line.startswith('Jamsil stock:'):
                        progress = line.split(':', 1)[1].strip()
                        msg = f'잠실점 재고 확인 중… ({progress})'
                        with self.lock:
                            self.refresh_message = msg
                        self.broadcast('refresh', {'state': 'running', 'message': msg})
                    else:
                        error_line = line

            rc = proc.wait()
            if self.shutdown_event.is_set():
                return
            if rc == 0:
                self.broadcast('refresh', {'state': 'done'})
            else:
                detail = f'재고 갱신 실패: {error_line}' if error_line else '재고 갱신 실패 (기존 데이터 유지)'
                self.broadcast('refresh', {'state': 'error', 'message': detail})
        except Exception as exc:
            if not self.shutdown_event.is_set():
                self.broadcast('refresh', {'state': 'error', 'message': f'재고 갱신 오류: {exc}'})
        finally:
            with self.lock:
                self.refresh_running = False
                self.refresh_message = ''
                self.refresh_proc = None

    def terminate(self):
        self.shutdown_event.set()
        with self.lock:
            proc = self.refresh_proc
            queues = list(self.clients.values())
            self.clients.clear()
        for q in queues:
            q.put(None)
        if proc is not None and proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=3)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass


class CellarHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, server_address, handler_cls, state):
        self.state = state
        super().__init__(server_address, handler_cls)


class CellarHandler(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST_DIR), **kwargs)

    def log_message(self, format, *args):
        # Keep local server log concise
        pass

    def end_headers(self):
        path = urlsplit(self.path).path
        if path.startswith('/assets/thumbs/'):
            self.send_header('Cache-Control', 'public, max-age=86400')
        else:
            self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        super().end_headers()

    def _send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlsplit(self.path)
        path = parsed.path

        if path == '/__health':
            with self.server.state.lock:
                clients = len(self.server.state.clients)
                refreshing = self.server.state.refresh_running
            self._send_json({'app': APP_ID, 'clients': clients, 'refreshing': refreshing})
            return

        if path == '/__entries':
            self._handle_list_entries()
            return

        if path == '/wine-detail':
            qs = parse_qs(parsed.query)
            self._handle_wine_detail(qs)
            return

        if path == '/__session':
            qs = parse_qs(parsed.query)
            cid = qs.get('cid', [f'anon-{time.monotonic_ns()}'])[0]
            self._handle_sse(cid)
            return

        if path in ('/', '/index.html'):
            self._serve_index()
            return

        super().do_GET()

    def do_PUT(self):
        path = urlsplit(self.path).path
        if not path.startswith('/__entries/'):
            self._send_json({'error': 'not found'}, status=404)
            return
        entry_id = path[len('/__entries/'):]
        if not UUID_RE.match(entry_id):
            self._send_json({'error': 'invalid entry id'}, status=400)
            return
        length = int(self.headers.get('Content-Length') or 0)
        if length <= 0 or length > MAX_ENTRY_BYTES:
            self._send_json({'error': 'invalid payload size'}, status=400)
            return
        raw = self.rfile.read(length)
        try:
            entry = json.loads(raw.decode('utf-8'))
        except (UnicodeDecodeError, ValueError):
            self._send_json({'error': 'invalid json'}, status=400)
            return
        if not isinstance(entry, dict) or entry.get('id') != entry_id or not isinstance(entry.get('wine'), str) or not isinstance(entry.get('date'), str):
            self._send_json({'error': 'invalid entry schema'}, status=400)
            return
        with self.server.state.file_lock:
            USER_ENTRIES_DIR.mkdir(parents=True, exist_ok=True)
            target = USER_ENTRIES_DIR / f'{entry_id}.json'
            tmp = USER_ENTRIES_DIR / f'{entry_id}.json.tmp'
            tmp.write_text(json.dumps(entry, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            tmp.replace(target)
        self._send_json({'ok': True, 'id': entry_id})

    def do_DELETE(self):
        path = urlsplit(self.path).path
        if not path.startswith('/__entries/'):
            self._send_json({'error': 'not found'}, status=404)
            return
        entry_id = path[len('/__entries/'):]
        if not UUID_RE.match(entry_id):
            self._send_json({'error': 'invalid entry id'}, status=400)
            return
        with self.server.state.file_lock:
            target = USER_ENTRIES_DIR / f'{entry_id}.json'
            if target.exists():
                target.unlink()
        self._send_json({'ok': True, 'id': entry_id})

    def _handle_list_entries(self):
        entries = []
        with self.server.state.file_lock:
            if USER_ENTRIES_DIR.exists():
                for file_path in sorted(USER_ENTRIES_DIR.glob('*.json')):
                    if not UUID_RE.match(file_path.stem):
                        continue
                    try:
                        data = json.loads(file_path.read_text(encoding='utf-8'))
                        if isinstance(data, dict) and data.get('id') == file_path.stem:
                            entries.append(data)
                    except (OSError, ValueError):
                        continue
        self._send_json({'storage': 'file', 'dir': str(USER_ENTRIES_DIR), 'entries': entries})

    def _handle_wine_detail(self, qs):
        wid = (qs.get('id') or [''])[0].strip()
        is_liquor = wid.startswith('liquor-')
        item_cd = (qs.get('item_cd') or [''])[0].strip()
        if not item_cd:
            if wid.startswith('official-'):
                item_cd = wid[len('official-'):]
            elif is_liquor:
                item_cd = wid[len('liquor-'):]
        if not item_cd.isdigit():
            self._send_json({'error': 'invalid item_cd'}, status=400)
            return

        db_path = ROOT / 'data' / 'stock.sqlite'
        if is_liquor:
            self._handle_liquor_detail(db_path, item_cd)
            return

        row = None
        try:
            with sqlite3.connect(db_path) as db:
                db.execute(
                    'CREATE TABLE IF NOT EXISTS wine_profile('
                    'item_code TEXT PRIMARY KEY, sugar INTEGER, acidity INTEGER, tannin INTEGER, '
                    'body INTEGER, tasting_note TEXT, pairings TEXT, region TEXT, grapes TEXT, '
                    'vintage TEXT, alcohol REAL, checked_at TEXT, volume INTEGER)'
                )
                cols = {r[1] for r in db.execute('PRAGMA table_info(wine_profile)')}
                if 'volume' not in cols:
                    db.execute('ALTER TABLE wine_profile ADD COLUMN volume INTEGER')
                row = db.execute(
                    'SELECT sugar, acidity, tannin, body, tasting_note, pairings, region, grapes, vintage, alcohol, volume '
                    'FROM wine_profile WHERE item_code = ?',
                    (item_cd,),
                ).fetchone()
        except sqlite3.Error:
            row = None

        if row is None:
            try:
                sys.path.insert(0, str(ROOT / 'scripts'))
                from refresh_taste import fetch_wine_profile
                fetched = fetch_wine_profile(item_cd)
                if fetched is not None:
                    with sqlite3.connect(db_path) as db:
                        db.execute('INSERT OR REPLACE INTO wine_profile VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', fetched)
                        db.commit()
                    row = (*fetched[1:11], fetched[12])
            except Exception:
                row = None

        if row is None:
            self._send_json({'error': 'not found'}, status=404)
            return

        sugar, acidity, tannin, body, note, pairings, region, grapes, vintage, alc, vol = row
        self._send_json({
            'bunkerTaste': {
                'sugar': sugar,
                'acidity': acidity,
                'tannin': tannin,
                'body': body,
                'pairings': pairings or '',
                'note': note or '',
                'vol': vol,
            },
            'region': region,
            'grapes': grapes,
            'vintage': vintage,
            'alc': alc,
        })

    def _handle_liquor_detail(self, db_path, item_cd):
        row = None
        try:
            with sqlite3.connect(db_path) as db:
                db.execute(
                    'CREATE TABLE IF NOT EXISTS liquor_profile('
                    'item_code TEXT PRIMARY KEY, aromas TEXT, tastes TEXT, finishes TEXT, '
                    'country TEXT, region TEXT, alcohol TEXT, volume TEXT, sake_yn TEXT, '
                    'rice_pr REAL, sake_mv REAL, acidity TEXT, distillery TEXT, dist_desc TEXT, checked_at TEXT)'
                )
                row = db.execute(
                    'SELECT aromas, tastes, finishes, country, region, alcohol, volume, '
                    'sake_yn, rice_pr, sake_mv, acidity, distillery, dist_desc '
                    'FROM liquor_profile WHERE item_code = ?',
                    (item_cd,),
                ).fetchone()
        except sqlite3.Error:
            row = None

        if row is None:
            try:
                sys.path.insert(0, str(ROOT / 'scripts'))
                from refresh_liquor import fetch_liquor_profile
                fetched = fetch_liquor_profile(item_cd)
                if fetched is not None:
                    with sqlite3.connect(db_path) as db:
                        db.execute('INSERT OR REPLACE INTO liquor_profile VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', fetched)
                        db.commit()
                    row = fetched[1:14]
            except Exception:
                row = None

        if row is None:
            self._send_json({'error': 'not found'}, status=404)
            return

        aromas, tastes, finishes, country, region, alc, vol, sake_yn, rice_pr, smv, acidity, dist, desc = row
        rating_obj = None
        try:
            with sqlite3.connect(db_path) as db:
                rrow = db.execute(
                    "SELECT rating, review_count, ds_url, ds_name FROM liquor_rating "
                    "WHERE item_code = ? AND status = 'matched' AND rating > 0",
                    (item_cd,),
                ).fetchone()
                if rrow:
                    rating_obj = {'rating': rrow[0], 'count': rrow[1], 'url': rrow[2] or '', 'name': rrow[3] or ''}
        except sqlite3.Error:
            rating_obj = None

        self._send_json({
            'liquorProfile': {
                'aromas': aromas or '',
                'tastes': tastes or '',
                'finishes': finishes or '',
                'country': country or '',
                'region': region or '',
                'alc': alc or '',
                'vol': vol or '',
                'sake': sake_yn == 'Y',
                'ricePr': rice_pr,
                'smv': smv,
                'acidity': acidity or '',
                'dist': dist or '',
                'desc': desc or '',
            },
            'liquorRating': rating_obj,
        })

    def do_POST(self):
        parsed = urlsplit(self.path)
        path = parsed.path

        # Drain any request body so keep-alive connections stay clean
        length = int(self.headers.get('Content-Length') or 0)
        if length > 0:
            self.rfile.read(length)

        if path == '/__leave':
            qs = parse_qs(parsed.query)
            cid = qs.get('cid', [''])[0]
            if cid:
                self.server.state.remove_client(cid)
            self._send_json({'ok': True})
            return

        if path == '/__refresh':
            started, message = self.server.state.start_refresh()
            self._send_json({'started': started, 'status': 'running', 'message': message})
            return

        self._send_json({'error': 'not found'}, status=404)

    def _serve_index(self):
        html = (DIST_DIR / 'index.html').read_text(encoding='utf-8')
        if '</html>' in html:
            html = html.replace('</html>', CLIENT_BRIDGE_SNIPPET + '</html>', 1)
        else:
            html += CLIENT_BRIDGE_SNIPPET
        body = html.encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_sse(self, cid):
        state = self.server.state
        q = state.add_client(cid)
        try:
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
            self.send_header('X-Accel-Buffering', 'no')
            self.end_headers()
            self.close_connection = True
            self.wfile.write(b': connected\n\n')
            self.wfile.flush()

            while not state.shutdown_event.is_set():
                try:
                    item = q.get(timeout=SSE_PING_SEC)
                except queue.Empty:
                    self.wfile.write(b': ping\n\n')
                    self.wfile.flush()
                    continue

                if item is None:
                    break
                event_name, payload = item
                frame = f'event: {event_name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n'
                self.wfile.write(frame.encode('utf-8'))
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            state.remove_client(cid)


def fetch_health(timeout=1.0):
    try:
        with urlopen(f'{BASE_URL}/__health', timeout=timeout) as resp:
            if resp.status != 200:
                return None
            data = json.loads(resp.read().decode('utf-8'))
            if data.get('app') == APP_ID:
                return data
    except (URLError, OSError, ValueError):
        return None
    return None


def trigger_refresh(timeout=3.0):
    req = Request(f'{BASE_URL}/__refresh', method='POST', data=b'')
    with urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode('utf-8'))


def open_browser(url):
    if sys.platform == 'darwin':
        subprocess.run(['open', url], check=False)
    else:
        webbrowser.open(url)


def run_server():
    state = ServerState()
    try:
        httpd = CellarHTTPServer((HOST, PORT), CellarHandler, state)
    except OSError as exc:
        print(f'[CellarNote] {HOST}:{PORT} 포트를 열 수 없습니다: {exc}', file=sys.stderr, flush=True)
        sys.exit(1)

    def handle_signal(signum, frame):
        state.terminate()
        threading.Thread(target=httpd.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, handle_signal)
    signal.signal(signal.SIGINT, handle_signal)

    def watchdog():
        while not state.shutdown_event.is_set():
            if state.should_shutdown():
                state.terminate()
                httpd.shutdown()
                return
            time.sleep(0.5)

    threading.Thread(target=watchdog, daemon=True).start()

    try:
        httpd.serve_forever(poll_interval=0.5)
    finally:
        state.terminate()
        httpd.server_close()


def launch():
    health = fetch_health()
    if health is not None:
        print(f'[CellarNote] 기존 서버({BASE_URL})가 실행 중입니다. 창을 열고 백그라운드 재고 갱신을 시작합니다.')
        try:
            res = trigger_refresh()
            if res.get('started'):
                print('[CellarNote] 보틀벙커 재고 갱신을 시작했습니다. 완료되면 페이지가 자동 새로고침됩니다.')
            else:
                print('[CellarNote] 이미 재고 갱신이 진행 중입니다.')
        except (URLError, OSError, ValueError) as exc:
            print(f'[CellarNote] 재고 갱신 요청 실패: {exc}', file=sys.stderr)
        open_browser(BASE_URL)
        return

    # Check if another non-CellarNote service occupies port 8000
    try:
        with socket.create_connection((HOST, PORT), timeout=0.3):
            print(f'[CellarNote] 오류: {BASE_URL} 포트를 다른 프로그램이 사용 중입니다.', file=sys.stderr)
            sys.exit(1)
    except OSError:
        pass

    log_path = Path(tempfile.gettempdir()) / 'cellarnote-server.log'
    with open(log_path, 'ab') as log_file:
        proc = subprocess.Popen(
            [sys.executable, str(Path(__file__).resolve()), '--serve'],
            cwd=str(ROOT),
            stdin=subprocess.DEVNULL,
            stdout=log_file,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )

    deadline = time.monotonic() + 10.0
    while time.monotonic() < deadline:
        if fetch_health(timeout=0.5) is not None:
            print(f'[CellarNote] 로컬 서버 시작 완료: {BASE_URL}')
            print('[CellarNote] 브라우저 탭을 모두 닫으면 서버가 자동으로 종료됩니다.')
            open_browser(BASE_URL)
            return
        if proc.poll() is not None:
            print(f'[CellarNote] 서버 시작에 실패했습니다. 로그를 확인하세요: {log_path}', file=sys.stderr)
            sys.exit(1)
        time.sleep(0.1)

    print(f'[CellarNote] 서버 응답 시간 초과. 로그를 확인하세요: {log_path}', file=sys.stderr)
    sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description='CellarNote local server and launcher')
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--serve', action='store_true', help='Run the local HTTP server directly')
    group.add_argument('--launch', action='store_true', help='Start server (or refresh existing) and open browser')
    args = parser.parse_args()

    if args.serve:
        run_server()
    else:
        launch()


if __name__ == '__main__':
    main()
