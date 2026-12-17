"""Assistant branché sur Gemini (serveur simulé) : appel d'outil exécuté dans l'app, réponse, repli local."""
import asyncio, json, sys
sys.path.insert(0, '/home/claude/gramme')
from playwright.async_api import async_playwright
import smoke6
from smoke6 import SRV, srv, MOCK, URL
MODE = {'v': 'ok'}
def handler(a):
    if a['task'] != 'chat': return {'status': 400, 'body': {'ok': False}}
    if MODE['v'] == 'busy': return {'status': 503, 'body': {'ok': False, 'error': 'busy'}}
    last = a['contents'][-1]
    resp = [p for p in last['parts'] if 'functionResponse' in p]
    if not resp: return {'status': 200, 'body': {'ok': True, 'parts': [{'functionCall': {'name': 'lire_donnees', 'args': {'sujet': 'stocks'}}, 'thoughtSignature': 'sig'}]}}
    data = resp[0]['functionResponse']['response']['result']
    far = next((x for x in data if 'Farine' in x['ingredient']), None)
    return {'status': 200, 'body': {'ok': True, 'parts': [{'text': 'Stock de farine : %s g.' % (far and far['stock'])}]}}
SRV['fnhandler'] = handler
async def main():
    log = []; chk = lambda c, l: log.append(('ok  ' if c else 'XX  ') + l)
    async with async_playwright() as p:
        br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width': 390, 'height': 844}); await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(600)
        await pg.evaluate("() => document.querySelector('#obEx').click()"); await pg.wait_for_timeout(300); await pg.evaluate("() => go('assistant')")
        await pg.evaluate("() => sendChat('Combien de farine ?')"); await pg.wait_for_timeout(300)
        t0 = await pg.evaluate("S.chat[S.chat.length-1].text")
        chk('Connecte-toi' in t0, 'sans compte : moteur local + invitation à se connecter')
        await pg.evaluate("() => { ACT.syncLogin(); }"); await pg.fill('#auE', 'theo@test.fr'); await pg.fill('#auP', 'motdepasse1'); await pg.click('#auGo'); await pg.wait_for_timeout(2500)
        await pg.evaluate("() => sendChat('Combien de farine ?')"); await pg.wait_for_timeout(1500)
        t1 = await pg.evaluate("S.chat[S.chat.length-1].text"); stock = await pg.evaluate("E.r2(E.stock(S, S.ings.find(i => /Farine/.test(i.name)).id))")
        c = SRV['fncalls'][-1]
        chk(t1.startswith('Stock de farine') and str(int(stock)) in t1.replace('.0', ''), 'IA : question comprise, outil exécuté dans l’app, vrai stock donné (%s)' % t1)
        chk(set(c['tools']) == {'lire_donnees', 'calculer_recette', 'comparer_recettes', 'proposer_action'} and any('thoughtSignature' in json.dumps(x) for x in c['contents']), 'outils déclarés et tour du modèle renvoyé tel quel')
        MODE['v'] = 'busy'
        await pg.evaluate("() => sendChat('Combien de farine ?')"); await pg.wait_for_timeout(800)
        t2 = await pg.evaluate("S.chat[S.chat.length-1].text")
        chk('surchargé' in t2 and 'moteur local' in t2, 'Google surchargé : message clair + réponse du moteur local')
        log.append('ERRS ' + str(errs)); await br.close()
    print('\n'.join(log))
asyncio.run(main())
