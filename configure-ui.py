from pathlib import Path
import json,secrets
root=Path(__file__).resolve().parent
import sys
ui=Path(sys.argv[1]) if len(sys.argv)>1 else root/'ace-ui'
for name,edits in json.loads((root/'compat.json').read_text()).items():
    path=ui/name
    data=path.read_text(encoding='utf8')
    for old,new in edits:
        if data.count(old)!=1:
            raise RuntimeError('Unexpected UI source in '+name)
        data=data.replace(old,new,1)
    path.write_text(data,encoding='utf8')
env=ui/'server/.env'
if not env.exists():
    env.write_text('JWT_SECRET='+secrets.token_hex(32)+'\n',encoding='ascii')
# Studio overlay for the pinned UI source
import shutil
studio=root/'studio'
for name,changes in json.loads((studio/'changes.json').read_text()).items():
    path=ui/name
    lines=path.read_text(encoding='utf8').splitlines(True)
    for start,end,addition in reversed(changes):
        lines[start:end]=[addition]
    path.write_text(''.join(lines),encoding='utf8')
for src in studio.iterdir():
    if src.suffix in ('.tsx','.ts','.css'):
        shutil.copyfile(src,ui/'components'/src.name)
    elif src.name=='analyze_melody.py':
        shutil.copyfile(src,ui/'server'/src.name)

from branding import brand
brand(ui)
