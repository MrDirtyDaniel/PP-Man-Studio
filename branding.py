from pathlib import Path
import json
def brand(ui):
    import shutil
    (ui/'public').mkdir(exist_ok=True)
    shutil.copyfile(Path(__file__).parent/'studio/pp-man.jpg',ui/'public/pp-man.jpg')
    shutil.copyfile(Path(__file__).parent/'studio/pp-man-dark.jpg',ui/'public/pp-man-dark.jpg')
    for name in ['index.html','components/UsernameModal.tsx','components/SettingsModal.tsx','App.tsx','types.ts','components/ShareModal.tsx',
                 'components/SongProfile.tsx','components/Sidebar.tsx','components/CreatePanel.tsx',
                 'components/Studio.tsx','i18n/translations.ts','server/src/index.ts']:
        p=ui/name
        s=p.read_text(encoding='utf8').replace('ACE-Step UI','PP Man Studio').replace('ACE Step UI','PP Man Studio')
        s=s.replace('>ACE Step</span>','>PP Man Studio</span>').replace('>ACE-Step v1.5</span>','>PP Man Studio</span>')
        s=s.replace('Created locally with ACE-Step.', 'Created locally with PP Man Studio.').replace('#ACEStep','#PPManStudio')
        if name.endswith('SettingsModal.tsx'):
            s=s.replace('fspecii/ace-step-ui','MrDirtyDaniel/PP-Man-Studio')
        if name.endswith('SettingsModal.tsx') and 'https://x.com/AmbsdOP' in s:
            start=s.rindex('<a',0,s.index('https://x.com/AmbsdOP'))
            end=s.index('<a',s.index('https://x.com/AmbsdOP'))
            s=s[:start]+s[end:]
            s=s.replace('Report issues or request features on GitHub','Built on <a className="underline" href="https://github.com/fspecii/ace-step-ui" target="_blank" rel="noopener noreferrer">ACE-Step UI by Ambsd</a>.')
        if name.endswith('translations.ts'):
            s=''.join(line.replace('Created by Ambsd','PP Man Studio by Daniel').replace(' Ambsd',' Daniel') if 'createdBy:' in line else line for line in s.splitlines(True))
        if name=='App.tsx':
            s=s.replace("import { NewsPage } from './components/NewsPage';\n","")
            s=s.replace("      } else if (path === '/news') {\n        setCurrentView('news');\n","")
            s=s.replace("      case 'news':\n        return <NewsPage />;\n","")
            s=s.replace("            } else if (v === 'news') {\n              window.history.pushState({}, '', '/news');\n","")
        if name=='types.ts':
            s=s.replace(" | 'news';",";")
        if name.endswith('Sidebar.tsx'):
            if 'Newspaper' in s:
                s="import { UpdateNotice } from './UpdateNotice';\n"+s.replace(', Newspaper','')
                start=s.rindex('<NavItem',0,s.index('icon={<Newspaper'))
                end=s.index('/>',s.index("onNavigate('news')"))+2
                s=s[:start]+'<UpdateNotice expanded={isOpen} />'+s[end:]
            s=s.replace('text-lg font-bold text-zinc-900 dark:text-white whitespace-nowrap','text-sm tracking-tight font-bold text-zinc-900 dark:text-white whitespace-nowrap').replace('w-[200px]','w-[222px]')
        if name.endswith('Studio.tsx'):
            s=s.replace('  AudioLines,\n','').replace('<AudioLines /> Studio','PP Man Studio').replace('aria-label="Studio"','aria-label="PP Man Studio"')
        if name=='index.html':
            s=s.replace('type="image/svg+xml" href="/favicon.svg"', 'type="image/jpeg" href="/pp-man.jpg"')
        if name.endswith('Sidebar.tsx') and 'LogoPreview' not in s:
            s="import { LogoPreview } from './LogoPreview';\n"+s
            i=s.index('      <div className="px-3 mb-8',s.index('Logo & Brand'))
            j=s.index('        {/* Collapse/Expand Button */}',i)
            s=s[:i]+"""      <div className={`px-3 mb-6 relative flex-shrink-0 ${isOpen ? '' : 'flex flex-col items-center gap-2'}`}>
        <LogoPreview
          className="block w-full aspect-square rounded-xl overflow-hidden shadow-lg cursor-zoom-in transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500"
          imgClassName="w-full h-full object-cover"
        />
"""+s[j:]
            old_btn='className="w-8 h-8 rounded-lg hover:bg-zinc-100 dark:hover:bg-white/10 flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-black dark:hover:text-white transition-colors flex-shrink-0"'
            new_btn="""className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors flex-shrink-0 ${
              isOpen
                ? 'absolute top-2 right-5 bg-black/55 hover:bg-black/75 text-white backdrop-blur-sm shadow'
                : 'hover:bg-zinc-100 dark:hover:bg-white/10 text-zinc-500 dark:text-zinc-400 hover:text-black dark:hover:text-white'
            }`}"""
            s=s.replace(old_btn,new_btn,1)
        if name.endswith('UsernameModal.tsx') and 'LogoPreview' not in s:
            s="import { LogoPreview } from './LogoPreview';\n"+s
            i=s.index('<div className="w-16',s.index('{/* Logo */}'))
            j=s.index('</div>',i)+6
            s=s[:i]+'<LogoPreview className="block w-[132px] h-[132px] rounded-[28px] overflow-hidden shadow-lg cursor-zoom-in transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500" />'+s[j:]
        p.write_text(s,encoding='utf8')
def gradio(app):
    p=app/'acestep/ui/gradio/i18n/en.json'
    s=p.read_text(encoding='utf8')
    d=json.loads(s)
    for key,value in [('title','PP Man Studio'),('subtitle','Advanced controls powered by ACE-Step 1.5')]:
        s=s.replace(json.dumps(d['app'][key],ensure_ascii=False),json.dumps(value),1)
    p.write_text(s,encoding='utf8')
