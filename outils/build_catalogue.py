"""Construit le lot d'import Graméo (format 2) à partir de l'archive ChatGPT + des 6 méthodes de tourage."""
import json, os, re, shutil, sys, unicodedata
SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/zipin'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/home/claude/grameo/public/imports'
UID = sys.argv[3] if len(sys.argv) > 3 else 'd16d0e09-2c45-4c9f-9e41-eb4f93d511d9'
COL = 'grameo-viennoiseries'
cat = json.load(open(f'{SRC}/catalogue.json')); glo = json.load(open(f'{SRC}/glossaire.json'))
R = {r['id']: r for r in cat['recettes']}
def norm(s): return re.sub(r'[^a-z0-9 ]', '', unicodedata.normalize('NFD', s.lower().replace('’', "'")).encode('ascii', 'ignore').decode()).strip()
SMALL = {'à','au','aux','de','du','des','la','le','les','et','en','selon','d','l'}
NAMES = {'croissant_bicolore_selon_david_bedu': 'Croissant bicolore selon David Bedu', 'mont_blanc': 'Mont-blanc', 'kouign_amann_exotique': 'Kouign-amann exotique', 'ptit_pot_de_glace': 'P’tit pot de glace', 'patte_d_ours': 'Patte d’ours', 'creme_damande': 'Crème d’amande', 'brioche_a_lorange': 'Brioche à l’orange', 'tarte_tatin': 'Tarte Tatin'}
def sent(s):
    if s != s.upper(): return s
    t = s.lower(); return t[:1].upper() + t[1:]
def key(i): return f'{COL}:{i}'
IMG = 'imports/viennoiserie/'
def img(p): return IMG + p[len('images/'):] if p else None
used_imgs = set()
def step(e):
    if e.get('photo'): used_imgs.add(e['photo'])
    return {k: v for k, v in {'t': e['texte'].strip(), 'min': e.get('minutes') or 0, 'img': img(e.get('photo')), 'ded': bool(e.get('legende_deduite'))}.items() if v not in (None, False, '')} | {'min': e.get('minutes') or 0}
DERIVED = {'croissant': ('Pâte à croissant (détrempe)', 'Tourage', 'Partie pâte de la recette Croissant : les ingrédients du pétrissage, sans le beurre de tourage.'),
           'brioche_a_tete': ('Pâte à brioche', 'Pesage', 'Partie pâte de la recette Brioche à tête : pétrissage complet (beurre compris), avant le pesage.')}
def refs_for(r):
    out = {}
    for x in r.get('renvois') or []:
        for i, ing in enumerate(r['ingredients']):
            if norm(ing['nom']).startswith(norm(x['libelle'])) and i not in out: out[i] = x
    return out
FEUIL5 = [key('feuilletage_classique'), key('feuilletage_rapide'), key('feuilletage_viennois')]  # 5 tours simples ; l'inversé en fait 4
def lines_for(r, only=None):
    rf = refs_for(r); L = []
    for i, ing in enumerate(r['ingredients']):
        if only and not (ing['groupe'] and only(ing['groupe'])): continue
        x = {'group': ing['groupe'], 'name': sent(ing['nom']), 'qty': ing['quantite'], 'unit': ing['unite'], 'text': ing['texte']}
        if x['unit'] is None and x['qty'] is not None: x['unit'] = 'pc'
        ref = rf.get(i)
        if ref:
            u = ref['usage']
            if u == 'pate_seule': x['ref'] = {'key': key(ref['cible']) + '#pate', 'usage': u}
            elif u == 'fiche': x['ref'] = {'key': key(ref['cible']), 'usage': u}
            elif u == 'au_choix': x['ref'] = {'usage': u, 'alt': FEUIL5}; x['note'] = 'Feuilletage au choix, à 5 tours : classique, rapide ou viennois.'
            elif u == 'rognures': x['note'] = 'Rognures : ingrédient à part, non relié aux fiches de feuilletage.'
            if 'légèrement pétrie' in ing['nom']: x['note'] = 'Pâte légèrement pétrie (voir la recette Croissant).'
        L.append({k: v for k, v in x.items() if v is not None or k == 'qty'})
    return L
def notes_for(r):
    parts = []
    if r.get('a_retenir'): parts.append(r['a_retenir'].strip())
    if r.get('cuisson'): parts.append('Cuisson : ' + r['cuisson'].strip())
    if r['rendement'] and r['rendement'].get('texte'): parts.append('Rendement imprimé : ' + sent(r['rendement']['texte']).strip())
    return '\n'.join(parts)
