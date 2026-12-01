#!/usr/bin/env python3
"""IB ADVANCED TOOLKIT V10 local web/API server with multi-source script searcher."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs, quote
import json, sqlite3, time, uuid, urllib.request, ssl, ipaddress, socket, os, re

ROOT = Path(__file__).resolve().parent
DB = Path(os.environ.get('IB_DB') or (ROOT / 'ib_vault.sqlite3'))
MAX_BODY = 2_500_000


def db_init():
    with sqlite3.connect(DB) as c:
        c.execute(
            '''CREATE TABLE IF NOT EXISTS scripts (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, author TEXT,
                description TEXT, code TEXT NOT NULL, image TEXT,
                category TEXT, created INTEGER
            )'''
        )
        c.execute(
            '''CREATE TABLE IF NOT EXISTS pastes (
                id TEXT PRIMARY KEY, title TEXT, code TEXT NOT NULL, created INTEGER
            )'''
        )


def read_json(handler, limit=None):
    n = int(handler.headers.get('Content-Length', '0'))
    if n < 1 or n > (limit or MAX_BODY):
        raise ValueError('حجم الطلب غير صالح أو أكبر من الحد المسموح')
    return json.loads(handler.rfile.read(n).decode('utf-8'))


def fetch_json(url, timeout=7):
    req = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36',
        'Accept': 'application/json'
    })
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        return json.loads(resp.read().decode('utf-8', errors='replace'))


def _parse_ts(v):
    """يحوّل createdAt/updatedAt إلى timestamp (ثواني) أو 0."""
    if not v:
        return 0
    try:
        if isinstance(v, (int, float)):
            return float(v) / (1000 if v > 1e11 else 1)
        from datetime import datetime
        t = str(v).replace('Z', '+00:00')
        return datetime.fromisoformat(t).timestamp()
    except Exception:
        return 0


def build_sources(q_enc, sort, pages):
    """قائمة المصادر. كل صفحة إضافية تجلب سكربتات أقدم، فلا تختفي سكربتات أقدم من شهرين."""
    sb_sort = {'views': 'views', 'likes': 'likeCount', 'new': 'createdAt', 'old': 'createdAt', 'updated': 'updatedAt'}.get(sort, 'updatedAt')
    sb_order = 'asc' if sort == 'old' else 'desc'
    rs_sort = {'views': 'views', 'likes': 'likes', 'new': 'date', 'old': 'date', 'updated': 'date'}.get(sort, 'date')
    rs_order = 'asc' if sort == 'old' else 'desc'
    out = []
    for pg in range(1, pages + 1):
        base = f'https://scriptblox.com/api/script/search?q={q_enc}&page={pg}&max=20&sortBy={sb_sort}&order={sb_order}'
        out.append((f'ScriptBlox p{pg}', base))
        out.append((f'ScriptBlox-Free p{pg}', base + '&mode=free'))
        out.append((f'ScriptBlox-Universal p{pg}', base + '&universal=1'))
        out.append((f'RScripts p{pg}', f'https://rscripts.net/api/v2/scripts?page={pg}&q={q_enc}&orderBy={rs_sort}&sort={rs_order}'))
    out.append(('ScriptBlox-Trending', 'https://scriptblox.com/api/script/trending'))
    out.append(('ScriptBlox-Latest', 'https://scriptblox.com/api/script/fetch?page=1'))
    out.append(('RScripts-Trending', 'https://rscripts.net/api/v2/trending'))
    return out


def search_multi_sources(query, filt='All', sort='updated', pages=3, age='all'):
    from concurrent.futures import ThreadPoolExecutor
    q = (query or '').strip() or 'Universal'
    q_enc = quote(q)
    pages = max(1, min(int(pages or 1), 6))
    sources = build_sources(q_enc, sort, pages)

    def work(item):
        name, url = item
        try:
            return name, fetch_json(url, timeout=9)
        except Exception:
            return name, None

    with ThreadPoolExecutor(max_workers=10) as ex:
        results = list(ex.map(work, sources))

    combined, seen, active = [], set(), []
    now = time.time()
    for src_name, data in results:
        if not isinstance(data, dict):
            continue
        arr = data.get('scripts') or (data.get('result') or {}).get('scripts') or data.get('data') or data.get('result') or []
        if isinstance(arr, dict):
            arr = arr.get('scripts') or []
        if not isinstance(arr, list):
            continue
        base_name = src_name.split(' p')[0]
        if arr and base_name not in active:
            active.append(base_name)
        for s in arr:
            if not isinstance(s, dict):
                continue
            title = str(s.get('title') or s.get('name') or 'Unknown Script').strip()
            code = str(s.get('script') or s.get('rawScript') or s.get('code') or '').strip()
            sid = str(s.get('_id') or s.get('id') or '')
            if not code and sid and 'ScriptBlox' in src_name:
                code = f"loadstring(game:HttpGet('https://scriptblox.com/api/script/raw/{sid}'))()"
            if not code:
                continue
            sig = (title.lower().replace(' ', '') + '_' + code[:40].lower().replace(' ', ''))
            if sig in seen:
                continue
            seen.add(sig)

            g = s.get('game')
            game_name = g.get('name', 'Universal') if isinstance(g, dict) else (str(g) if g else 'Universal')
            has_key = bool(s.get('key') or s.get('keySystem'))
            verified = bool(s.get('verified'))
            views = int(s.get('views') or 0)
            likes = int(s.get('likeCount') or s.get('likes') or 0)
            created = s.get('createdAt') or s.get('created_at') or s.get('updatedAt') or ''
            ts = _parse_ts(created)
            age_days = int((now - ts) / 86400) if ts else -1

            if filt == 'Keyless' and has_key:
                continue
            if filt == 'Verified' and not verified:
                continue
            if age == 'old' and not (age_days >= 60):
                continue
            if age == 'new' and not (0 <= age_days < 60):
                continue

            combined.append({
                'id': sid or sig, 'title': title, 'game': game_name, 'key': has_key,
                'verified': verified, 'views': views, 'likes': likes, 'source': base_name,
                'created': created, 'ts': ts, 'ageDays': age_days, 'code': code
            })

    if sort == 'views' or filt == 'Trending':
        combined.sort(key=lambda x: x.get('views', 0), reverse=True)
    elif sort == 'likes':
        combined.sort(key=lambda x: x.get('likes', 0), reverse=True)
    elif sort == 'old':
        combined.sort(key=lambda x: x.get('ts') or 1e18)
    elif sort in ('new', 'updated'):
        combined.sort(key=lambda x: x.get('ts', 0), reverse=True)
    return {'ok': True, 'scripts': combined[:300], 'sources': active, 'total': len(combined)}


ALLOWED_HOSTS = (
    'pastebin.com', 'raw.githubusercontent.com', 'gist.githubusercontent.com', 'github.com',
    'gitlab.com', 'rentry.co', 'rentry.org', 'scriptblox.com', 'rscripts.net', 'cdn.rscripts.net',
    'pastefy.app', 'paste.ee', 'controlc.com', 'hastebin.com', 'sourceb.in', 'glot.io',
    'cdn.discordapp.com', 'luarmor.net', 'api.luarmor.net', 'raw.githack.com', 'cdn.jsdelivr.net',
    'api.rscripts.net', 'ghostbin.org', 'pastes.io', 'paste.rs', 'thumbnails.roblox.com', 'tr.rbxcdn.com', 'create.roblox.com'
)


def host_ok(url):
    p = urlparse(url)
    if p.scheme not in ('http', 'https') or not p.hostname:
        return False
    h = p.hostname.lower()
    if not any(h == a or h.endswith('.' + a) for a in ALLOWED_HOSTS):
        return False
    try:
        for info in socket.getaddrinfo(h, None):
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                return False
    except Exception:
        return False
    return True


def normalize_url(url):
    u = (url or '').strip()
    if u.startswith('pastebin.com/') or u.startswith('www.pastebin.com/'):
        u = 'https://' + u
    p = urlparse(u)
    if p.hostname in ('pastebin.com', 'www.pastebin.com') and p.path and not p.path.startswith('/raw/'):
        key = p.path.strip('/').split('/')[-1]
        if key:
            return 'https://pastebin.com/raw/' + key
    if p.hostname == 'github.com' and '/blob/' in p.path:
        return 'https://raw.githubusercontent.com' + p.path.replace('/blob/', '/', 1)
    return u


def _get(url, limit=3_000_000):
    if not host_ok(url):
        raise ValueError('الرابط غير مسموح (مواقع السكربتات المعروفة فقط)')
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36'})
    with urllib.request.urlopen(req, timeout=12, context=ssl.create_default_context()) as r:
        raw = r.read(limit + 1)
    if len(raw) > limit:
        raise ValueError('الملف أكبر من 3MB')
    return raw.decode('utf-8', errors='replace')


def fetch_text(url, limit=3_000_000):
    """يدعم raw مباشر، وصفحات scriptblox / rscripts (يحوّلها لـ raw تلقائياً)."""
    url = normalize_url(url)
    p = urlparse(url)
    h = (p.hostname or '').lower()
    segs = [x for x in p.path.split('/') if x]
    if h.endswith('scriptblox.com') and len(segs) >= 2 and segs[0] == 'script':
        d = json.loads(_get('https://scriptblox.com/api/script/' + quote(segs[1]), limit))
        code = (d.get('script') or {}).get('script')
        if code:
            return code
    if h.endswith('rscripts.net') and len(segs) >= 2 and segs[0] == 'script':
        html = _get(url, limit)
        m = re.search(r'(?:https://rscripts\.net)?/raw/[A-Za-z0-9_\-.]+', html)
        if m:
            return _get('https://rscripts.net' + m.group(0)[m.group(0).index('/raw/'):], limit)
    txt = _get(url, limit)
    st = txt.lstrip()[:1]
    if st == '{' and h.endswith('scriptblox.com'):
        try:
            c = (json.loads(txt).get('script') or {}).get('script')
            if c:
                return c
        except Exception:
            pass
    return txt


def backup_dump():
    with sqlite3.connect(DB) as c:
        c.row_factory = sqlite3.Row
        pastes = [dict(r) for r in c.execute('SELECT id,title,code,created FROM pastes ORDER BY created')]
        scripts = [dict(r) for r in c.execute('SELECT id,name,author,description,code,image,category,created FROM scripts ORDER BY created')]
    return {'format': 'ib-server-backup', 'version': 1, 'exported': int(time.time()), 'pastes': pastes, 'scripts': scripts}


def backup_restore(d):
    np_ = ns = 0
    with sqlite3.connect(DB) as c:
        for p in d.get('pastes') or []:
            pid = re.sub(r'[^A-Za-z0-9_-]', '', str(p.get('id', '')))[:32]
            code = str(p.get('code', ''))
            if not pid or not code.strip():
                continue
            c.execute('INSERT OR REPLACE INTO pastes VALUES (?,?,?,?)',
                      (pid, str(p.get('title', 'paste'))[:80], code, int(p.get('created') or time.time())))
            np_ += 1
        for sc in d.get('scripts') or []:
            if not sc.get('id') or not sc.get('name') or not sc.get('code'):
                continue
            c.execute('INSERT OR REPLACE INTO scripts VALUES (?,?,?,?,?,?,?,?)',
                      (str(sc['id'])[:64], str(sc['name'])[:100], str(sc.get('author', ''))[:60],
                       str(sc.get('description', ''))[:1000], str(sc['code']), str(sc.get('image', '')),
                       str(sc.get('category', 'أخرى'))[:40], int(sc.get('created') or time.time())))
            ns += 1
    return np_, ns


def asset_thumb_url(aid):
    aid = int(aid)
    d = fetch_json(f'https://thumbnails.roblox.com/v1/assets?assetIds={aid}&size=420x420&format=Png&isCircular=false')
    items = d.get('data') or []
    if items and items[0].get('imageUrl'):
        return items[0]['imageUrl']
    raise ValueError('لا توجد صورة لهذا الـ ID')


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Access-Control-Allow-Origin', '*')
        super().end_headers()

    def send_json(self, code, obj):
        raw = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        if path == '/api/fetch':
            qs = parse_qs(parsed.query)
            try:
                txt = fetch_text((qs.get('url') or [''])[0])
                raw = txt.encode('utf-8')
                self.send_response(200)
                self.send_header('Content-Type', 'text/plain; charset=utf-8')
                self.send_header('Content-Length', str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
            except Exception as e:
                self.send_json(502, {'ok': False, 'error': str(e)})
            return
        if path == '/api/asset':
            qs = parse_qs(parsed.query)
            try:
                img = asset_thumb_url((qs.get('id') or ['0'])[0])
                self.send_response(302)
                self.send_header('Location', img)
                self.send_header('Cache-Control', 'max-age=3600')
                self.end_headers()
            except Exception as e:
                self.send_json(404, {'ok': False, 'error': str(e)})
            return
        if path.startswith('/raw/'):
            pid = path[5:].split('/')[0].split('.')[0]
            with sqlite3.connect(DB) as c:
                row = c.execute('SELECT code FROM pastes WHERE id=?', (pid,)).fetchone()
            if not row:
                return self.send_json(404, {'error': 'غير موجود'})
            raw = row[0].encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Length', str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        if path == '/api/backup':
            raw = json.dumps(backup_dump(), ensure_ascii=False).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Disposition', 'attachment; filename="ib-server-backup.json"')
            self.send_header('Content-Length', str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        if path == '/api/pastes':
            with sqlite3.connect(DB) as c:
                rows = c.execute('SELECT id,title,length(code),created FROM pastes ORDER BY created DESC LIMIT 100').fetchall()
            return self.send_json(200, [{'id': r[0], 'title': r[1], 'size': r[2], 'created': r[3]} for r in rows])
        if path == '/api/health':
            return self.send_json(200, {'ok': True, 'name': 'IB ADVANCED TOOLKIT API', 'version': '13.1', 'ocr': 'local'})
        if path == '/api/script-search':
            qs = parse_qs(parsed.query)
            q = (qs.get('q') or ['Universal'])[0]
            filt = (qs.get('filter') or ['All'])[0]
            sort = (qs.get('sort') or ['updated'])[0]
            pages = (qs.get('pages') or ['3'])[0]
            age = (qs.get('age') or ['all'])[0]
            return self.send_json(200, search_multi_sources(q, filt, sort, pages, age))
        if path == '/api/scripts':
            with sqlite3.connect(DB) as c:
                c.row_factory = sqlite3.Row
                rows = c.execute(
                    'SELECT id,name,author,description,code,image,category,created FROM scripts ORDER BY created DESC LIMIT 250'
                ).fetchall()
            return self.send_json(200, [dict(x) for x in rows])
        return super().do_GET()

    def do_POST(self):
        pth = urlparse(self.path).path
        if pth == '/api/restore':
            try:
                a, b = backup_restore(read_json(self, 60_000_000))
                return self.send_json(200, {'ok': True, 'pastes': a, 'scripts': b})
            except (ValueError, json.JSONDecodeError) as e:
                return self.send_json(400, {'error': str(e)})
            except Exception:
                return self.send_json(500, {'error': 'حدث خطأ داخلي'})
        if urlparse(self.path).path == '/api/paste':
            try:
                x = read_json(self)
                code = str(x.get('code', ''))
                if not code.strip():
                    return self.send_json(400, {'error': 'النص فارغ'})
                if len(code) > 1_500_000:
                    return self.send_json(413, {'error': 'النص أكبر من الحد'})
                pid = str(x.get('id') or '')
                title = str(x.get('title', ''))[:80] or 'paste'
                with sqlite3.connect(DB) as c:
                    if pid and c.execute('SELECT 1 FROM pastes WHERE id=?', (pid,)).fetchone():
                        c.execute('UPDATE pastes SET code=?, title=? WHERE id=?', (code, title, pid))
                    else:
                        pid = uuid.uuid4().hex[:10]
                        c.execute('INSERT INTO pastes VALUES (?,?,?,?)', (pid, title, code, int(time.time())))
                return self.send_json(201, {'ok': True, 'id': pid, 'raw': '/raw/' + pid})
            except (ValueError, json.JSONDecodeError) as e:
                return self.send_json(400, {'error': str(e)})
            except Exception:
                return self.send_json(500, {'error': 'حدث خطأ داخلي'})
        if urlparse(self.path).path != '/api/scripts':
            return self.send_json(404, {'error': 'المسار غير موجود'})
        try:
            x = read_json(self)
            name = str(x.get('name', '')).strip()[:100]
            code = str(x.get('code', ''))
            if not name or not code:
                return self.send_json(400, {'error': 'الاسم والكود مطلوبان'})
            if len(code) > 1_000_000:
                return self.send_json(413, {'error': 'الكود أكبر من الحد المسموح'})
            image = str(x.get('image', ''))
            if len(image) > 1_700_000:
                return self.send_json(413, {'error': 'الصورة أكبر من الحد المسموح'})
            item = (
                str(uuid.uuid4()), name, str(x.get('author', 'مستخدم'))[:60],
                str(x.get('description', ''))[:1000], code, image,
                str(x.get('category', 'أخرى'))[:40], int(time.time())
            )
            with sqlite3.connect(DB) as c:
                c.execute('INSERT INTO scripts VALUES (?,?,?,?,?,?,?,?)', item)
            return self.send_json(201, {'ok': True, 'id': item[0]})
        except (ValueError, json.JSONDecodeError) as e:
            return self.send_json(400, {'error': str(e)})
        except Exception:
            return self.send_json(500, {'error': 'حدث خطأ داخلي'})

    def log_message(self, fmt, *args):
        print('[IB]', fmt % args)


if __name__ == '__main__':
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument('port', nargs='?', type=int, default=8080)
    p.add_argument('--host', default='0.0.0.0')
    a = p.parse_args()
    db_init()
    print(f'IB ADVANCED TOOLKIT V10: http://127.0.0.1:{a.port}')
    ThreadingHTTPServer((a.host, a.port), Handler).serve_forever()
