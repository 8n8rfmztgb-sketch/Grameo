"""Import du livre numérisé (catalogue 41 fiches + 6 méthodes + glossaire) sur une copie des données réelles."""
import asyncio, subprocess, sys, time, json, copy
sys.path.insert(0, '/home/claude/gramme')
from playwright.async_api import async_playwright
import smoke6
from smoke6 import SRV, srv, MOCK
SITE = sys.argv[1] if len(sys.argv) > 1 else '/tmp/site'
st = json.load(open('/tmp/theo_state.json'))
st['imgs'] = {}; [b.__setitem__('cover', '') for b in st['books']]
for r in st['recipes']: r.pop('photo', None); [s.pop('img', None) for s in r.get('steps', [])]; r['pages'] = []
SRV['state']['u-theo'] = {'data': st, 'rev': 4, 'device': 'iPhone', 'updated_at': '2026-12-17T13:20:21Z'}
log = []; chk = lambda c, l: log.append(('ok  ' if c else 'XX  ') + l)
async def main():
    s = subprocess.Popen([sys.executable, '-m', 'http.server', '8767', '-d', SITE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width': 390, 'height': 844}); await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
            await pg.goto('http://localhost:8767/index.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE', 'theo@test.fr'); await pg.fill('#auP', 'motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.settings.imports && S.settings.imports['grameo-viennoiseries-v1']", timeout=30000)
            await pg.wait_for_timeout(300); rep0 = await pg.evaluate("document.querySelector('#shB') ? document.querySelector('#shT').innerText + ' | ' + document.querySelector('#shB').innerText.slice(0,900) : 'aucune fenêtre'"); print('RAPPORT', rep0, await pg.evaluate('JSON.stringify(CAT.rep && CAT.rep.kept)'))
            await pg.wait_for_function("!S.recipes.some(r => (r.photo && /^imports\\//.test(r.photo)) || (r.steps||[]).some(s => s.img && /^imports\\//.test(s.img.ref)))", timeout=120000)
            await pg.wait_for_timeout(4000)
            R = await pg.evaluate("""() => { const by = n => S.recipes.find(r => r.name === n);
              const pr = by('Pain aux raisins'), pac = by('Pâte à croissant (détrempe)'), ch = by('Chausson aux pommes'), fl = by('Flan'), co = by('Chocorange'), cro = S.recipes.filter(r => E.norm(r.name) === 'croissant');
              const far = S.ings.find(i => i.name === 'Farine ordinaire T55'); const ex = E.expand(S, pr.id, 1); let exp = 0; for (const l of pr.lines) if (l.type === 'r') { const sr = E.rec(S, l.id); exp += (E.expand(S, l.id, l.qty / E.effYield(sr)).ing[far.id] || 0); } else if (l.id === far.id) exp += l.qty;
              const yields = S.recipes.filter(r => !Number.isFinite(r.yield) || r.yield < 0).map(r => r.name);
              let costErr = []; for (const r of S.recipes) { try { E.recipeCost(S, r.id); } catch (e) { costErr.push(r.name + ' ' + e.message); } }
              const lpr = pr.lines.find(l => l.type === 'r' && l.id === pac.id), lch = ch.lines.find(l => l.alt);
              return { n: S.recipes.length, met: S.recipes.filter(r => r.kind === 'methode').length, glo: (S.glossary.entrees || []).length, imgs: Object.keys(S.imgs).length,
                croissants: cro.map(r => ({ name: r.name, ext: r.ext || null, lines: r.lines.length })), pac: { y: pac.yield, base: pac.base, lines: pac.lines.length },
                pr: { lpr: lpr && { qty: lpr.qty, part: lpr.part }, qs: pr.lines.filter(l => l.qs).length, link: pr.lines.filter(l => l.link).length, flour: ex.ing[far.id], exp, errs: ex.errors },
                ch: lch && { n: lch.alt.length, id: E.rec(S, lch.id).name }, flan: fl.lines.map(l => l.type + ':' + (l.label || '')).slice(0, 2), choc: { st: co.status, steps: co.steps.length, por: co.portions, pu: co.pu },
                yields, costErr, book: S.recipes.filter(r => srcOf(r).bookId === 'bkmxrl0l05022r').length, ded: S.recipes.reduce((a, r) => a + (r.steps || []).filter(s => s.ded).length, 0),
                server: null, sync: SY.status, msg: SY.msg }; }""")
            print(json.dumps(R, ensure_ascii=False, indent=0))
            chk(R['n'] == 49 and R['met'] == 6, '49 fiches au total : ta fiche Croissant + 48 ajoutées (dont 6 méthodes)')
            chk(len(R['croissants']) == 1 and R['croissants'][0]['ext'] is None, 'ta fiche Croissant gardée telle quelle, pas de doublon')
            chk(R['glo'] == 79, 'glossaire : 79 termes')
            chk(R['imgs'] == 161, 'photos converties en photos locales : %d (170 fournies, moins les 9 du Croissant gardé)' % R['imgs'])
            chk(R['pr']['lpr'] and R['pr']['lpr']['part'] == 'pate' and R['pr']['lpr']['qty'] == 1950, 'Pain aux raisins → Pâte à croissant (partie pâte), 1 950 g')
            chk(abs(R['pr']['flour'] - R['pr']['exp']) < 0.01 and not R['pr']['errs'], 'farine comptée une seule fois (pâte + pâte fermentée + crème) : %.1f g' % R['pr']['flour'])
            chk(R['pr']['qs'] == 1 and R['pr']['link'] >= 1, 'sirop neutre QS relié à sa fiche, sans quantité inventée')
            chk(R['ch'] and R['ch']['n'] == 3, 'Chausson : feuilletage au choix (%s par défaut, 3 compatibles 5 tours)' % (R['ch'] or {}).get('id'))
            chk(R['flan'][0].startswith('i:Rognures'), 'Flan : rognures = ingrédient à part')
            chk(R['choc']['st'] == 'brouillon' and R['choc']['por'] == 12 and R['choc']['steps'] == 0, 'Chocorange en brouillon, 12 pièces')
            chk(not R['yields'] and not R['costErr'], 'rendements et coûts calculables pour toutes les fiches')
            chk(R['ded'] == 24, 'légendes déduites conservées : %d' % R['ded'])
            srv_n = len(SRV['state']['u-theo']['data']['recipes']); chk(srv_n == 49, 'enregistré en ligne : %d fiches' % srv_n)
            chk(len(SRV['files']) == 161, 'photos envoyées dans le dossier privé : %d' % len(SRV['files']))
            # rapport d'import
            chk('Déjà dans Graméo' in rep0 and 'CROISSANT' in rep0, 'rapport : ta fiche Croissant signalée comme conflit, non écrasée')
            print('A NOTER', rep0.split('À noter')[-1][:600] if 'À noter' in rep0 else '-')
            await pg.evaluate("() => closeSheet()")
            # glossaire dans Torsade chocolat
            await pg.evaluate("() => go('recipe', S.recipes.find(r => r.name === 'Torsade chocolat').id)"); await pg.wait_for_timeout(400)
            b = await pg.query_selector("button.terme:text-matches('abaiss', 'i')")
            chk(b is not None, 'Torsade chocolat : « abaisser » est un terme cliquable')
            await b.scroll_into_view_if_needed(); y0 = await pg.evaluate('scrollY'); await b.focus(); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200)
            dlg = await pg.evaluate("({t: document.querySelector('#gloT') && gloT.textContent, txt: document.querySelector('#glo .gloBox') && document.querySelector('#glo .gloBox').innerText, role: document.querySelector('#glo [role=dialog]') && document.querySelector('#glo [role=dialog]').getAttribute('aria-modal'), f: document.activeElement.id})")
            print('DLG', dlg); chk(dlg['t'] == 'Abaisse de pâte' and 'page 272' in dlg['txt'] and 'termes professionnels' in dlg['txt'].lower() and dlg['role'] == 'true' and dlg['f'] == 'gloX', 'fenêtre accessible : terme, définition, catégorie, page, focus sur Fermer')
            await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
            back = await pg.evaluate("({gone: !document.querySelector('#glo'), f: document.activeElement.classList.contains('terme'), y: scrollY})")
            chk(back['gone'] and back['f'] and abs(back['y'] - y0) < 3, 'fermeture : focus rendu au terme, position de lecture gardée')
            style = await pg.evaluate("(() => { const c = getComputedStyle(document.querySelector('button.terme')), p = getComputedStyle(document.querySelector('button.terme').parentElement); return { w: c.fontWeight, b: c.borderBottomStyle, ff: c.fontFamily === p.fontFamily }; })()")
            chk(int(style['w']) >= 700 and style['b'] == 'dotted' and style['ff'], 'terme en gras, souligné en pointillé, police du texte')
            # anciennes fiches : glossaire aussi
            await pg.evaluate("() => go('recipe', S.recipes.find(r => E.norm(r.name) === 'croissant').id)"); await pg.wait_for_timeout(300)
            chk(await pg.evaluate("document.querySelectorAll('main button.terme').length") > 0, 'termes cliquables aussi dans ta fiche Croissant existante')
            # choix du feuilletage
            await pg.evaluate("() => go('recipe', S.recipes.find(r => r.name === 'Chausson aux pommes').id)"); await pg.wait_for_timeout(300)
            await pg.select_option('select[data-alt]', label='Feuilletage rapide'); await pg.wait_for_timeout(300)
            chk(await pg.evaluate("E.rec(S, S.recipes.find(r => r.name === 'Chausson aux pommes').lines.find(l => l.alt).id).name") == 'Feuilletage rapide', 'feuilletage au choix modifiable (rapide)')
            # images visibles
            await pg.evaluate("() => go('recipe', S.recipes.find(r => r.name === 'Croissant aux amandes').id)"); await pg.wait_for_timeout(800)
            ok = await pg.evaluate("[...document.querySelectorAll('main img')].filter(i => i.complete && i.naturalWidth > 0).length")
            chk(ok >= 1, 'photo produit affichée (%d image(s) chargée(s))' % ok)
            await pg.evaluate("() => go('recipe', S.recipes.find(r => r.name === 'Pain au chocolat').id)"); await pg.wait_for_timeout(1200)
            ok2 = await pg.evaluate("[...document.querySelectorAll('main img')].filter(i => i.complete && i.naturalWidth > 0).length")
            chk(ok2 >= 7, 'photos d’étapes affichées dans Pain au chocolat (%d)' % ok2)
            await pg.screenshot(path='/tmp/s9_pac.png', full_page=False)
            # persistance + réimport
            n1 = await pg.evaluate("S.recipes.length"); await pg.reload(); await pg.wait_for_timeout(6000)
            n2 = await pg.evaluate("S.recipes.length"); chk(n1 == n2 == 49, 'après rechargement : %d fiches, aucun réimport' % n2)
            tot = await pg.evaluate("""async () => { const before = JSON.stringify([S.recipes.length, S.ings.length, S.glossary.entrees.length, S.books.length]);
               delete S.settings.imports['grameo-viennoiseries-v1']; IMPORTING = false; await importPacks(); await new Promise(r => setTimeout(r, 1500));
               return [before, JSON.stringify([S.recipes.length, S.ings.length, S.glossary.entrees.length, S.books.length])]; }""")
            chk(tot[0] == tot[1], 'import répété : totaux identiques %s' % tot[1])
            # remplacement volontaire du Croissant par la version du livre, puis annulation
            await pg.evaluate("() => { catReport(CAT.pack, CAT.rep); }"); await pg.wait_for_timeout(200)
            await pg.click('[data-act=catReplace]'); await pg.wait_for_timeout(400)
            c1 = await pg.evaluate("(() => { const r = S.recipes.find(r => r.id === 'rcmxrl73aga4vq'); return [r.name, r.ext, r.lines.length, r.steps.length, S.recipes.length]; })()")
            chk(c1[1] and c1[3] == 26 and c1[4] == 49, 'remplacement volontaire : même fiche, version du livre (26 étapes), pas de doublon')
            await pg.click('#toastU'); await pg.wait_for_timeout(300)
            c2 = await pg.evaluate("(() => { const r = S.recipes.find(r => r.id === 'rcmxrl73aga4vq'); return [r.name, r.ext || null, r.steps.length]; })()")
            chk(c2[0] == 'CROISSANT' and c2[1] is None and c2[2] == 16, 'annulation : ta fiche d’origine revient (%s étapes)' % c2[2])
            open('/tmp/s9_state.json','w').write(await pg.evaluate('JSON.stringify(S)'))
            log.append('ERRS ' + str(errs)); await br.close()
    finally: s.terminate()
    print('\n'.join(log))
asyncio.run(main())
