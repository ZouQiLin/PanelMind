import sys, os, json, hashlib, re
from pathlib import Path
import xml.etree.ElementTree as ET

FROZEN = getattr(sys, 'frozen', False)
def _default_data_root():
    if os.environ.get('PANELMIND_DATA_DIR'):
        return Path(os.environ['PANELMIND_DATA_DIR'])
    if not FROZEN:
        return ROOT
    exe_data = Path(sys.executable).resolve().parent / 'PanelMindData'
    try:
        exe_data.mkdir(parents=True, exist_ok=True)
        probe = exe_data / '.write_test'
        probe.write_text('ok', encoding='utf8')
        probe.unlink(missing_ok=True)
        return exe_data
    except OSError:
        local_app = Path(os.environ.get('LOCALAPPDATA') or (Path.home() / 'AppData' / 'Local'))
        return local_app / 'PanelMind'


if FROZEN:
    ROOT = Path(getattr(sys, '_MEIPASS', Path(__file__).resolve().parent))
else:
    ROOT = Path(__file__).resolve().parent.parent
    pkg_dir = ROOT / '.packages'
    if pkg_dir.is_dir():
        sys.path.insert(0, str(pkg_dir))
DATA_ROOT = _default_data_root()

import py7zr
from py7zr.io import BytesIOFactory

CACHE = ROOT / 'library'
DATA_CACHE = DATA_ROOT / 'library'
if DATA_ROOT != ROOT:
    DATA_CACHE.mkdir(parents=True, exist_ok=True)
if not FROZEN:
    CACHE.mkdir(exist_ok=True)

def parse(src):
    factory = BytesIOFactory(16000000)
    with py7zr.SevenZipFile(src) as archive:
        files = archive.list()
        if len(files)>10000 or sum(f.uncompressed or 0 for f in files)>400000000:
            raise ValueError("包过大")
        archive.extract(targets=[f.filename for f in files if f.filename.lower().endswith(('.part.xml','.connectionpoints.xml','.png','.jpg','.jpeg'))],factory=factory)
    pics,points,parts = {},{},[]
    for path,stream in factory.products.items():
        stream.seek(0)
        data=stream.read()
        if not path.lower().endswith('.xml'):
            if not data.startswith((b'\x89PNG',b'\xff\xd8')): continue
            name=hashlib.sha256(data).hexdigest()+Path(path).suffix.lower()
            DATA_CACHE.mkdir(parents=True, exist_ok=True)
            (DATA_CACHE/name).write_bytes(data)
            pics[Path(path).name.lower()]='/library/'+name
            continue
        root=ET.fromstring(data)
        for t in root.iter('terminal'):
            points[t.get('P_PART_TERMINAL_NAME')]=[[(p.get('devicetag','')+':'+p.get('name','')).strip(':'),float(p.get('xpos',0)),float(p.get('ypos',0)),None,float(p.get('zpos',0))] for p in t.iter('terminalPosition')]
        parts.extend(root.iter('part'))
    result=[]
    for part in parts:
        def field(k):return part.get('P_ARTICLE_'+k,'').strip()
        model=field('TYPENR') or field('ORDERNR') or field('PARTNR')
        if not model or not model.strip('0') or '聚尚潮人馆' in field('DESCR1'):continue
        desc=re.split('[;，,]',field('DESCR1').split('@')[-1])[0].strip('{} ')
        dims=[float(field(k) or 0) for k in ('WIDTH','HEIGHT','DEPTH')]
        if not all(0<v<=5000 for v in dims[:2]):continue
        pic=pics.get(Path(field('PICTUREFILE')).name.lower(),'')
        pins=points.get(field('REF_TERMINAL_NAME') or field('PARTNR'),[])
        result.append(dict(brand=field('MANUFACTURER'),seriesRaw=field('PRODUCTSERIES'),order=field('ORDERNR'),macro=Path(field('MACRO')).name,id=field('PARTNR') or model,model=model,name=desc or model,w=dims[0],h=dims[1],d=dims[2],pic=pic,pins=pins))
    return result

if __name__=='__main__':
    items={}
    for folder in (Path(r'D:\Eplan部件库'),ROOT/'原始资料'/'01_EPLAN数据包'):
        for p in folder.rglob('*.edz'):
            try: items.update({item['id']:item for item in parse(p)})
            except Exception as e: print(p.name,e)
    (CACHE/'base.json').write_text(json.dumps(list(items.values()),ensure_ascii=False,allow_nan=False),encoding='utf8')
    print(len(items),'parts')
