import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
st = json.load(open('/tmp/theo_state7.json'))
SRV['state']['u-theo'] = {'data': st, 'rev': 7, 'device': 'iPhone', 'updated_at': '2026-12-17T15:58:28Z'}
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8768','-d','/tmp/site7'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            for name, br_t in (('Chromium', p.chromium), ('WebKit (moteur Safari)', p.webkit)):
                try: br = await br_t.launch(**({'args':['--no-sandbox']} if br_t is p.chromium else {}))
                except Exception as e: log.append('--  '+name+' indisponible : '+str(e)[:80]); continue
                ctx = await br.new_context(viewport={'width':390,'height':844}, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
                await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
                pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
                await pg.goto('http://localhost:8768/index.html'); await pg.wait_for_timeout(700)
                await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
                await pg.wait_for_function("S.recipes.length===49", timeout=30000); await pg.wait_for_timeout(1500)
                R = await pg.evaluate("""() => { const by=n=>S.recipes.find(r=>r.name===n); const out={};
                  for (const v of ['home','recipes','stocks','courses','projects','glossary']) { try { go(v); out[v]=document.querySelector('main, #app, body').innerText.length; } catch(e) { out[v]='ERR '+e.message; } }
                  const pr=by('Pain aux raisins'); go('recipe', pr.id); out.pr=document.body.innerText.includes('QS'); out.prCost=document.body.innerText.includes('Quantité à préciser');
                  const bf=by('Brioche feuilletée au chocolat'); go('recipe', bf.id); out.bf=document.body.innerText.includes('Quantité à préciser');
                  go('calc'); out.sync=SY.status+' '+SY.msg; out.ok=true; return out; }""")
                chk(R.get('ok') and all(isinstance(R[v],int) and R[v]>100 for v in ['home','recipes','stocks','courses','projects','glossary']), name+' : accueil, recettes, stocks, courses, projets, glossaire s’affichent')
                chk(R['pr'] and not R['prCost'], name+' : Pain aux raisins garde ses lignes QS sans alerte')
                chk(R['bf'], name+' : Brioche feuilletée signale « Sirop neutre » à préciser')
                chk(R['sync'].startswith('idle') or 'photo' in R['sync'], name+' : synchronisation ('+R['sync']+')')
                # saisie pendant un envoi lent
                await pg.evaluate("window.__slow=1")
                await pg.evaluate("commit('test', () => S.recipes[0].notes = (S.recipes[0].notes||'') + ' a', false)")
                await pg.wait_for_timeout(2700); await pg.evaluate("commit('test', () => S.recipes[0].notes += ' b', false)")
                await pg.wait_for_function("SY.status==='idle' && !SYM.dirty", timeout=30000)
                srvNotes = SRV['state']['u-theo']['data']['recipes'][0].get('notes','')
                chk(srvNotes.endswith(' a b'), name+' : deux saisies rapprochées toutes deux enregistrées en ligne')
                chk(not errs, name+' : aucune erreur JavaScript '+str(errs[:2]))
                SRV['state']['u-theo'] = {'data': json.load(open('/tmp/theo_state7.json')), 'rev': 7, 'device': 'iPhone', 'updated_at': 'x'}
                await br.close()
    finally: s.terminate()
asyncio.run(main()); print('\n'.join(log))
