import io, json, os, threading, sys, urllib.request, webbrowser, hashlib, subprocess
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

FROZEN = getattr(sys, 'frozen', False)
if not FROZEN:
    sys.path.insert(0, str(Path(__file__).resolve().parent / 'scripts'))
from catalog import CACHE, DATA_CACHE, DATA_ROOT, ROOT, parse
from mimetypes import guess_type
from urllib.parse import unquote, urlparse
import re

BIND_HOST = os.environ.get('PANELMIND_HOST', '127.0.0.1')
BIND_PORT = int(os.environ.get('PORT') or os.environ.get('PANELMIND_PORT') or '18761')
CLOUD_MODE = (BIND_HOST == '0.0.0.0')
CLIENT_HOST = '127.0.0.1' if CLOUD_MODE else BIND_HOST
HOST = f'{CLIENT_HOST}:{BIND_PORT}'
URL = 'http://' + HOST
COMP_DIR = ROOT / '元器件库'
CUSTOM_DIR = COMP_DIR / '自定义补充'
DATA_COMP_DIR = DATA_ROOT / '元器件库'
DATA_CUSTOM_DIR = DATA_COMP_DIR / '自定义补充'
PROJECTS_DIR = DATA_ROOT / 'projects'
PROJECTS_BACKUP_DIR = PROJECTS_DIR / 'backups'
_SEPARATE_DATA = FROZEN or bool(os.environ.get('PANELMIND_DATA_DIR'))

if FROZEN and sys.stdout is None:
    try:
        DATA_ROOT.mkdir(parents=True, exist_ok=True)
        _log = open(DATA_ROOT / 'panelmind.log', 'a', encoding='utf8')
        sys.stdout = _log
        sys.stderr = _log
    except Exception:
        sys.stdout = open(os.devnull, 'w', encoding='utf8')
        sys.stderr = sys.stdout


def read(name, folder=None):
    f = (folder or CACHE) / name
    return json.loads(f.read_text(encoding='utf8')) if f.exists() else []


def _is_empty(val):
    return val is None or val == '' or val == []


def merge(rows):
    by_id = {}
    for r in rows:
        if not isinstance(r, dict) or not r.get('id'):
            continue
        rid = r['id']
        cur = by_id.get(rid)
        if cur is None:
            by_id[rid] = dict(r)
            continue
        cur_src = cur.get('pinSource', '')
        new_src = r.get('pinSource', '')
        # Preserve factory/manual pins against lower-confidence template pins
        protect_pins = (
            bool(cur.get('pins'))
            and (cur_src in ('厂家宏', '人工核定') or (not cur_src and cur.get('source') == '本机西门子 EDZ'))
            and new_src != '人工核定'
        )
        for k, v in r.items():
            if k == 'pins' and protect_pins:
                continue
            if k == 'pinSource' and protect_pins:
                continue
            if not _is_empty(v) or k not in cur:
                cur[k] = v
    return list(by_id.values())


def read_component_library(custom=False, comp_dir=None, custom_dir=None):
    comp_dir = comp_dir or COMP_DIR
    custom_dir = custom_dir or CUSTOM_DIR
    if not comp_dir.is_dir():
        return []
    rows = []
    files = sorted(comp_dir.rglob('*.json'))
    for f in files:
        in_custom = custom_dir in f.parents
        if in_custom != custom:
            continue
        try:
            data = json.loads(f.read_text(encoding='utf8'))
        except Exception as e:
            print('component load error:', f, repr(e))
            continue
        items = data if isinstance(data, list) else [data] if isinstance(data, dict) else []
        rel = f.relative_to(comp_dir).as_posix()
        for item in items:
            if isinstance(item, dict) and item.get('id'):
                rec = dict(item)
                rec.setdefault('libPath', rel)
                rows.append(rec)
    return rows


def load_all_parts():
    rows = (
        read('base.json', CACHE)
        + read_component_library(custom=False)
        + read('extra.json', CACHE)
        + read_component_library(custom=True)
    )
    if _SEPARATE_DATA:
        rows += read('extra.json', DATA_CACHE) + read_component_library(
            custom=True, comp_dir=DATA_COMP_DIR, custom_dir=DATA_CUSTOM_DIR
        )
    return merge(rows)


