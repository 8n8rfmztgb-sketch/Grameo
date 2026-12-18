import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme2')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
RESP = {'name': 'Creamy Choc', 'brand': 'Chabrior', 'size': 154, 'unit': 'g', 'price': None, 'composition': "Farine de blé, sucre, huile de tournesol à haute teneur en acide oléique, amidon de blé, graisses végétales (palme, palmiste), cacao maigre en poudre 5%, poudres à lever, sel, arôme, émulsifiant : lécithine de soja ; arôme naturel. Peut contenir : lait, moutarde.", 'allergens': ['gluten', 'soja', 'inconnu'], 'traces': ['lait', 'moutarde', 'soja'], 'unsure': []}
def handler(a):
    time.sleep(1.5); return {'status': 200, 'body': {'ok': True, 'data': RESP}}
SRV['fnhandler'] = handler
SRV['state']['u-theo'] = {'data': json.load(open('/tmp/theo_state23.json')), 'rev': 23, 'device': 'x', 'updated_at': 'x'}
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
OPEN = """(o) => { BC.code = o.code; BC.off = null; ACT.bcCreate({dataset:{src: 'manual'}}); }"""
FAKE = """() => { window.__calls = []; readImages = async (task, blobs) => { __calls.push([task, blobs.length]); await new Promise(r => setTimeout(r, 300));
  return { name: 'Creamy Choc', brand: 'Chabrior', size: 154, unit: 'g', price: null, composition: "Farine de blé, sucre, huile de tournesol à haute teneur en acide oléique, amidon de blé, graisses végétales (palme, palmiste), cacao maigre en poudre 5%, poudres à lever, sel, arôme, émulsifiant : lécithine de soja ; arôme naturel. Peut contenir : lait, moutarde.", allergens: ['gluten', 'soja', 'inconnu'], traces: ['lait', 'moutarde', 'soja'], unsure: [] }; };
  pickFiles = async () => [await (await fetch('/compo.jpg')).blob()]; }"""
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8782','-d','/tmp/site9'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width':390,'height':844})
            await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8782/index.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.ings.length>90", timeout=30000); await pg.wait_for_timeout(1000)
            pg.on('filechooser', lambda fc: asyncio.ensure_future(fc.set_files('/tmp/site9/compo.jpg')))
            await pg.evaluate(OPEN, {'code':'3250392000000'}); await pg.wait_for_timeout(400)
            chk(await pg.locator('[data-act=pdCompo]').count() == 1, 'bouton « Lire la composition en photo » présent en saisie à la main')
            await pg.fill('#pdN', 'Biscuits Creamy Choc'); await pg.fill('#pdB', 'Chabrior'); await pg.fill('#pdQ', '154'); await pg.fill('#pdP', '1,09'); await pg.fill('#pdS', 'Intermarché')
            await pg.select_option('#pdI', 'new'); await pg.fill('#pdX', '2')
            await pg.evaluate("window.__seen=[]; new MutationObserver(()=>{const b=document.querySelector('[data-act=pdCompo]'); if(b) __seen.push(b.textContent+(b.disabled?' (désactivé)':''))}).observe(document.body,{subtree:true,childList:true})"); await pg.click('[data-act=pdCompo]'); await pg.wait_for_timeout(800)
            
            await pg.wait_for_timeout(2500)
            busy = await pg.evaluate('__seen.find(t=>/Lecture/.test(t))||""'); chk('Lecture' in busy and 'désactivé' in busy, 'pendant la lecture : ' + busy.strip()); co = await pg.input_value('#pdCo'); chk(co.startswith('Farine de blé') and 'moutarde' in co, 'composition remplie')
            vals = [await pg.input_value(x) for x in ['#pdN','#pdB','#pdQ','#pdP','#pdS','#pdX']] + [await pg.input_value('#pdI')]
            chk(vals == ['Biscuits Creamy Choc','Chabrior','154','1,09','Intermarché','2','new'], 'ce que j’avais tapé est gardé : ' + str(vals))
            body = await pg.inner_text('#shB'); i = body.find('Allergènes'); log.append('    ' + body[i:i+90].replace('\n',' '))
            res = await pg.evaluate("({a: PH.res.allergens, t: PH.res.traces, imgs: PH.imgs.length})"); res['calls'] = [(c.get('task'), c.get('n')) for c in SRV.get('fncalls', [])]
            chk(res['a'] == ['gluten','soja'] and res['t'] == ['lait','moutarde'], 'allergènes gluten, soja ; traces lait, moutarde (valeur inconnue écartée, pas de doublon) ' + json.dumps(res))
            await pg.evaluate("document.querySelector('#pdCo').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/compo.png')
            await pg.click('[data-act=pdSave][data-k=buy]'); await pg.wait_for_timeout(600)
            r = await pg.evaluate("(() => { const r = S.refs.find(x => x.barcode === '3250392000000'); const lots = S.lots.filter(l => l.refId === r.id); return { comp: (r.composition||'').slice(0,30), alg: r.alg, stock: E.stock(S, r.ingId), ing: E.ing(S, r.ingId).name }; })()")
            chk(r['alg'].get('gluten') == 'P' and r['alg'].get('soja') == 'P' and r['alg'].get('lait') == 'T' and r['stock'] == 308, 'enregistré : ' + json.dumps(r, ensure_ascii=False))
            chk(not errs, 'aucune erreur JavaScript ' + str(errs[:2]))
    finally: s.terminate()
asyncio.run(main()); print('\n'.join(log))
