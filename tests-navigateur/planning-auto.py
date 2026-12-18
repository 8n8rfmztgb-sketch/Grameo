import asyncio, subprocess, sys, time, json
sys.path.insert(0, '/home/claude/gramme2')
from playwright.async_api import async_playwright
from smoke6 import SRV, srv, MOCK
SRV['state']['u-theo'] = {'data': json.load(open('/tmp/theo_state21.json')), 'rev': 21, 'device': 'x', 'updated_at': 'x'}
log=[]; chk=lambda c,l: log.append(('ok  ' if c else 'XX  ')+l)
SHOW = "(id) => P(id).tasks.slice().sort(taskSort).map(t => `${t.day} ${t.time||'     '}${t.endTime?'-'+t.endTime:''} ${t.t} [${t.who||''}]${t.dur?' '+t.dur+'min':''}${t.est?' est':''}${t.wait?' repos '+t.wait:''}${t.night?' NUIT':''}${t.moved?' déplacée':''}`).join('\\n')"
async def main():
    s = subprocess.Popen([sys.executable,'-m','http.server','8775','-d','/tmp/site9'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(args=['--no-sandbox']); ctx = await br.new_context(viewport={'width':390,'height':844})
            await ctx.expose_binding('srv', srv); await ctx.add_init_script(MOCK)
            pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            await pg.goto('http://localhost:8775/index.html'); await pg.wait_for_timeout(700)
            await pg.click('#obAcc'); await pg.fill('#auE','theo@test.fr'); await pg.fill('#auP','motdepasse1'); await pg.click('#auGo')
            await pg.wait_for_function("S.ings.length>90", timeout=30000); await pg.wait_for_timeout(1000)
            # création par l'écran Nouveau projet
            await pg.evaluate("ACT.newProject()"); await pg.wait_for_timeout(400)
            await pg.fill('#npN', 'Les 3 ans'); await pg.fill('#npD', '2026-12-20'); await pg.fill('#npT', '15:00'); await pg.fill('#npP', '30')
            ids = await pg.evaluate("S.recipes.filter(r=>r.name.startsWith('Chantier')).map(r=>r.id)")
            for i in ids: await pg.check('#np_' + i)
            await pg.click('#npGo'); await pg.wait_for_timeout(600)
            pid = await pg.evaluate("S.projects[S.projects.length-1].id")
            txt = await pg.evaluate(SHOW, pid); print(txt)
            T = await pg.evaluate("(id)=>P(id).tasks.slice().sort(taskSort)", pid)
            chk(T[-1]['kind']=='livraison' and T[-1]['time']=='15:00' and T[-1]['day']=='2026-12-20', 'livraison dim. 20 déc. à 15:00, choisie par toi')
            chk(all((a['day']+(a['time'] or '')) <= (b['day']+(b['time'] or '')) for a,b in zip(T,T[1:])), 'tâches triées par jour et heure')
            veille = [t for t in T if 'La veille' in t['t']]; jm = [t for t in T if 'Le jour même' in t['t']]
            chk(veille and veille[0]['day']=='2026-12-19' and jm and jm[0]['day']=='2026-12-20', '« La veille » le 19, « Le jour même » le 20')
            chk(all('07:00' <= t['time'] <= '21:00' for t in T if t.get('time') and not t.get('night')), 'aucune tâche entre 21 h et 7 h')
            it = await pg.evaluate("(id)=>({pd:P(id).prodDate, d:P(id).items.map(i=>i.date)})", pid)
            chk(it['pd'] == '2026-12-19', f"date de fabrication calculée : {it['pd']} {it['d']}")
            # changement d'heure : le planning suit
            await pg.evaluate("(id)=>commit('x',()=>{P(id).time='11:00'})", pid); await pg.wait_for_timeout(200)
            T2 = await pg.evaluate("(id)=>P(id).tasks.slice().sort(taskSort)", pid)
            chk(T2[-1]['time']=='11:00' and [t for t in T2 if 'Service' in t['t']][0]['time'] < '11:00', 'livraison à 11:00 : tout le jour J est avancé')
            # déplacer une tâche à la main puis recalculer : elle garde son heure
            tid = [t for t in T2 if 'La veille' in t['t']][0]['id']
            await pg.evaluate(f"go('project','{pid}','planning')"); await pg.wait_for_timeout(300)
            await pg.screenshot(path='/tmp/plan.png', full_page=True)
            await pg.click(f'[data-act=taskEdit][data-t="{tid}"]'); await pg.wait_for_timeout(300); await pg.fill('#teH', '18:30'); await pg.click('#teGo'); await pg.wait_for_timeout(300)
            await pg.evaluate("(id)=>commit('x',()=>{P(id).time='16:00'})", pid); await pg.wait_for_timeout(200)
            t = await pg.evaluate(f"(id)=>P(id).tasks.find(t=>t.id==='{tid}')", pid)
            chk(t['time']=='18:30' and t['moved'], 'tâche déplacée à la main : garde 18:30 après recalcul')
            # cocher garde l'état après recalcul
            await pg.click(f'[data-act=task][data-t="{tid}"]'); await pg.evaluate(f"(id)=>commit('x',()=>{{P(id).time='16:30'}})", pid)
            chk(await pg.evaluate(f"(id)=>P(id).tasks.find(t=>t.id==='{tid}').done", pid), 'tâche cochée : reste cochée après recalcul')
            # croissants pour 8 h : pâte levée, nuit signalée
            await pg.evaluate("(()=>{const r=S.recipes.find(x=>x.name==='Croissant');const p={id:E.uid('pj'),name:'Croissants',date:'2026-12-27',time:'08:00',event:'Repas',portions:30,budget:0,budgetScope:'conso',status:'prévu',items:[{id:E.uid('it'),recipeId:r.id,factor:1,done:false}],extras:[],supplies:[],tools:[],tasks:[],decor:[],notes:'',client:'',free:[],photos:[],hue:20,hours:2};applyPlan(p);S.projects.push(p);save();window.__cp=p.id;})()")
            cp = await pg.evaluate("window.__cp"); print(await pg.evaluate(SHOW, cp))
            chk(not errs, 'aucune erreur JavaScript ' + str(errs[:2]))
    finally: s.terminate()
asyncio.run(main()); print('\n'.join(log))