recipes = []
for r in cat['recettes']:
    base = r['categorie'] in ('Recettes de base', 'Feuilletages')
    if r.get('photo'): used_imgs.add(r['photo'])
    rd = r['rendement'] or {}
    x = {'key': key(r['id']), 'name': NAMES.get(r['id'], sent(r['nom'])), 'page': r['livre']['pages'], 'cat': r['categorie'], 'base': base,
         'portions': rd.get('quantite') if rd.get('unite') in ('pièces', 'parts', 'personnes') else 0, 'pu': rd.get('unite') if rd.get('unite') in ('pièces', 'parts', 'personnes') else 'parts',
         'notes': notes_for(r), 'photo': img(r.get('photo')), 'steps': [step(e) for e in r['etapes']], 'lines': lines_for(r),
         'unsure': [u for u in r.get('incertain') or [] if u != 'livre.titre']}
    t = re.search(r'(\d{2,3})\s*°C', r.get('cuisson') or ''); 
    if t: x['temp'] = int(t.group(1))
    if r.get('statut') == 'partielle': x['status'] = 'brouillon'; x['draftNote'] = 'ingrédients, 12 pièces et 17 min de cuisson disponibles ; la méthode et la température manquent dans la numérisation.' if r['id'] == 'chocorange' else 'fiche incomplète.'
    recipes.append({k: v for k, v in x.items() if v not in (None, [], '')} | {'portions': x['portions'] or 0, 'steps': x['steps'], 'lines': x['lines']})
for src, (nm, stop, note) in DERIVED.items():
    r = R[src]; steps = []
    for e in r['etapes']:
        if e['texte'].split('\n')[0].strip() == stop: break
        steps.append(step(e))
    recipes.append({'key': key(src) + '#pate', 'name': nm, 'page': r['livre']['pages'].split('-')[0], 'cat': 'Recettes de base', 'base': True, 'portions': 0, 'pu': 'parts',
                    'notes': note, 'steps': steps, 'lines': lines_for(r, only=lambda g: 'PÉTRISSAGE' in g)})
# méthodes de tourage (pages 18 à 26)
old = json.load(open('/home/claude/import/livre-tourages-p18-26.json'))
mkeys = ['beurre', 'beurrage', '2ts', '1ts1td', '2td', '3ts']
for k, m in zip(mkeys, old['recipes']):
    recipes.insert(0, {'key': f'{COL}:methode_{k}', 'name': m['name'], 'page': '18-26', 'cat': 'Méthodes', 'kind': 'methode', 'base': False, 'portions': 0, 'pu': 'parts',
                       'notes': m['notes'].split('\n\nSource :')[0], 'photo': m.get('photo'), 'steps': [{k2: v for k2, v in s.items()} | {'img': s['img']['ref']} if s.get('img') else s for s in m['steps']], 'lines': []})
recipes[:6] = recipes[:6][::-1]
for x in recipes:
    for s in x['steps']:
        if isinstance(s.get('img'), dict): s['img'] = s['img']['ref']
    if x.get('kind') == 'methode': x['kind'] = 'methode'
# images
dst = f'{OUT}/viennoiserie'
if os.path.exists(dst): shutil.rmtree(dst)
for p in sorted(used_imgs):
    os.makedirs(os.path.dirname(f'{dst}/{p[len("images/"):]}'), exist_ok=True); shutil.copy(f'{SRC}/{p}', f'{dst}/{p[len("images/"):]}')
pack = {'version': 2, 'id': 'grameo-viennoiseries-v1', 'label': 'Viennoiseries : 41 recettes, 6 méthodes et le glossaire', 'collection': COL,
        'book': {'id': 'bkmxrl0l05022r', 'title': 'Le grand livre de la vienoiserie', 'fixTitle': 'Le grand livre de la viennoiserie'},
        'glossary': {'entrees': glo['entrees'], 'note_materiel': glo.get('note_materiel')}, 'recipes': recipes}
for x in recipes:
    if x.get('kind') == 'methode': x.pop('base', None)
json.dump(pack, open(f'{OUT}/grameo-viennoiseries-v1.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump({'packs': [{'id': pack['id'], 'uid': UID, 'file': 'grameo-viennoiseries-v1.json'}]}, open(f'{OUT}/index.json', 'w'), indent=1)
print(len(recipes), 'fiches dont', sum(1 for x in recipes if x.get('kind') == 'methode'), 'méthodes ;', len(used_imgs), 'images catalogue ;', len(glo['entrees']), 'termes ;', os.path.getsize(f'{OUT}/grameo-viennoiseries-v1.json') // 1024, 'Ko')
