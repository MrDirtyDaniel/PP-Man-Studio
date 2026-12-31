import subprocess as sp, time, urllib.request, webbrowser, json, sys, os
from pathlib import Path
root=Path(__file__).resolve().parent
node=root/'node-v22.16.0-win-x64/node.exe'
ui=root/'ace-ui'
jobs=[]
app=root/'app'
os.environ.update(ACESTEP_PATH=str(app),ACESTEP_API_URL='http://127.0.0.1:7860',
    DATASETS_DIR=str(app/'datasets'),DATASETS_UPLOADS_DIR=str(app/'datasets'/'uploads'),
    FRONTEND_URL='http://127.0.0.1:3000',PORT='3001',ACESTEP_LM_BACKEND='pt',PP_PYTHON=sys.executable)
def start(folder,*args):
    jobs.append(sp.Popen(args,cwd=folder))
def get(port,path):
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{port}{path}',timeout=3) as res:
            return res.read()
    except OSError: return None
try:
    if not get(7860,'/gradio_api/info'):
        print('Loading PP Man Studio from the installation folder ...',flush=True)
        start(root/'app',sys.executable,'-m','acestep.acestep_v15_pipeline','--port','7860','--enable-api','--init_service','true','--config_path','acestep-v15-turbo','--language','en','--backend','pt','--use_flash_attention','false',*(root/'settings.txt').read_text().split())
    start(ui/'server',node,'--import','tsx','src/index.ts')
    start(ui,node,'node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','3000','--strictPort')
    ready=False
    while True:
        if any(p.poll() is not None for p in jobs): raise SystemExit('A service stopped. Check the errors above.')
        if not ready:
            health=get(3000,'/api/generate/health') if get(3001,'/health') else None
            if health and json.loads(health).get('healthy') and get(3000,'/'):
                ready=True
                print('Ready at http://127.0.0.1:3000 - close this window to stop.',flush=True)
                if '--test' not in sys.argv: webbrowser.open('http://127.0.0.1:3000')
                else:
                    assert b'acestep-v15-turbo' in get(3000,'/api/generate/models')
                    print('Model endpoint OK')
                    break
        time.sleep(2)
except KeyboardInterrupt: pass
finally:
    for p in reversed(jobs):
        if p.poll() is None: p.terminate()
