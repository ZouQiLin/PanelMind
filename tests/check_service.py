"""Read live asset references. Exercise write endpoints only in a disposable workspace."""
import json
import os
import zipfile
import shutil
import sys
import tempfile
import threading
import urllib.request
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
import panelmind as pm
import catalog


def check_assets():
    rows = pm.load_all_parts()
    print('library', len(rows))
    for key in ['pic','projection','mesh']:
        values = [o[key] for o in rows if o.get(key)]
        print(key, len(values))
        for v in values:
            if key == 'mesh':
                for folder in ['public','dist']:
                    assert (root/folder/'assets'/(v+'.js')).is_file(), v
            elif v.startswith('/library/'):
                assert (root/v[1:]).is_file(), v


def run(tmp, edz):
    os.environ['NODE_PATH'] = str(root/'node_modules')
    pm.ROOT = tmp
    pm.CACHE = catalog.CACHE = tmp/'library'
    pm.COMP_DIR = tmp/'parts'
    pm.CUSTOM_DIR = pm.COMP_DIR/'custom'
    pm.PROJECTS_DIR = tmp/'projects'
    pm.PROJECTS_BACKUP_DIR = pm.PROJECTS_DIR/'backups'
    pm.CACHE.mkdir()
    pm.CUSTOM_DIR.mkdir(parents=True)
    (tmp/'scripts').mkdir()
    shutil.copy2(root/'scripts/import_3d.cjs',tmp/'scripts')
    with pm.ThreadingHTTPServer(('127.0.0.1',0),pm.Handler) as server:
        pm.HOST = '127.0.0.1:'+str(server.server_port)
        pm.URL = 'http://'+pm.HOST
        threading.Thread(target=server.serve_forever,daemon=True).start()
        def call(url,data=None,**headers):
            req = urllib.request.Request(pm.URL+url,data=data,headers={'Origin':pm.URL, **headers})
            with urllib.request.urlopen(req,timeout=40) as r:
                return r.read()
        assert call('/health') == b'PanelMind'
        part = dict(id='qa',model='qa',w=30,h=40,d=50,pins=[['1',5,8]])
        for _ in range(2):
            assert json.loads(call('/library/save', json.dumps(part).encode()))['ok']
        assert len(json.loads(call('/parts'))) == 1
        print('health, save, reload, duplicate OK')

        # Project persistence & backup verification
        proj_payload = {
            'id': 'qa_proj_1',
            'projectName': 'QA测试工程',
            'activeIdx': 0,
            'cabinets': [{'name': '控制柜1', 'width': 800, 'height': 1800, 'depth': 600, 'w': 700, 'h': 1680, 'items': [], 'lines': []}],
            'auto': False,
        }
        save_res = json.loads(call('/projects/save', json.dumps(proj_payload).encode(), **{'Content-Type': 'application/json'}))
        assert save_res['ok'] and save_res['backupCreated'] is True
        plist = json.loads(call('/projects'))
        assert any(r['id'] == 'qa_proj_1' and r['projectName'] == 'QA测试工程' for r in plist)
        loaded_proj = json.loads(call('/projects/qa_proj_1'))
        assert loaded_proj['projectName'] == 'QA测试工程'
        assert list(pm.PROJECTS_BACKUP_DIR.glob('qa_proj_1_*.json'))
        del_res = json.loads(call('/projects/delete', json.dumps({'id': 'qa_proj_1'}).encode(), **{'Content-Type': 'application/json'}))
        assert del_res['ok'] and not (pm.PROJECTS_DIR / 'qa_proj_1.panelmind.json').exists()
        print('projects save/list/load/backup/delete OK')
        if edz:
            for _ in range(2):
                assert int(call('/import',edz.read_bytes())) > 0
            assert len(pm.read('extra.json')) == len(set(i['id'] for i in pm.read('extra.json')))
            print('EDZ repeat OK',edz.name)
        obj = b'v 0 0 0\nv 50 0 0\nv 0 80 0\nv 0 0 30\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4\n'
        mesh = json.loads(call('/import3d',obj,**{'X-Filename':'sample.obj'}))['record']['mesh']
        for folder in ('public','dist'):
            assert (tmp/folder/'assets'/(mesh+'.js')).is_file()
        print('OBJ import OK')
        if len(sys.argv)>2:
            with zipfile.ZipFile(sys.argv[2]) as z:
                step=next(k for k in z.namelist() if k.lower().endswith(('.step','.stp')))
                result=json.loads(call('/import3d',z.read(step),**{'X-Filename':'factory.step'}))
                assert result['ok']
                print('STEP import OK',step)
        server.shutdown()


if __name__ == '__main__':
    check_assets()
    with tempfile.TemporaryDirectory() as temp:
        run(Path(temp),Path(sys.argv[1]) if len(sys.argv)>1 else None)
