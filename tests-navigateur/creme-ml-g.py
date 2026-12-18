import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme2')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
SRV['state']['u-theo'] = {'data': json.load(open('/tmp/theo_state23.json')), 'rev': 23, 'device': 'x', 'updated_at': 'x'}
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
OPEN = """(o) => { BC.code = o.code; BC.off = o.off; ACT.bcCreate({dataset:{src: 'off'}}); }"""
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8781','-d','/tmp/site9'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width':390,'height':844})
            await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8781/index.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.ings.length>90", timeout=30000); await pg.wait_for_timeout(1000)
            cid = await pg.evaluate("S.ings.find(i=>/Elle & Vire/.test(i.name)).id")
            await pg.evaluate(OPEN, {'code':'3451790000000','off':{'product_name_fr':'Crème au mascarpone 36,5%','brands':'Elle & Vire','product_quantity':330,'product_quantity_unit':'ml'}}); await pg.wait_for_timeout(400)
            await pg.select_option('#pdI', cid); await pg.select_option('#pdU', 'ml'); await pg.fill('#pdQ','330'); await pg.fill('#pdP','2,99'); await pg.wait_for_timeout(300)
            n = await pg.inner_text('#pdUn'); log.append('    note : ' + n.strip())
            chk('330 ml' in n and '330 g' in n, 'la note annonce 330 ml comptés comme 330 g')
            await pg.screenshot(path='/tmp/creme_note.png')
            await pg.click('[data-act=pdSave][data-k=buy]'); await pg.wait_for_timeout(600)
            r = await pg.evaluate("(() => { const r = S.refs.find(x => x.barcode === '3451790000000'); return r && { unit: r.unit, size: r.size, ing: E.ing(S, r.ingId).name, stock: E.stock(S, r.ingId) }; })()")
            chk(r and r['unit']=='g' and r['size']==330, 'enregistré en 330 g sous la crème Elle & Vire, ajouté au stock : ' + json.dumps(r, ensure_ascii=False))
            # pièces : refus clair
            await pg.evaluate(OPEN, {'code':'3000000000099','off':{'product_name_fr':'Oeufs plein air','brands':'X','product_quantity':6,'product_quantity_unit':'g'}}); await pg.wait_for_timeout(400)
            oid = await pg.evaluate("(S.ings.find(i=>i.unit==='pc')||{}).id")
            await pg.select_option('#pdI', oid); await pg.select_option('#pdU', 'g'); await pg.fill('#pdP','2'); await pg.wait_for_timeout(300)
            n2 = await pg.inner_text('#pdUn'); log.append('    note pièces : ' + n2.strip()); chk('pièces' in n2, 'g vers un ingrédient en pièces : message clair')
            chk(not errs, 'aucune erreur JavaScript ' + str(errs[:2]))
    finally: s.terminate()
asyncio.run(main()); print('\n'.join(log))
