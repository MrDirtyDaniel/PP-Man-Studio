from pathlib import Path
import json
def brand(ui):
    for name in ['index.html','components/SettingsModal.tsx','components/ShareModal.tsx',
                 'components/SongProfile.tsx','components/Sidebar.tsx','components/CreatePanel.tsx',
                 'components/Studio.tsx','i18n/translations.ts','server/src/index.ts']:
        p=ui/name
        s=p.read_text(encoding='utf8').replace('ACE-Step UI','PP Man Studio').replace('ACE Step UI','PP Man Studio')
        s=s.replace('>ACE Step</span>','>PP Man Studio</span>').replace('>ACE-Step v1.5</span>','>PP Man Studio</span>')
        s=s.replace('Created locally with ACE-Step.', 'Created locally with PP Man Studio.').replace('#ACEStep','#PPManStudio')
        if name.endswith('Sidebar.tsx'):
            s=s.replace('text-lg font-bold text-zinc-900 dark:text-white whitespace-nowrap','text-sm tracking-tight font-bold text-zinc-900 dark:text-white whitespace-nowrap').replace('w-[200px]','w-[222px]')
        if name.endswith('Studio.tsx'):
            s=s.replace('<AudioLines /> Studio','<AudioLines /> PP Man Studio').replace('aria-label="Studio"','aria-label="PP Man Studio"')
        p.write_text(s,encoding='utf8')
def gradio(app):
    p=app/'acestep/ui/gradio/i18n/en.json'
    s=p.read_text(encoding='utf8')
    d=json.loads(s)
    for key,value in [('title','PP Man Studio'),('subtitle','Advanced controls powered by ACE-Step 1.5')]:
        s=s.replace(json.dumps(d['app'][key],ensure_ascii=False),json.dumps(value),1)
    p.write_text(s,encoding='utf8')
