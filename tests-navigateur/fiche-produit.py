import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme2')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
SRV['state']['u-theo'] = {'data': json.load(open('/tmp/theo_state21.json')), 'rev': 21, 'device': 'x', 'updated_at': 'x'}
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
OPEN = """(o) => { BC.code = o.code; BC.off = o.off; ACT.bcCreate({dataset:{src: o.off ? 'off' : 'manual'}}); }"""
async def opts(pg): return await pg.eval_on_selector_all('#pdI option', 'els => els.map(e => (e.selected ? "*" : "") + e.textContent.trim())')
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8773','-d','/tmp/site9'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width':390,'height':844})
            await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8773/index.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.ings.length>90", timeout=30000); await pg.wait_for_timeout(1000)
            # 1. sucre scanné (Open Food Facts : 1 kg, pas de prix)
            await pg.evaluate(OPEN, {'code':'3017800238592','off':{'product_name_fr':'Sucre poudre','brands':'Daddy','product_quantity':1000,'product_quantity_unit':'g'}}); await pg.wait_for_timeout(400)
            o = await opts(pg); log.append('    liste : ' + ' | '.join(o))
            sel = [x for x in o if x.startswith('*')]
            names = [x.lstrip('*') for x in o if not x.startswith('+') and not x.startswith('Afficher') and not x.startswith('—')]
            chk(sel == ['*Sucre semoule'], 'sucre : « Sucre semoule » déjà choisi')
            chk(names == sorted(names, key=lambda z: z.lower().replace('â','a')) and all('ucre' in n or 'assonade' in n for n in names), 'seulement les sucres, de A à Z')
            await pg.fill('#pdP', '1,25'); await pg.wait_for_timeout(200)
            k = await pg.input_value('#pdK'); note = await pg.inner_text('#pdKc')
            chk(k == '1,25' and '1,25' in note and '/kg' in note, f'prix au kg calculé tout seul : {k} · {note.strip()}')
            await pg.fill('#pdQ', '750'); await pg.wait_for_timeout(200); k2 = await pg.input_value('#pdK')
            chk(k2 == '1,67', 'contenance changée en 750 g : ' + k2 + ' €/kg')
            await pg.fill('#pdQ', '1000'); await pg.fill('#pdS', 'E.Leclerc')
            await pg.screenshot(path='/tmp/pd_sucre.png', full_page=False)
            await pg.click('[data-act=pdSave][data-k=buy]'); await pg.wait_for_timeout(500)
            r = await pg.evaluate("(() => { const r = S.refs.find(x => x.barcode === '3017800238592'); return r && { ing: E.ing(S, r.ingId).name, lots: S.lots.filter(l => l.refId === r.id || l.ingId === r.ingId).length, n: S.ings.length }; })()")
            chk(r and r['ing'] == 'Sucre semoule' and r['lots'] >= 1, 'enregistré sous Sucre semoule, ajouté au stock, sans nouvel ingrédient (' + json.dumps(r, ensure_ascii=False) + ')')
            # 2. autre marque, autre nom : rangé au même endroit
            await pg.evaluate(OPEN, {'code':'3560070000000','off':{'product_name_fr':'Sucre en poudre 1 kg','brands':'Carrefour','product_quantity':1000,'product_quantity_unit':'g'}}); await pg.wait_for_timeout(400)
            o = await opts(pg); chk([x for x in o if x.startswith('*')] == ['*Sucre semoule'], 'autre marque de sucre en poudre : « Sucre semoule » choisi d’office')
            await pg.evaluate('closeSheet()'); await pg.wait_for_timeout(300)
            # 3. farine : plusieurs farines, aucune évidente -> choix obligé parmi les farines
            await pg.evaluate(OPEN, {'code':'3000000000001','off':{'product_name_fr':'Farine de blé T45','brands':'Francine','product_quantity':1000,'product_quantity_unit':'g'}}); await pg.wait_for_timeout(400)
            o = await opts(pg); log.append('    liste : ' + ' | '.join(o))
            chk(o[0] == '*— Choisis l’ingrédient —' and sum('Farine' in x for x in o) >= 3, 'farine : choix parmi tes farines, rien d’imposé')
            await pg.fill('#pdP', '1,40'); n0 = await pg.evaluate('S.ings.length')
            await pg.click('[data-act=pdSave][data-k=price]'); await pg.wait_for_timeout(300)
            chk(await pg.evaluate('S.ings.length') == n0 and await pg.locator('#pdI').count() == 1, 'sans choix : rien n’est créé, Graméo demande de choisir')
            await pg.select_option('#pdI', 'all'); await pg.wait_for_timeout(200)
            o = await opts(pg); al = [x for x in o if not x.startswith('+') and not x.startswith('—') and not x.startswith('*—')]
            log.append('    tous : '+str(len(al))+' / '+str(n0)+' : '+' | '.join(al[:8])); srt = await pg.evaluate("(l) => l.join('|') === [...l].sort((a,b)=>a.localeCompare(b,'fr',{sensitivity:'base'})).join('|')", al); chk(len(al) == n0 and srt, f'« Afficher tous » : {len(al)} ingrédients de A à Z')
            await pg.select_option('#pdI', 'new'); await pg.click('[data-act=pdSave][data-k=price]'); await pg.wait_for_timeout(300)
            chk(await pg.evaluate("S.ings.some(i => i.name === 'Farine de blé T45')"), '« + Nouvel ingrédient » crée « Farine de blé T45 » quand c’est voulu')
            chk(not errs, 'aucune erreur JavaScript ' + str(errs[:2]))
    finally: s.terminate()
asyncio.run(main()); print('\n'.join(log))
