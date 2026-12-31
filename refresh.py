"""Build the pinned UI separately. Never replace the library or the model tree."""
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from branding import gradio

root=Path(__file__).resolve().parent
ui=root/'ace-ui'
node=root/'node-v22.16.0-win-x64'
npm=[node/'node.exe',node/'node_modules/npm/bin/npm-cli.js']
def run(*args,cwd=root):
    subprocess.run(args, cwd=cwd, check=True)

def update():
    print('Preparing PP Man Studio. Your recordings and models stay in place.',flush=True)
    with tempfile.TemporaryDirectory(dir=root,prefix='.build-') as work:
        stage=Path(work)
        archive=root/'ui.zip'
        if not archive.exists():
            run('curl.exe','-fsSL','https://codeload.github.com/fspecii/ace-step-ui/zip/a1fdf91829ec6f7b98844f80e323529cd155dbf2','-o',stage/'ui.zip')
            archive=stage/'ui.zip'
        run('tar.exe','-xf',archive,'-C',stage,'--strip-components','1')
        run(sys.executable,root/'configure-ui.py',stage)
        for path in [stage,stage/'server']:
            run(*npm,'ci','--include=dev','--no-audit','--no-fund',cwd=path)
        run(*npm,'run','build',cwd=stage)
        run(node/'node.exe','-e',"require('better-sqlite3')(':memory:').close()",cwd=stage/'server')
        if not (stage/'dist/index.html').is_file():
            raise RuntimeError('Missing UI build')
        # Only swap program files. Never move server/data, server/public or server/.env.
        paths=['dist','components','i18n','index.html','server/src','node_modules','server/node_modules']
        old=root/'.installed-backup'
        old.mkdir()
        swapped=[]
        try:
            for name in paths:
                backup=old/name
                backup.parent.mkdir(exist_ok=True,parents=True)
                (ui/name).rename(backup)
                swapped.append(name)
                (stage/name).rename(ui/name)
            gradio(root/'app')
        except BaseException:
            for name in reversed(swapped):
                if (ui/name).exists():
                    (ui/name).rename(stage/name)
                (old/name).rename(ui/name)
            raise
        finally:
            if len(swapped)==len(paths) and all((ui/n).exists() for n in paths) and sys.exc_info()[0] is None:
                shutil.rmtree(old)
            elif not any(p.is_file() for p in old.rglob('*')):
                shutil.rmtree(old)
if __name__=='__main__':
    update()
