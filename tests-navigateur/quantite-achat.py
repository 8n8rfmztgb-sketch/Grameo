import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme2')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
SRV['state']['u-theo'] = {'data': json.load(open('/tmp/theo_state21.json')), 'rev': 21, 'device': 'x', 'updated_at': 'x'}
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8774','-d','/tmp/site9'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width':390,'height':844})
            await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8774/index.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.ings.length>90", timeout=30000); await pg.wait_for_timeout(1000)
            sid = await pg.evaluate("S.ings.find(i=>i.name==='Sucre semoule').id")
            st = lambda: pg.evaluate(f"E.stock(S,'{sid}')")
            # 1. nouveau produit scanné, 3 paquets
            await pg.evaluate("BC.code='3017800238592';BC.off={product_name_fr:'Sucre poudre',brands:'Daddy',product_quantity:1000,product_quantity_unit:'g'};ACT.bcCreate({dataset:{src:'off'}})"); await pg.wait_for_timeout(400)
            await pg.fill('#pdP', '1,25'); await pg.click('[data-for=pdX][data-step="1"]'); await pg.click('[data-for=pdX][data-step="1"]'); await pg.wait_for_timeout(200)
            x = await pg.inner_text('#pdXc'); chk('3 × 1 kg = 3 kg' in x and '3,75' in x, 'nouveau produit : + + → ' + x.replace('\u202f',' '))
            await pg.screenshot(path='/tmp/qty_new.png')
            s0 = await st(); await pg.click('[data-act=pdSave][data-k=buy]'); await pg.wait_for_timeout(500)
            lot = await pg.evaluate(f"(()=>{{const l=S.lots.filter(l=>l.ingId==='{sid}').slice(-1)[0];return l&&{{q:l.qty0??l.qty,c:l.cost??l.total??null,keys:Object.keys(l)}};}})()")
            chk(await st() - s0 == 3000, f'3 kg ajoutés au stock (lot {json.dumps(lot)})')
            # 2. produit connu : scan → Acheté : au stock
            rid = await pg.evaluate("S.refs.find(r=>r.barcode==='3017800238592').id")
            await pg.evaluate(f"buySheet('{rid}', 1, null)"); await pg.wait_for_timeout(400)
            u = await pg.input_value('#byU'); t = await pg.input_value('#byT'); chk(u == '1,25' and t == '1,25', f'produit connu : 1 paquet à {u} €, total {t} €')
            await pg.click('[data-for=byP][data-step="1"]'); await pg.wait_for_timeout(150); t = await pg.input_value('#byT'); i = await pg.inner_text('#byI')
            chk(t == '2,50' and '2 × 1 kg = 2 kg' in i, f'+ → 2 paquets, total {t} € · ' + i.split('\n')[0])
            await pg.fill('#byF', '1'); await pg.wait_for_timeout(150); i = await pg.inner_text('#byI')
            chk('3 × 1 kg = 3 kg' in i and 'dont 1 offert' in i and '0,83' in i, '1 offert : 3 kg pour 2,50 € → ' + ' '.join(i.split('\n')[:2]))
            await pg.screenshot(path='/tmp/qty_known.png')
            s1 = await st(); await pg.click('#byGo'); await pg.wait_for_timeout(500)
            chk(await st() - s1 == 3000, 'enregistré : +3 kg en stock')
            # 3. total modifié à la main (remise) reste respecté
            await pg.evaluate(f"buySheet('{rid}', 1, null)"); await pg.wait_for_timeout(300)
            await pg.click('[data-for=byP][data-step="1"]'); await pg.fill('#byT', '2,00'); await pg.click('[data-for=byP][data-step="1"]'); await pg.wait_for_timeout(150)
            chk(await pg.input_value('#byT') == '2,00' and await pg.input_value('#byP') == '3', 'total corrigé à la main (remise) : gardé quand la quantité change')
            await pg.click('[data-for=byP][data-step="-1"]'); await pg.click('[data-for=byP][data-step="-1"]'); await pg.click('[data-for=byP][data-step="-1"]')
            chk(await pg.input_value('#byP') == '1', 'jamais moins de 1')
            chk(not errs, 'aucune erreur JavaScript ' + str(errs[:2]))
    finally: s.terminate()
asyncio.run(main()); print('\n'.join(log))
