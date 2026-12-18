#!/usr/bin/env python3
"""Reconstruit Graméo à partir des sources.

Usage : python3 construire.py
Produit :
  index.html           page à servir avec logo.jpg, mark.jpg et icon-180.png dans le même dossier (Artifact, Netlify…)
  index-autonome.html  même page, logos intégrés : s'ouvre seule dans un navigateur
Si Node.js est installé, lance aussi la vérification de syntaxe et les scénarios de test du moteur.
"""
import base64, os, re, shutil, subprocess, sys

ICI = os.path.dirname(os.path.abspath(__file__))
ORDRE = ['engine.js', 'seed.js', 'ai.js', 'tests.js', 'store.js', 'app1.js', 'app2.js', 'app3.js', 'app4.js',
         'ai_ui.js', 'books.js', 'extra.js', 'onboard.js', 'prod.js', 'app5.js', 'sync.js', 'scan.js', 'glossary.js', 'catalog.js', 'cook.js', 'plan.js', 'timer.js', 'remplacer.js', 'colorants.js']

def lire(nom):
    with open(os.path.join(ICI, nom), encoding='utf-8') as f:
        return f.read()

def main():
    manquants = [n for n in ORDRE + ['head.html', 'logo.jpg', 'mark.jpg', 'icon-180.png'] if not os.path.exists(os.path.join(ICI, n))]
    if manquants:
        sys.exit('Fichiers manquants : ' + ', '.join(manquants))
    js = ''.join(lire(n) for n in ORDRE)
    with open(os.path.join(ICI, 'all.js'), 'w', encoding='utf-8') as f:
        f.write(js)
    page = lire('head.html') + '<script>\n' + js.replace('</script', '<\\/script') + '\n</script>\n</body></html>\n'
    with open(os.path.join(ICI, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(page)
    autonome = page
    for img in ('logo.jpg', 'mark.jpg', 'icon-180.png'):
        with open(os.path.join(ICI, img), 'rb') as f:
            uri = ('data:image/png;base64,' if img.endswith('.png') else 'data:image/jpeg;base64,') + base64.b64encode(f.read()).decode()
        autonome = autonome.replace('"' + img + '"', '"' + uri + '"')
    with open(os.path.join(ICI, 'index-autonome.html'), 'w', encoding='utf-8') as f:
        f.write(autonome)
    print(f'index.html : {len(page.encode()) // 1024} Ko · index-autonome.html : {len(autonome.encode()) // 1024} Ko')
    if shutil.which('node'):
        r = subprocess.run(['node', '--check', os.path.join(ICI, 'all.js')], capture_output=True, text=True)
        if r.returncode:
            sys.exit('Erreur de syntaxe :\n' + r.stderr)
        code = ("global.E=require(%r);const r=require(%r)();for(const t of r)console.log((t.ok?'OK ':'XX ')+t.name);"
                "const k=r.filter(t=>t.ok).length;console.log(k+'/'+r.length+' scénarios conformes');process.exit(k===r.length?0:1)") % (
            os.path.join(ICI, 'engine.js'), os.path.join(ICI, 'tests.js'))
        r = subprocess.run(['node', '-e', code], capture_output=True, text=True)
        print(r.stdout.strip().splitlines()[-1] if r.stdout.strip() else r.stderr)
        if r.returncode:
            print(r.stdout); sys.exit('Des scénarios échouent.')
    else:
        print('Node.js absent : tests non lancés (la page est quand même construite).')

if __name__ == '__main__':
    main()