def _safe_filename(text):
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', '_', str(text or '').strip())
    return (cleaned or 'component')[:80]


def save_custom_component(item):
    if not isinstance(item, dict):
        raise ValueError('invalid payload')
    cid = str(item.get('id') or '').strip()
    model = str(item.get('model') or '').strip()
    name = str(item.get('name') or model).strip()
    w = float(item.get('w', 0))
    h = float(item.get('h', 0))
    d = float(item.get('d') or 0)
    if not cid or not model or not (0 < w <= 5000) or not (0 < h <= 5000) or d < 0 or d > 5000:
        raise ValueError('invalid dimensions or identity')
    pins = item.get('pins', [])
    if not isinstance(pins, list):
        raise ValueError('invalid pins')
    clean_pins = []
    for p in pins:
        if not isinstance(p, (list, tuple)) or len(p) < 3:
            raise ValueError('invalid pin item')
        pn = str(p[0]).strip()
        px = float(p[1])
        py = float(p[2])
        pdir = p[3] if len(p) > 3 and p[3] in ('上', '下', '左', '右') else None
        pz = float(p[4]) if len(p) > 4 and p[4] is not None else None
        if not pn:
            raise ValueError('empty pin name')
        entry = [pn, round(px, 2), round(py, 2), pdir]
        if pz is not None:
            entry.append(round(pz, 2))
        clean_pins.append(entry)

    record = {
        'id': cid,
        'brand': str(item.get('brand') or '').strip(),
        'seriesRaw': str(item.get('seriesRaw') or item.get('series') or '').strip(),
        'model': model,
        'name': name,
        'cat': str(item.get('cat') or '').strip(),
        'w': round(w, 2),
        'h': round(h, 2),
        'd': round(d, 2),
        'pins': clean_pins,
        'pinSource': '人工核定',
    }
    if item.get('source'):
        record['source'] = str(item['source'])
    if item.get('mount'):
        record['mount'] = str(item['mount'])
    if item.get('mesh'):
        record['mesh'] = str(item['mesh'])
    if item.get('axes'):
        record['axes'] = str(item['axes'])

    target_custom_dir = DATA_CUSTOM_DIR if _SEPARATE_DATA else CUSTOM_DIR
    target_custom_dir.mkdir(parents=True, exist_ok=True)
    fname = _safe_filename(cid) + '.json'
    target = target_custom_dir / fname
    temp = target_custom_dir / (fname + '.tmp')
    temp.write_text(json.dumps(record, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf8')
    temp.replace(target)
    return record, f'自定义补充/{fname}'


def _safe_project_id(raw):
    text = str(raw or '').strip()
    text = text.replace('..', '_')
    cleaned = re.sub(r'[^\w\u4e00-\u9fff-]+', '_', text).strip('._')
    return (cleaned or 'default_project')[:80]


def list_projects():
    if not PROJECTS_DIR.is_dir():
        return []
    out = []
    for f in PROJECTS_DIR.glob('*.panelmind.json'):
        if not f.is_file():
            continue
        pid = f.name[:-len('.panelmind.json')]
        try:
            data = json.loads(f.read_text(encoding='utf8'))
            cabs = data.get('cabinets') if isinstance(data, dict) else None
            cab_count = len(cabs) if isinstance(cabs, list) else (1 if isinstance(data, dict) and data.get('items') else 0)
            pname = (data.get('projectName') if isinstance(data, dict) else None) or pid
            updated = (data.get('updatedAt') if isinstance(data, dict) else None) or datetime.fromtimestamp(f.stat().st_mtime).isoformat(timespec='seconds')
            out.append({
                'id': pid,
                'projectName': str(pname),
                'cabinetCount': cab_count,
                'updatedAt': str(updated),
                'sizeBytes': f.stat().st_size,
            })
        except Exception:
            continue
    out.sort(key=lambda r: r['updatedAt'], reverse=True)
    return out


def save_project_file(payload):
    if not isinstance(payload, dict):
        raise ValueError('invalid project payload')
    cabs = payload.get('cabinets')
    if not isinstance(cabs, list) or not cabs:
        raise ValueError('cabinets must be non-empty list')
    pid = _safe_project_id(payload.get('id') or payload.get('projectName') or 'default_project')
    first_name = cabs[0].get('name') if isinstance(cabs[0], dict) else ''
    project_name = str(payload.get('projectName') or first_name or '控制柜工程').strip() or '控制柜工程'
    now = datetime.now()
    saved_at = now.isoformat(timespec='seconds')
    doc = {
        'id': pid,
        'projectName': project_name,
        'cabinets': cabs,
        'activeIdx': int(payload.get('activeIdx') or 0),
        'updatedAt': saved_at,
    }
    raw_text = json.dumps(doc, ensure_ascii=False, indent=2, allow_nan=False) + '\n'
    raw_bytes = raw_text.encode('utf8')
    if len(raw_bytes) > 30 * 1024 * 1024:
        raise ValueError('project exceeds 30MB limit')

    PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    target = (PROJECTS_DIR / f'{pid}.panelmind.json').resolve()
    if not target.is_relative_to(PROJECTS_DIR.resolve()):
        raise ValueError('invalid project path')
    temp = PROJECTS_DIR / f'{pid}.panelmind.tmp'
    temp.write_bytes(raw_bytes)
    temp.replace(target)

    backup_created = False
    is_auto = bool(payload.get('auto'))
    PROJECTS_BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    existing_backups = sorted(PROJECTS_BACKUP_DIR.glob(f'{pid}_*.json'))
    need_backup = not is_auto
    if is_auto:
        if not existing_backups:
            need_backup = True
        else:
            newest_mtime = existing_backups[-1].stat().st_mtime
            if now.timestamp() - newest_mtime >= 300:
                need_backup = True
    if need_backup:
        ts = now.strftime('%Y%m%d_%H%M%S')
        bpath = PROJECTS_BACKUP_DIR / f'{pid}_{ts}.json'
        bpath.write_bytes(raw_bytes)
        backup_created = True
        existing_backups = sorted(PROJECTS_BACKUP_DIR.glob(f'{pid}_*.json'))
        while len(existing_backups) > 10:
            oldest = existing_backups.pop(0)
            oldest.unlink(missing_ok=True)

    return {
        'ok': True,
        'id': pid,
        'projectName': project_name,
        'savedAt': saved_at,
        'backupCreated': backup_created,
    }


lock = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, data, mime='application/json', code=200):
        self.send_response(code)
        self.send_header('Content-Type', mime or 'application/octet-stream')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header(
            'Content-Security-Policy',
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
        )
        self.end_headers()
        self.wfile.write(data)

    def _host_allowed(self):
        h = self.headers.get('Host')
        return bool(h) if CLOUD_MODE else h == HOST

    def _origin_allowed(self):
        if not self._host_allowed():
            return False
        origin = self.headers.get('Origin') or ''
        if CLOUD_MODE:
            return not origin or urlparse(origin).netloc == self.headers.get('Host')
        return origin == URL

    def do_GET(self):
        if not self._host_allowed():
            return self.send_error(403)
        path = unquote(self.path.split('?')[0])
        if path == '/health':
            return self.send(b'PanelMind', 'text/plain')
        if path == '/parts':
            return self.send(json.dumps(load_all_parts(), ensure_ascii=False).encode('utf8'))
        if path == '/projects':
            return self.send(json.dumps(list_projects(), ensure_ascii=False).encode('utf8'))
        if path.startswith('/projects/'):
            raw_id = path[len('/projects/'):]
            if not raw_id or '/' in raw_id or '\\' in raw_id or '..' in raw_id:
                return self.send_error(404)
            pid = _safe_project_id(raw_id[:-len('.panelmind.json')] if raw_id.endswith('.panelmind.json') else raw_id)
            try:
                proj_root = PROJECTS_DIR.resolve()
                f = (PROJECTS_DIR / f'{pid}.panelmind.json').resolve()
                if not (f.is_relative_to(proj_root) and f.is_file()):
                    return self.send_error(404)
                return self.send(f.read_bytes(), 'application/json')
            except Exception:
                return self.send_error(404)
        if path.startswith('/components/'):
            rel = path[len('/components/'):]
            try:
                for base_dir in ([DATA_COMP_DIR, COMP_DIR] if _SEPARATE_DATA else [COMP_DIR]):
                    f = (base_dir / rel).resolve()
                    comp_root = base_dir.resolve()
                    if f.is_relative_to(comp_root) and f.is_file() and f.suffix.lower() in ('.png', '.jpg', '.jpeg', '.svg'):
                        return self.send(f.read_bytes(), guess_type(f.name)[0])
                return self.send_error(404)
            except Exception:
                return self.send_error(404)
        if path == '/':
            f = ROOT / 'dist/index.html'
        elif path in ('/favicon.svg', '/favicon.ico'):
            f = ROOT / 'dist' / 'favicon.svg'
            if f.is_file():
                return self.send(f.read_bytes(), 'image/svg+xml')
            return self.send_error(404)
        elif re.fullmatch(r'/assets/[\w.-]+\.(js|css)', path) and '..' not in path:
            f = (DATA_ROOT / 'dist' / path[1:]) if (_SEPARATE_DATA and (DATA_ROOT / 'dist' / path[1:]).is_file()) else (ROOT / 'dist' / path[1:])
        elif re.fullmatch(r'/library/[a-f0-9]{64}\.(png|jpe?g)', path):
            f = (DATA_ROOT / path[1:]) if (_SEPARATE_DATA and (DATA_ROOT / path[1:]).is_file()) else (ROOT / path[1:])
        else:
            return self.send_error(404)
        if not f.is_file():
            return self.send_error(404)
        self.send(f.read_bytes(), guess_type(f.name)[0])

    def do_POST(self):
        if not self._origin_allowed():
            return self.send_error(403)
        if self.path == '/import':
            try:
                size = int(self.headers['Content-Length'])
                if not 0 < size <= 80000000:
                    return self.send_error(413)
                with lock:
                    rows = parse(io.BytesIO(self.rfile.read(size)))
                    if not rows:
                        raise ValueError()
                    dest_cache = DATA_CACHE if _SEPARATE_DATA else CACHE
                    dest_cache.mkdir(parents=True, exist_ok=True)
                    existing = read('extra.json', dest_cache)
                    if _SEPARATE_DATA and not existing:
                        existing = read('extra.json', CACHE)
                    temp = dest_cache / 'extra.tmp'
                    temp.write_text(json.dumps(merge(existing + rows), allow_nan=False), encoding='utf8')
                    temp.replace(dest_cache / 'extra.json')
                self.send(json.dumps(len(rows)).encode())
            except Exception as e:
                print(repr(e))
                self.send_error(422)
        elif self.path == '/import3d':
            try:
                size = int(self.headers['Content-Length'])
                if not 0 < size <= 80000000:
                    return self.send_error(413)
                raw_name = unquote(self.headers.get('X-Filename', 'model.step'))
                ext = Path(raw_name).suffix.lower()
                if ext not in ('.step', '.stp', '.iges', '.igs', '.brep', '.stl', '.obj'):
                    return self.send_error(415)
                body = self.rfile.read(size)
                mesh_id = 'cad' + hashlib.sha1(body).hexdigest()[:12]
                dest_cache = DATA_CACHE if _SEPARATE_DATA else CACHE
                dest_cache.mkdir(parents=True, exist_ok=True)
                tmp_in = dest_cache / f'tmp_{mesh_id}{ext}'
                tmp_out = dest_cache / f'tmp_{mesh_id}.js'
                tmp_in.write_bytes(body)
                try:
                    proc = subprocess.run(
                        ['node', str(ROOT / 'scripts' / 'import_3d.cjs'), str(tmp_in), str(tmp_out)],
                        cwd=str(ROOT),
                        capture_output=True,
                        text=True,
                        timeout=90,
                        check=True,
                    )
                    meta = json.loads(proc.stdout.strip().splitlines()[-1])
                    js_bytes = tmp_out.read_bytes()
                finally:
                    tmp_in.unlink(missing_ok=True)
                    tmp_out.unlink(missing_ok=True)

                dest_folders = (DATA_ROOT / 'dist' / 'assets',) if FROZEN else (ROOT / 'dist' / 'assets', ROOT / 'public' / 'assets')
                for folder in dest_folders:
                    folder.mkdir(parents=True, exist_ok=True)
                    (folder / f'{mesh_id}.js').write_bytes(js_bytes)

                dims = meta.get('dims') or [45, 80, 45]
                w = round(max(5.0, float(dims[0])), 1)
                h = round(max(5.0, float(dims[1])), 1)
                d = round(max(5.0, float(dims[2])), 1)
                stem = Path(raw_name).stem or mesh_id
                cat = unquote(self.headers.get('X-Cat', '')).strip() or '其他'
                brand = unquote(self.headers.get('X-Brand', '')).strip() or '导入3D'
                pins = [['1', round(w * 0.3, 1), round(max(4, h - 5), 1), '上', round(d * 0.6, 1)], ['2', round(w * 0.7, 1), 5, '下', round(d * 0.6, 1)]] if w >= 12 else []
                with lock:
                    record, rel = save_custom_component({
                        'id': f'CAD3D.{mesh_id}',
                        'brand': brand,
                        'series': ext.lstrip('.').upper(),
                        'model': stem[:40],
                        'name': f'{stem} ({ext.lstrip(".").upper()} 3D模型)',
                        'cat': cat,
                        'w': w,
                        'h': h,
                        'd': d,
                        'mesh': mesh_id,
                        'axes': '012',
                        'pins': pins,
                        'source': f'导入 {raw_name}',
                    })
                    count = len(load_all_parts())
                self.send(json.dumps({
                    'ok': True,
                    'record': record,
                    'libPath': rel,
                    'count': count,
                    'triangles': meta.get('triangles', 0),
                }, ensure_ascii=False).encode('utf8'))
            except Exception as e:
                print('import3d error:', repr(e))
                self.send_error(422)
        elif self.path == '/library/save':
            try:
                size = int(self.headers['Content-Length'])
                if not 0 < size <= 2000000:
                    return self.send_error(413)
                payload = json.loads(self.rfile.read(size).decode('utf8'))
                with lock:
                    record, rel = save_custom_component(payload)
                    count = len(load_all_parts())
                self.send(json.dumps({'ok': True, 'id': record['id'], 'libPath': rel, 'count': count}, ensure_ascii=False).encode('utf8'))
            except Exception as e:
                print(repr(e))
                self.send_error(422)
        elif self.path == '/projects/save':
            try:
                size = int(self.headers['Content-Length'])
                if not 0 < size <= 30000000:
                    return self.send_error(413)
                payload = json.loads(self.rfile.read(size).decode('utf8'))
                with lock:
                    res = save_project_file(payload)
                self.send(json.dumps(res, ensure_ascii=False).encode('utf8'))
            except Exception as e:
                print('projects/save error:', repr(e))
                self.send_error(422)
        elif self.path == '/projects/delete':
            try:
                size = int(self.headers['Content-Length'])
                if not 0 < size <= 65536:
                    return self.send_error(413)
                payload = json.loads(self.rfile.read(size).decode('utf8'))
                pid = _safe_project_id(payload.get('id') if isinstance(payload, dict) else '')
                with lock:
                    if PROJECTS_DIR.is_dir():
                        proj_root = PROJECTS_DIR.resolve()
                        f = (PROJECTS_DIR / f'{pid}.panelmind.json').resolve()
                        if f.is_relative_to(proj_root) and f.is_file():
                            f.unlink()
                self.send(json.dumps({'ok': True, 'id': pid}, ensure_ascii=False).encode('utf8'))
            except Exception as e:
                print('projects/delete error:', repr(e))
                self.send_error(422)
        else:
            return self.send_error(404)


def launch():
    chrome = Path(os.environ['ProgramFiles']) / 'Google/Chrome/Application/chrome.exe'
    if chrome.exists():
        subprocess.Popen([str(chrome), '--app=' + URL, '--start-maximized'])
    else:
        webbrowser.open(URL)


if __name__ == '__main__':
    try:
        server = ThreadingHTTPServer((BIND_HOST, BIND_PORT), Handler)
    except OSError:
        if urllib.request.urlopen(URL + '/health', timeout=2).read() != b'PanelMind':
            raise
        if '--serve' not in sys.argv:
            launch()
    else:
        if '--serve' not in sys.argv and not CLOUD_MODE:
            launch()
        server.serve_forever()
