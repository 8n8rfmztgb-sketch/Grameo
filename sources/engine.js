/* ===== Graméo — moteur de calcul (pur, testable) ===== */
const E = (() => {
  const E = {};
  const pad = n => String(n).padStart(2, '0');
  E.dstr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  E.today = () => E.dstr(new Date());
  E.addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return E.dstr(x); };
  E.daysBetween = (a, b) => { const p = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 864e5); };
  let seq = 0;
  E.uid = (p = 'x') => p + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5);
  E.r2 = x => Math.round(x * 100) / 100;

  E.ALG = [
    ['gluten', 'Céréales contenant du gluten'], ['crustaces', 'Crustacés'], ['oeufs', 'Œufs'], ['poissons', 'Poissons'],
    ['arachides', 'Arachides'], ['soja', 'Soja'], ['lait', 'Lait'], ['fruits_coque', 'Fruits à coque'], ['celeri', 'Céleri'],
    ['moutarde', 'Moutarde'], ['sesame', 'Sésame'], ['sulfites', 'Sulfites (selon seuil)'], ['lupin', 'Lupin'], ['mollusques', 'Mollusques']
  ];

  /* ---- accès ---- */
  // La ligne garde son ingrédient d’origine. La clé de calcul isole la référence choisie.
  E.productKey=refId=>'ref_'+refId;
  E.pinned=(S,id)=>typeof id==='string'&&id.startsWith('ref_')&&!S.ings.some(i=>i.id===id)?E.ref(S,id.slice(4)):null;
  E.baseId=(S,id)=>E.pinned(S,id)?.ingId||id;
  E.lineKey=l=>l.refId&&l.type!=='r'?E.productKey(l.refId):l.id;
  E.ing=(S,id)=>{
    const r=E.pinned(S,id);
    if(!r)return S.ings.find(x=>x.id===id)||virtualTint(id);
    const i=S.ings.find(x=>x.id===r.ingId);
    return i&&{...i,id,fav:r.id,name:[i.name,r.name,r.brand,r.store].filter(Boolean).filter((x,j,a)=>a.indexOf(x)===j).join(' · ')};
  };
  E.familyName=(label,hint='')=>{
    for(const text of [label,hint]){
      const n=E.norm(String(text||'').replace(/œ/gi,'oe'));
      if(/^(?:pate a sucre|beurre (?:de (?!tourage\b)|d )|lait (?:de |d )|creme (?:de |d )|chocolat en poudre|sucre vanille|levure chimique|levure de boulanger|farine (?:de |d )(?!ble\b|froment\b)|chocolatine|pain |biscuit |gateau |arome |colorant )/.test(n))continue;
      if(/^(?:la )?belle des pres (?:doux|beurre|demi sel)\b/.test(n))return 'Beurre';
      if(/^(?:du |de la |le |la |les |l |bio )?oeufs?\b/.test(n))return 'Œufs';
      for(const family of ['Beurre','Farine','Sucre','Chocolat','Crème','Lait','Vanille','Miel','Sel','Huile','Gélatine','Mascarpone','Cacao','Amandes','Noisettes','Pistaches','Fraises','Framboises','Citrons','Pommes','Poires','Bananes','Yaourt','Fécule','Cassonade']){
        const root=E.norm(family).replace(/s$/,'');
        if(new RegExp('^(?:(?:du|de la|le|la|les|l|bio) )?'+root+'s?(?: |$)').test(n))return family;
      }
    }
    return '';
  };
  E.familyOf=i=>i.family||E.familyName(i.name)||i.name;
  E.familyRefs=(S,i)=>i&&!i.ind&&!i.untracked?S.refs.filter(r=>{
    if(r.archived||r.unit!==i.unit)return false;
    const owner=E.ing(S,r.ingId);
    return owner&&!owner.ind&&!owner.untracked&&owner.unit===i.unit&&E.norm(E.familyOf(owner))===E.norm(E.familyOf(i));
  }):[];
  E.ref = (S, id) => S.refs.find(x => x.id === id);
  E.rec = (S, id) => S.recipes.find(x => x.id === id);
  E.proj = (S, id) => S.projects.find(x => x.id === id);
  E.refsOf = (S, ingId) => E.pinned(S,ingId)?[E.pinned(S,ingId)].filter(r=>!r.archived):S.refs.filter(r => r.ingId === ingId && !r.archived);

  /* ---- prix ---- */
  E.lastPrice = ref => ref && ref.prices.length ? ref.prices[ref.prices.length - 1] : null;
  E.lastPaid = ref => { for (let i = ref.prices.length - 1; i >= 0; i--) if (ref.prices[i].kind === 'payé') return ref.prices[i]; return null; };
  E.unitPrice = ref => { const p = E.lastPrice(ref); return p && ref.size > 0 ? (p.normalPrice ?? p.price) / ref.size : null; };
  E.favRef = (S, ingId) => { const i = E.ing(S, ingId); const rs = E.refsOf(S, ingId); return rs.find(r => r.id === (i && i.fav)) || rs[0] || null; };
  E.ingUnitPrice = (S, ingId) => E.unitPrice(E.favRef(S, ingId));
  E.perKg = (ref, price) => ref.size > 0 ? price / ref.size * (ref.unit === 'pc' ? 1 : 1000) : null;
  E.priceStats = ref => {
    const ps = ref.prices; if (!ps.length) return null;
    const k = ps.map(p => E.perKg(ref, p.price));
    const last = ps[ps.length - 1], prev = ps.length > 1 ? ps[ps.length - 2] : null;
    return {
      last, lastPaid: E.lastPaid(ref), prev,
      min: Math.min(...k), max: Math.max(...k), avg: k.reduce((a, b) => a + b, 0) / k.length,
      evo: prev && prev.price > 0 ? (last.price - prev.price) / prev.price : null
    };
  };
  E.recordPrice = (S, refId, price, kind = 'relevé', meta = {}) => {
    const ref = E.ref(S, refId); if (!ref || !Number.isFinite(price) || price < 0) throw new Error('Prix invalide');
    const e = { date: meta.date || E.today(), price: +price, kind, store: meta.store || ref.store || '', src: meta.src || 'saisie' };
    ref.prices.push(e); ref.confirmedAt = E.today(); return e;
  };

  /* ---- lots & stock ---- */
  // un lot n'est utilisable qu'à partir de sa date d'entrée et jusqu'à sa date limite
  E.usable = (lot, today = E.today()) => lot.qty > 1e-9 && (!lot.date || lot.date <= today) && !(lot.dlc && lot.dlc < today);
  E.lotsOf = (S, ingId, today) => {
    const r=E.pinned(S,ingId);
    return S.lots.filter(l=>l.ingId===(r?.ingId||ingId)&&(!r||l.refId===r.id)&&E.usable(l,today));
  };
  // Un ingrédient d'une fiche n'est pas une entrée en stock.
  E.stockIndex = S => {
    const history=new Set(), expired=new Set(), tracked=new Set(), internal=new Set(), regular=new Set();
    for(const l of S.lots){
      if(l.init>0||l.qty>0||(l.init==null&&l.qty===0))history.add(l.ingId);
      if(l.qty>0 && l.dlc && l.dlc<E.today())expired.add(l.ingId);
    }
    for(const m of S.moves||[])if(m.ingId && m.qty)history.add(m.ingId);
    const paid=new Set((S.purchases||[]).flatMap(p=>(p.lines||[]).map(l=>l.refId)));
    for(const r of S.refs){
      if(paid.has(r.id)||(r.prices||[]).some(p=>p.kind==='payé'))history.add(r.ingId);
      if(r.tag==='favori'&&!r.archived&&E.ing(S,r.ingId)?.inventoryPinned!==false)tracked.add(r.ingId);
    }
    for(const r of S.recipes)for(const l of r.lines||[])if(l.type!=='r')
      (E.isCarry(r,l)?internal:regular).add(l.id);
    for(const i of S.ings)if(i.inventoryPinned || history.has(i.id))tracked.add(i.id);
    const items=S.ings.filter(i=>tracked.has(i.id)&&!i.untracked);
    const catalog=S.ings.filter(i=>!internal.has(i.id)||regular.has(i.id)||tracked.has(i.id)||S.refs.some(r=>r.ingId===i.id));
    return {items,catalog,history,expired,tracked};
  };
  // Un prélèvement du groupe précédent reste lisible sur la fiche du levain.
  E.isCarry=(r,l)=>{
    if(!/^grameo-viennoiseries:levain_(dur|liquide)$/.test(r.ext||'') || !l.group || !l.label || l.type==='r')return false;
    const norm=t=>E.norm(String(t).normalize('NFKC'));
    const name=norm(l.label);
    if(!/^(levain chef|[123](?:er|e)? rafraichi)$/.test(name))return false;
    const k=r.lines.indexOf(l);
    return k>0 && norm(l.group)!==name && r.lines.slice(0,k).some(x=>norm(x.group||'')===name);
  };
  E.stock = (S, ingId, today) => E.lotsOf(S, ingId, today).reduce((a, l) => a + l.qty, 0);
  E.stockValue = (S, today) => S.lots.filter(l => E.usable(l, today) && Number.isFinite(l.unitCost)).reduce((a, l) => a + l.qty * l.unitCost, 0);
  E.orderLots = (S, ingId, today) => {
    const ing = E.ing(S, ingId), ls = E.lotsOf(S, ingId, today).slice();
    if (ls.some(l=>l.dlc) || ing?.perish) ls.sort((a, b) => (a.dlc || '9999').localeCompare(b.dlc || '9999') || a.date.localeCompare(b.date));
    else ls.sort((a, b) => a.date.localeCompare(b.date) || (a.n || 0) - (b.n || 0));
    return ls;
  };
  E.move = (S, m) => { const x = Object.assign({ id: E.uid('m'), date: E.today(), at: new Date().toISOString() }, m); S.moves.push(x); return x; };
  E.checkExpiry=(dlc,date)=>{
    if(!dlc)return;
    const d=new Date(dlc+'T00:00:00Z');
    if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==dlc)throw Error('Date limite invalide.');
    if(date&&dlc<date)throw Error('La date limite précède la date d’achat. Vérifie le lot.');
  };
  E.addLot = (S, { ingId, refId, qty, unitCost, date, dlc, loc, purchaseId, note, lotNo }) => {
    const lot = { id: E.uid('l'), n: S.lots.length, ingId, refId, qty: +qty, init: +qty, unitCost: unitCost == null || !Number.isFinite(+unitCost) ? null : +unitCost, date: date || E.today(), dlc: dlc || '', loc: loc || 'Placard', purchaseId: purchaseId || '', opened: '', lotNo: lotNo || '', note: note || '' };
    S.lots.push(lot); return lot;
  };
  /* consommation FIFO (FEFO si périssable), jamais en négatif ; lots utilisés tracés */
  /* allergènes d’un lot au moment de sa consommation : référence du lot si renseignée, sinon ingrédient */
  E.lotAlg = (S, l) => { if(l.labelSnapshot)return l.labelSnapshot; const r = E.ref(S, l.refId), i = E.ing(S, l.ingId) || {}; return r && r.alg ? { alg: Object.assign({}, r.alg), doc: !!r.algDoc } : { alg: Object.assign({}, i.alg || {}), doc: !!i.algDoc }; };
  E.untracked = (S, ingId) => !!(E.ing(S, ingId) || {}).untracked; // ex. eau du robinet : jamais en stock, jamais manquante
  E.consume = (S, ingId, qty, meta = {}) => {
    if (E.untracked(S, ingId)) { const up = E.ingUnitPrice(S, ingId); return { taken: [], cost: up == null ? 0 : up * qty, short: 0, unknown: false }; }
    let rest = qty, cost = 0, unknown = false; const taken = [];
    for (const l of E.orderLots(S, ingId, meta.today)) {
      if (rest <= 1e-9) break;
      const t = Math.min(l.qty, rest); l.qty -= t; rest -= t;
      if (!Number.isFinite(l.unitCost)) unknown = true; else cost += t * l.unitCost;
      const al = E.lotAlg(S, l); taken.push({ ingId:l.ingId, lotId: l.id, qty: t, lotNo: l.lotNo || '', refId: l.refId || '', alg: al.alg, algDoc: al.doc });
    }
    const used = qty - rest;
    if (used > 0) E.move(S, { type: meta.type || 'conso', ingId:E.baseId(S,ingId), qty: -used, taken, unknown, cost, projectId: meta.projectId || '', prodId: meta.prodId || '', note: meta.note || '', date: meta.date });
    return { taken, cost, short: rest > 1e-9 ? rest : 0, unknown };
  };
  E.transfer = (S, lotId, loc) => { const l = S.lots.find(x => x.id === lotId); const from = l.loc; l.loc = loc; E.move(S, { type: 'transfert', ingId: l.ingId, qty: 0, note: from + ' → ' + loc }); };
  E.correct = (S, ingId, target, reason = 'correction inventaire',dlc='') => {
    const cur = E.stock(S, ingId), d = target - cur;
    if (Math.abs(d) < 1e-9) return 0;
    if (d < 0) E.consume(S, ingId, -d, { type: reason === 'perte' ? 'perte' : 'correction', note: reason });
    else { E.checkExpiry(dlc,E.today());const ref=E.favRef(S,ingId);E.addLot(S, { ingId:E.baseId(S,ingId), refId: ref?.id,dlc,qty: d, unitCost: E.ingUnitPrice(S, ingId), note: reason }); E.move(S, { type: 'correction', ingId, qty: d, note: reason }); }
    return d;
  };

  /* ---- achats ---- */
  E.buy = (S, refId, { packs = 1, total, date, store, dlc, loc, purchaseId, kind = 'payé', received, lotNo, bulk=false } = {}) => {
    const ref = E.ref(S, refId); if (!ref) throw new Error('Référence inconnue');
    E.checkExpiry(dlc,date||E.today());
    const recv = received ?? packs;
    if((bulk ? !(Number.isFinite(packs)&&packs>0&&recv===packs) : !Number.isSafeInteger(packs)||packs<1||!Number.isSafeInteger(recv)||recv<packs)||!Number.isFinite(total)||total<0||!Number.isFinite(ref.size)||ref.size<=0||ref.unit!==E.ing(S,ref.ingId)?.unit) throw Error('Vérifie les paquets, le total et l’unité du produit.'); // ex. 2 achetés + 1 offert => packs 2, received 3
    const qty = recv * ref.size, unitCost = total / qty;
    const paid=E.recordPrice(S, refId, total / recv, kind, { date, store, src: purchaseId ? 'ticket' : 'achat' });paid.normalPrice=total/packs;
    const lot = E.addLot(S, { ingId: ref.ingId, refId, qty, unitCost, date, dlc, loc, purchaseId, lotNo });
    paid.lotId=lot.id;lot.packs=packs;lot.received=recv;lot.paidTotal=total;
    E.move(S, { type: 'achat', ingId: ref.ingId, qty, cost: total, note: ref.name, date: date || E.today(), lotId: lot.id });
    if(S.shop){delete S.shop[ref.ingId];delete S.shop[E.productKey(ref.id)];}
    return lot;
  };
  // Offres exprimées en centimes. Une remise ne modifie jamais le tarif habituel.
  E.offerQuote=(price,packs,deal)=>{
    const gross=Math.round(price*100);
    if(!Number.isFinite(price)||price<=0||Math.abs(price*100-gross)>1e-6||!Number.isSafeInteger(gross*packs)||!Number.isSafeInteger(packs)||packs<1)throw Error('Indique le prix habituel par paquet et la quantité.');
    const count=deal.kind==='pair'?Math.floor(packs/2):deal.count;
    if(!Number.isSafeInteger(count)||count<1||count>packs)throw Error('Vérifie le nombre de paquets remisés. Pour une paire, indique au moins deux paquets.');
    const rate=deal.kind==='pair'?60:deal.rate;
    if(deal.kind!=='amount'&&(!Number.isFinite(rate)||rate<=0||rate>100))throw Error('Remise attendue entre 0 et 100 %.');
    const discount=deal.kind==='amount'?Math.round(deal.amount*100):Math.round(gross*rate/100+1e-9)*count;
    if(!Number.isSafeInteger(discount)||discount<=0||discount>gross*count)throw Error('Vérifie la remise sur le ticket.');
    return {normal:price,packs,count,discount:discount/100,net:(gross*count-discount)/100,total:(gross*packs-discount)/100,
      label:deal.kind==='amount'?'-'+(discount/100).toFixed(2).replace('.',',')+' €':'−'+rate+' %'};
  };
  E.offerBuy=(S,refId,o)=>{
    const r=E.ref(S,refId),p={id:E.uid('p'),date:o.date||E.today(),store:o.store||r?.store||'',key:'',lines:[],total:0};
    if(!r||r.archived)throw Error('Choisis le produit.');
    if(!Number.isSafeInteger(o.free??0)||(o.free??0)<0)throw Error('Nombre de paquets offerts invalide.');
    const lines=[];
    function append(ref,qty,total,meta,offer=null){
      if(!qty)return;
      if(!ref||ref.archived||!(ref.size>0)||ref.unit!==E.ing(S,ref.ingId)?.unit||!Number.isSafeInteger(qty)||qty<1||!Number.isFinite(total)||total<0)throw Error('Vérifie la référence, la quantité et le prix.');
      E.checkExpiry(meta.dlc,p.date);
      lines.push({refId:ref.id,packs:qty,received:qty+(meta.free||0),total,dlc:meta.dlc||'',lotNo:meta.lotNo||'',offer});
    }
    const deal=o.deal;
    if(!deal)append(r,o.packs,o.total,o);
    else{
      if(o.free)throw Error('Enregistre les paquets offerts séparément de la remise.');
      if(deal.kind==='mixed'){
        const other=E.ref(S,deal.refId);
        if(!other||other.id===refId||o.packs!==1)throw Error('Choisis une autre référence et un seul premier paquet.');
        if(!Number.isFinite(o.price)||o.price<0||Math.abs(o.price*100-Math.round(o.price*100))>1e-6)throw Error('Indique le prix du premier paquet.');
        const offer=E.offerQuote(deal.price,1,{kind:'percent',rate:60,count:1});
        append(r,1,o.price,o);append(other,1,offer.net,deal,offer);
      }else{
        const offer=E.offerQuote(o.price,o.packs,deal);
        append(r,o.packs-offer.count,E.r2((o.packs-offer.count)*o.price),o);
        append(r,offer.count,offer.net,o,offer);
      }
    }
    for(const line of lines){
      const lot=E.buy(S,line.refId,{...line,date:p.date,store:p.store,loc:o.loc,purchaseId:p.id});
      const paid=E.lastPrice(E.ref(S,line.refId));paid.src='achat';
      if(line.offer){lot.offer=line.offer;paid.normalPrice=line.offer.normal;paid.offer=line.offer.label;}
      line.lotId=lot.id;p.lines.push(line);p.total=E.r2(p.total+line.total);
    }
    S.purchases.push(p);return p;
  };
  E.offerInfo=(S,l)=>{
    const ref=E.ref(S,l.refId),packs=l.received??(ref?Math.round(l.init/ref.size):0);
    if(!ref||!Number.isFinite(l.unitCost)||!Number.isSafeInteger(packs)||packs<1||Math.abs(l.init-ref.size*packs)>1e-6||l.packs&&l.packs!==packs)
      throw Error('Vérifie le format et le coût de ce lot. Les paquets offerts ou le vrac se corrigent avec « Corriger le coût ».');
    const old=E.r2(l.paidTotal??l.init*l.unitCost);
    // Les anciennes versions ne reliaient pas toujours l’achat à son lot.
    const candidates=S.purchases.flatMap(p=>(p.lines||[]).map(line=>({p,line}))).filter(({p,line})=>
      line.lotId?line.lotId===l.id:(!l.purchaseId||l.purchaseId===p.id)&&p.date===l.date&&line.refId===l.refId&&
      (line.received??line.packs)===packs&&Math.abs(line.total-old)<.005);
    const exact=candidates.filter(x=>x.line.lotId===l.id);
    const unique=candidates.length===1&&(l.purchaseId||S.lots.filter(x=>x.date===l.date&&x.refId===l.refId&&x.init===l.init&&Math.abs(x.unitCost-l.unitCost)<1e-9).length===1);
    const link=exact[0]||(unique?candidates[0]:null);
    const historical=ref.prices.filter(x=>!x.lotId&&x.kind==='payé'&&x.date===l.date&&Math.abs(x.price*packs-old)<.005);
    const paid=ref.prices.find(x=>x.lotId===l.id)||(link&&historical.length===1&&S.lots.filter(x=>x.refId===l.refId&&x.date===l.date).length===1?historical[0]:null);
    return {ref,packs,old,link,paid,normal:l.offer?.normal??paid?.normalPrice??E.r2(old/packs)};
  };
  E.correctOffer=(S,id,price,deal)=>{
    const l=S.lots.find(x=>x.id===id);if(!l)throw Error('Lot introuvable.');
    const {ref,packs,old,link,paid}=E.offerInfo(S,l);
    const offer=deal?E.offerQuote(price,packs,deal):null;
    if(!offer&&!l.offer)throw Error('Ce lot ne comporte pas de remise.');
    const count=offer?.count||packs,full=packs-count,qty=count*ref.size;
    const net=offer?offer.net:E.r2(l.offer.normal*packs),total=offer?offer.total:net;
    if(full&&qty>l.qty+1e-8)throw Error('La quantité remisée dépasse le stock restant. Vérifie les paquets déjà utilisés.');
    if(full&&l.offer)throw Error('Retire d’abord la remise existante avant de séparer ce lot.');
    const delta=E.r2(total-old);
    if(link&&link.p.total+delta<-.001)throw Error('Le nouveau total est incohérent avec le ticket.');
    let target=l;
    if(full){
      // Les utilisations antérieures restent rattachées à la partie au prix normal.
      target={...l,id:E.uid('l'),n:S.lots.length,init:qty,qty,opened:'',packs:count,received:count,splitFrom:l.id};
      l.qty=Math.max(0,l.qty-qty);l.init-=qty;l.received=l.packs=full;l.paidTotal=E.r2(price*full);
      S.lots.push(target);E.setLotCost(S,l.id,price/ref.size);
      if(paid){paid.lotId=l.id;paid.price=price;paid.normalPrice=price;}
    }
    target.offer=offer;target.paidTotal=net;
    E.setLotCost(S,target.id,net/qty);
    if(link){
      const {p,line}=link;p.total=E.r2(p.total+delta);
      if(full){Object.assign(line,{packs:full,received:full,lotId:l.id,total:l.paidTotal});p.lines.push({...line,packs:count,received:count,lotId:target.id,total:net,offer});}
      else Object.assign(line,{lotId:l.id,total:net,offer});
      target.purchaseId=l.purchaseId=p.id;
      if(p.key)p.key=E.ticketKey(p);
    }
    const entry={date:l.date,price:net/count,normalPrice:offer?.normal??net/count,lotId:target.id,offer:offer?.label||'',kind:'payé',store:ref.store,src:'correction promo'};
    if(paid&&!full)Object.assign(paid,entry);
    else{
      const k=ref.prices.findIndex(x=>x.date>l.date);
      ref.prices.splice(k<0?ref.prices.length:k,0,entry);
    }
    for(const m of S.moves)if(m.taken?.some(t=>t.lotId===l.id)){
      const ls=m.taken.map(t=>S.lots.find(x=>x.id===t.lotId));
      if(ls.every(x=>Number.isFinite(x?.unitCost)))m.cost=m.taken.reduce((v,t,k)=>v+t.qty*ls[k].unitCost,0);
    }
    E.move(S,{type:'correction promo',ingId:l.ingId,qty:0,lotId:target.id,cost:delta,note:(offer?'Promo '+offer.label:'Promo retirée')+' · '+count+' paquet(s) · '+old+' € → '+total+' €'});
    return target;
  };
  E.ticketKey = t => [String(t.store || '').toLowerCase().trim(), t.date, (+t.total).toFixed(2)].join('|');
  E.ticketDuplicate = (S, t) => {
    const k = E.ticketKey(t);
    if(t.photoHash && S.purchases.some(p=>p.photoHash===t.photoHash))return 'identique';
    if (S.purchases.some(p => p.key === k)) return 'rapproche';
    if (S.purchases.some(p => p.date === t.date && Math.abs(p.total - t.total) < 0.011 && !p.key)) return 'rapproche';
    return null;
  };
  E.importPurchase = (S, t) => {
    const dup=E.ticketDuplicate(S,t); if (dup==='identique'||(dup && !t.confirmDistinct)) throw new Error('Ticket déjà importé');
    for(const l of t.lines)if(l.refId)E.checkExpiry(l.dlc,t.date||E.today());
    const p = { id: E.uid('p'), date: t.date, store: t.store, photoHash:t.photoHash||'', total: +t.total, key: t.fromTicket ? E.ticketKey(t) : '', lines: [] };
    for (const ln of t.lines) {
      if (!ln.refId) continue;
      const lot=E.buy(S, ln.refId, { packs: ln.packs, received: ln.received, total: ln.total, date: t.date, store: t.store, purchaseId: p.id, dlc: ln.dlc, lotNo: ln.lotNo });
      p.lines.push({ lotId:lot.id,refId: ln.refId, packs: ln.packs, received:ln.received??ln.packs, dlc:ln.dlc||'',lotNo:ln.lotNo||'',total: ln.total });
    }
    S.purchases.push(p); return p;
  };

  /* ---- recettes : dépliage des sous-recettes (pertes de fabrication incluses) ---- */
  // Le rendement auto de l'ancien import cumulait les phases et leurs reprises.
  // N'interpréter que les fiches du livre dont le rendement est encore cette somme.
  E.batchYield=r=>{
    if(!r)return 0;
    if(!/^grameo-viennoiseries:levain_(dur|liquide)$/.test(r.ext||'') ||
       !r.lines?.some(l=>E.isCarry(r,l)) ||
       r.lines.reduce((a,l)=>a+(+l.qty||0),0)!==r.yield)return r.yield;
    const final=r.lines.filter(l=>E.norm(l.group)==='levain tout point');
    return final.some(l=>E.isCarry(r,l))?final.reduce((a,l)=>a+(+l.qty||0),0):r.yield;
  };
  E.effYield = r => r && r.yield > 0 ? E.batchYield(r) * (1 - Math.min(90, Math.max(0, r.loss || 0)) / 100) : (r ? r.yield : 0);
  // Projection à la lecture. Aucun ajout au catalogue ou au stock.
  const shades='jaune noir rouge bleu vert orange rose violet marron dore argente gris brun turquoise beige mauve fuchsia'.split(' ');
  function virtualTint(id){
    if(id==='qs_white')return {id,name:'Pâte à sucre blanche',unit:'g',virtual:true,alg:{}};
    const c=String(id).slice(3);
    if(String(id).startsWith('qs_')&&shades.includes(c))return {id,name:'Colorant '+c,ind:true,virtual:true,unit:'pc',alg:{}};
  }
  E.colorize=(S,n)=>{
    for(const [from,qty] of Object.entries(n.ing)){
      const src=E.ing(S,from),m=E.norm(src?.name).match(/^pate a sucre (?:couleur )?([a-z]+)$/);
      if(!m||src.unit!=='g'||!(qty>0))continue;
      const shade=m[1].replace(/^(noir|vert|bleu|gris|brun|dore|argente)e$/,'$1').replace(/^violette$/,'violet');
      if(!shades.includes(shade))continue;
      const white=S.ings.find(x=>x.unit==='g'&&E.norm(x.name)==='pate a sucre blanche')?.id||'qs_white';
      const color=S.ings.find(x=>x.ind&&x.unit==='pc'&&E.norm(x.name)==='colorant '+shade)?.id||'qs_'+shade;
      delete n.ing[from]; n.ing[white]=(n.ing[white]||0)+qty; n.ing[color]??=0;
      (n.tints||=[]).push({from,white,color,qty,shade});
    }
    return n;
  };
  // Le stock reste en fractions de flacon. Le volume et le compte-gouttes dépendent de la référence.
  E.dose=(S,id,drops)=>{
    if(!Number.isSafeInteger(drops)||drops<=0)throw Error('Indique un nombre entier positif de gouttes.');
    let left=drops,qty=0,ml=0,cost=0,known=true,remaining=0,estimate=false;
    const lots=[];
    for(const l of E.orderLots(S,id)){
      const r=E.ref(S,l.refId),vol=r?.bottleMl,rate=r?.dropsMl||20;
      if(!(Number.isFinite(vol)&&vol>0&&Number.isFinite(rate)&&rate>0&&Number.isFinite(vol*rate)&&vol*rate>0)){
        if(left>1e-8)throw Error('Renseigne le volume du flacon dans Colorants.');
        remaining=null;continue;
      }
      const d=Math.min(left,l.qty*vol*rate),take=d/(vol*rate);
      if(remaining!==null)remaining+=(l.qty-take)*vol;
      if(d<=0)continue;
      estimate ||= !r.calibrated;
      lots.push({lotId:l.id,drops:d,vol,rate});
      qty+=take;ml+=d/rate;left-=d;
      if(Number.isFinite(l.unitCost))cost+=take*l.unitCost;else known=false;
    }
    if(left>1e-8)throw Error('Colorant insuffisant · '+E.ing(S,id).name);
    if(!(Number.isFinite(qty)&&qty>1e-9&&Number.isFinite(ml)&&Number.isFinite(cost)))throw Error('Vérifie le réglage du flacon.');
    return {drops,qty,ml,cost:known?cost:null,remaining,estimate,lots};
  };
  // D'abord les besoins normaux de toutes les recettes. Seul le solde
  // des lots peut servir de complément, après les réservations.
  E.fillPlan=(S,f)=>{
    const sim={...S,lots:S.lots.map(l=>({...l})),moves:[]},rows=[],fills=f.parts.map(()=>[]);
    const plans=f.per.map((n,k)=>{
      const actual={};
      for(const [id,v] of Object.entries(n.ing)){
        const measured=f.actual?.[id];
        const qty=measured!=null&&v>0?f.splits?.[id]?.[k]??measured*v/f.n.ing[id]:v;
        actual[id]=qty;
        const ing=E.ing(S,id);
        if(!ing||ing.ind||ing.untracked||!(qty>0))continue;
        const use=E.consume(sim,id,qty);
        if(use.short>1e-9)rows.push({id,k,qty,primary:qty-use.short,primaryCost:use.unknown?null:use.cost,left:use.short,chosen:[],options:[]});
      }
      return actual;
    });
    if(!rows.length)return {rows,fills,plans,stale:!!f.fills?.length};
    const reserved=E.activeProjects(S).filter(p=>E.RESERVING.includes(p.status)).map(p=>({...p,
      items:p.items.filter(it=>!f.parts.some(x=>x.projectId===p.id&&x.itemId===it.id))}));
    for(const n of Object.values(E.simulate(sim,reserved).per)){
      for(const t of n.taken)if(t.lotId){
        const l=sim.lots.find(x=>x.id===t.lotId);if(l)l.qty=Math.max(0,l.qty-t.qty);
      }
    }
    const candidates=row=>{
      const list=[];
      for(const r of E.familyRefs(S,E.ing(S,E.baseId(S,row.id)))){
        const to=E.productKey(r.id);
        if(row.id===to||row.id===r.ingId)continue;
        const available=E.stock(sim,to),qty=Math.min(row.left,available);
        if(!(qty>1e-9))continue;
        const tmp={...sim,lots:E.orderLots(sim,to).map(l=>({...l})),moves:[]};
        const c=E.consume(tmp,to,qty);
        const lots=c.taken.map(t=>({...t,dlc:sim.lots.find(l=>l.id===t.lotId)?.dlc||''}));
        const cost=c.unknown?null:c.cost;
        const token=JSON.stringify([row.k,row.id,row.qty,row.primary,to,r.name,r.brand,r.store,qty,cost,lots]);
        list.push({to,qty,cost,lots,token,available,from:row.id,k:row.k});
      }
      return list;
    };
    for(const pick of f.fills||[]){
      const row=rows.find(x=>x.id===pick.from&&x.k===pick.k);
      const option=row&&candidates(row).find(x=>x.token===pick.token);
      if(!option)return {rows,fills,plans,stale:true};
      E.consume(sim,option.to,option.qty);
      row.left=Math.max(0,row.left-option.qty);row.chosen.push(option);fills[row.k].push(option);
    }
    for(const row of rows)if(row.left>1e-9)row.options=candidates(row);
    return {rows,fills,plans,stale:false};
  };
  function withFills(S,n,actual,picks){
    if(!picks?.length)return;
    const free=new Map(S.lots.map(l=>[l.id,l.qty]));
    n.fills=[];
    for(const pick of picks){
      const {from,to,qty,lots}=pick,r=E.pinned(S,to);
      if(!(from in n.ing)||!r||from===to||from===r.ingId||!Number.isFinite(qty)||qty<=0||
        !E.familyRefs(S,E.ing(S,E.baseId(S,from))).some(x=>x.id===r.id))throw Error('Complément incompatible.');
      const left=(actual[from]??n.ing[from])-qty;
      if(left< -1e-9)throw Error('Complément trop important.');
      actual[from]=Math.max(0,left);
      let sum=0;
      for(const t of lots){
        const l=S.lots.find(x=>x.id===t.lotId);
        if(!l||l.refId!==r.id||l.ingId!==r.ingId||!E.usable(l)||!Number.isFinite(t.qty)||t.qty<=0||free.get(l.id)+1e-9<t.qty)
          throw Error('Lot du complément modifié. Revois les pesées.');
        free.set(l.id,free.get(l.id)-t.qty);sum+=t.qty;
      }
      if(Math.abs(sum-qty)>1e-9)throw Error('Quantité du complément invalide.');
      n.fills.push({from,to,qty,lots});
    }
  }
  function withDoses(S,n,opt){
    const actual={...opt.actual}; n.doses={};
    withFills(S,n,actual,opt.fills);
    for(const id in n.ing)if(E.ing(S,id)?.ind&&n.ing[id]===0){
      const d=opt.doses?.[id];
      if(d!=null){const v=E.dose(S,id,d);n.doses[id]=v;actual[id]=v.qty;}
      else if(!actual[id]){n.doses[id]={drops:null};if(!E.orderLots(S,id).length)throw Error('Colorant absent ou périmé · '+E.ing(S,id).name);}
    }
    return actual;
  }
  E.expand = (S, recipeId, factor, out, opt = {}, stack = []) => {
    out = out || { ing: {}, preps: {}, errors: [] };
    if (stack.includes(recipeId)) { out.errors.push('Cycle détecté : ' + stack.concat(recipeId).map(i => (E.rec(S, i) || {}).name).join(' → ')); return out; }
    const r = E.rec(S, recipeId); if (!r) { out.errors.push('Recette introuvable'); return out; }
    for (const ln of r.lines) {
      if(E.isCarry(r,ln))continue;
      if(ln.unk && !(ln.qty>0))out.errors.push('Quantité à préciser dans '+r.name+' · '+(ln.label||E.ing(S,ln.id)?.name||ln.id));
      const q = ln.qty * factor;
      if (ln.type === 'r') {
        const sub = E.rec(S, ln.id); if (!sub) { out.errors.push('Sous-recette introuvable'); continue; }
        let need = q;
        if (opt.prepAvail && opt.prepAvail[ln.id] > 0) {
          const t = Math.min(opt.prepAvail[ln.id], need); opt.prepAvail[ln.id] -= t; need -= t;
          out.preps[ln.id] = (out.preps[ln.id] || 0) + t;
        }
        if (need > 1e-9) {
          const ey = E.effYield(sub);
          if (!(ey > 0)) { out.errors.push('Rendement manquant : ' + sub.name); continue; }
          E.expand(S, ln.id, need / ey, out, opt, stack.concat(recipeId));
        }
       } else {
        const key=E.lineKey(ln),ref=ln.refId&&E.ref(S,ln.refId);
        if(ln.refId&&(!ref||ref.archived||ref.ingId!==ln.id||ref.unit!==E.ing(S,ln.id)?.unit)){
          out.errors.push('Produit à sélectionner de nouveau dans '+r.name);continue;
        }
        out.ing[key]=(out.ing[key]||0)+q;
      }
    }
    if(!stack.length)out.ing=Object.fromEntries(Object.entries(out.ing).sort(([a],[b])=>Number(!!E.pinned(S,b))-Number(!!E.pinned(S,a))));
    return stack.length || opt.raw ? out : E.colorize(S,out);
  };
  E.wouldCycle = (S, recipeId, subId) => { if (recipeId === subId) return true; const s = E.rec(S, subId); return !!s && s.lines.some(l => l.type === 'r' && E.wouldCycle(S, recipeId, l.id)); };
  E.costOf = (S, ingMap) => {
    let total = 0; const missing = [], rows = [];
    for (const id in ingMap) {
      let up = E.ingUnitPrice(S, id); const q = ingMap[id];
      if (up == null && E.untracked(S, id)) up = 0; // eau du robinet : non suivie, coût négligé par choix explicite
      if (up == null) missing.push(id); else total += up * q;
      rows.push({ id, qty: q, cost: up == null ? null : up * q });
    }
    return { total, missing, rows };
  };
  E.prepUnitCost = (S, recipeId) => { // coût estimé /g d'une préparation
    const r = E.rec(S, recipeId); const ex=E.expand(S,recipeId,1); if(ex.errors.length)return null; const c=E.costOf(S,ex.ing);
    return E.effYield(r) > 0 && !c.missing.length ? c.total / E.effYield(r) : null;
  };
  E.recipeCost = (S, recipeId, factor = 1) => {
    const ex = E.expand(S, recipeId, factor); const c = E.costOf(S, ex.ing); c.errors = ex.errors; return c;
  };
  E.knownRecipeCost=(S,id,factor=1)=>{
    const c=E.recipeCost(S,id,factor);
    return c.errors.length||c.missing.length?null:E.r2(c.total);
  };
  E.yieldStats = r => { const h = (r && r.yieldHist) || []; if (!h.length) return null; const pct = h.map(x => x.real / x.theo).filter(Number.isFinite); return { n: pct.length, avg: pct.reduce((a, b) => a + b, 0) / pct.length }; };

  /* ---- préparations fabriquées (frigo / congélateur) ---- */
  E.prepAvail = (S, today = E.today()) => {
    const m = {}; for (const p of S.preps) if (E.usable(p, today)) m[p.recipeId] = (m[p.recipeId] || 0) + p.qty; return m;
  };
  E.consumePrep = (S, recipeId, qty, meta = {}) => {
    let rest = qty, cost = 0, unknown = false; const taken = [], today = meta.today || E.today();
    const ls = S.preps.filter(p => p.recipeId === recipeId && E.usable(p, today)).sort((a, b) => (a.dlc || '9').localeCompare(b.dlc || '9'));
    for (const p of ls) { if (rest <= 1e-9) break; const t = Math.min(p.qty, rest); if (Number.isFinite(p.unitCost)) cost += t * p.unitCost; else unknown = true; taken.push({ prepId: p.id, recipeId, qty: t }); p.qty -= t; rest -= t; }
    if (qty - rest > 0) E.move(S, { type: meta.type || 'conso prépa', recipeId, qty: -(qty - rest), taken, cost, unknown, projectId: meta.projectId || '', prodId: meta.prodId || '' });
    return { cost, short: rest > 1e-9 ? rest : 0, taken, unknown };
  };
  E.prepCostInStock = (S, id, at = E.today(), qty = Infinity) => {
    let count = 0, total = 0;
    for (const l of S.preps.filter(l => l.recipeId === id && E.usable(l, at)).sort((a, b) => (a.dlc || '9').localeCompare(b.dlc || '9'))) {
      if (count >= qty) break;
      if (!Number.isFinite(l.unitCost)) return null;
      const used = Math.min(l.qty, qty - count); total += l.unitCost * used; count += used;
    }
    return count ? total / count : null;
  };

  /* ---- projets, dates, besoins, réservations ---- */
  E.ACTIVE = ['prévu', 'réservé', 'en cours'];
  E.RESERVING = ['réservé', 'en cours'];
  E.prodDate = p => p.prodDate || p.date;                       // date de fabrication du projet
  E.itemDate = (p, it) => (it && it.date) || E.prodDate(p);      // date réelle de la préparation
  /* remplacements propres à un projet (p.subs) : { from, to:[{ id, per }] } ; per = quantité du remplaçant pour 1 unité de l'ingrédient d'origine.
     Un remplaçant à per 0 (colorant « quelques gouttes ») doit être présent mais n'est pas déduit. */
  E.applySubs = (S, p, n) => {
    const rules=(p && p.subs)||[];
    const apply=s=>{
      if (!Object.prototype.hasOwnProperty.call(n.ing, s.from)) return;
      const v = n.ing[s.from]; delete n.ing[s.from];
      for (const t of s.to || []) n.ing[t.id] = (n.ing[t.id] || 0) + v * (+t.per || 0);
      (n.subbed ||= []).push(s);
    };
    if(!rules.length)return E.colorize(S,n);
    const generated=new Set(E.colorize(S,{ing:{...n.ing}}).tints?.flatMap(t=>[t.white,t.color])||[]);
    rules.filter(s=>!generated.has(s.from)).forEach(apply);
    E.colorize(S,n);
    rules.filter(s=>generated.has(s.from)).forEach(apply);
    if(n.tints)n.tints=n.tints.filter(t=>t.white in n.ing&&t.color in n.ing);
    return n;
  };
  E.itemNeeds = (S, p, it, opt = {}, factor = it.factor) => E.applySubs(S, p, E.expand(S, it.recipeId, factor, null, {...opt,raw:true}));
  E.projectNeeds = (S, p, opt = {}) => {
    const out = { ing: {}, preps: {}, errors: [] };
    for (const it of p.items) if (!it.done) { const n = E.itemNeeds(S, p, it, opt); for (const k in n.ing) out.ing[k] = (out.ing[k] || 0) + n.ing[k]; for (const k in n.preps) out.preps[k] = (out.preps[k] || 0) + n.preps[k]; out.errors.push(...n.errors); }
    for (const x of p.extras || []) if (!x.done) out.ing[x.ingId] = (out.ing[x.ingId] || 0) + x.qty;
    return out;
  };
  E.aggregateNeeds=(S,needs)=>{
    const out={...needs};
    for(const [id,v] of Object.entries(needs)){const r=E.pinned(S,id);if(r)out[r.ingId]=(out[r.ingId]||0)+v;}
    return out;
  };
  E.reservations=(S,exceptId)=>E.aggregateNeeds(S,E.simulate(S,E.activeProjects(S).filter(p=>E.RESERVING.includes(p.status)&&p.id!==exceptId)).ing);
  E.reserved=(S,ingId,exceptId)=>E.reservations(S,exceptId)[ingId]||0;
  E.activeProjects = S => S.projects.filter(p => E.ACTIVE.includes(p.status)).sort((a, b) => a.date.localeCompare(b.date));
  /* simulation commune aux besoins, aux courses et aux coûts : préparation par préparation, à sa date réelle */
  E.simulate = (S, projects) => {
    const T = E.today(), ing = {}, per = {}, shortage = {}, first = {}, list = [];
    for (const p of projects) {
      per[p.id] = { ing: {}, preps: {}, prepCost: 0, prepUnknown: [], errors: [], taken: [] };
      for (const it of p.items) if (!it.done) list.push({ p, it, d: E.itemDate(p, it) > T ? E.itemDate(p, it) : T });
      for (const x of p.extras || []) if (!x.done) list.push({ p, x, d: E.prodDate(p) > T ? E.prodDate(p) : T });
    }
    list.sort((a, b) => a.d.localeCompare(b.d) || a.p.date.localeCompare(b.p.date));
    const sim = Object.assign({}, S, { moves: [], lots: S.lots.map(l => Object.assign({}, l)), preps: S.preps.map(l => Object.assign({}, l)) });
    let last = T;
    for (const e of list) {
      last = e.d; const n = e.x ? { ing: { [e.x.ingId]: e.x.qty }, preps: {}, errors: [] } : E.itemNeeds(sim, e.p, e.it, { prepAvail: E.prepAvail(sim, e.d) });
      const P = per[e.p.id]; if(e.it) (P.byItem ||= {})[e.it.id]=n; P.errors.push(...n.errors);
      for (const [k, v] of Object.entries(n.preps)) { const c = E.consumePrep(sim, k, v, { today: e.d }); P.taken.push(...c.taken); P.preps[k] = (P.preps[k] || 0) + v; P.prepCost += c.cost; if (c.unknown && !P.prepUnknown.includes(k)) P.prepUnknown.push(k); }
      for (const [k, v] of Object.entries(n.ing)) {
        ing[k] = (ing[k] || 0) + v; P.ing[k] = (P.ing[k] || 0) + v; if (!first[k]) first[k] = e.d;
        if(E.ing(S,k)?.ind&&!E.stock(sim,k,e.d))shortage[k]=1;
        const use=E.consume(sim,k,v,{today:e.d}); P.taken.push(...use.taken); shortage[k]=(shortage[k]||0)+use.short;
      }
    }
    const remaining = Object.fromEntries(Object.keys(ing).map(k => [k, E.stock(sim, k, last)]));
    return { ing, per, shortage, remaining, first };
  };
  /* besoins simulés préparation par préparation, à la date où chacune sera faite (lots datés et dates limites respectés) */
  E.buyList = S => {
    const rows=E.shopping(S);
    for(const [id,x] of Object.entries(S.shop||{})){
      if(!x?.manual || !E.ing(S,id) || rows.some(r=>(r.ingId===id || (x.refId&&r.ref?.id===x.refId)) && r.missing>0))continue;
      const ref=E.ref(S,x.refId)||E.favRef(S,id),price=E.lastPrice(ref);
      const add={ingId:id,ref,manual:true,stock:E.stock(S,id),missing:ref?.size||1,packs:1,spend:price?(price.normalPrice??price.price):null};
      const found=rows.find(r=>r.ingId===id);
      if(found)Object.assign(found,add);else rows.push(add);
    }
    return rows;
  };
  E.allNeeds = (S, projects) => E.simulate(S, projects || E.activeProjects(S));
  E.shopping = (S, projects) => {
    const { ing, per, shortage, remaining, first } = E.allNeeds(S, projects), rows = [];
    for (const id in ing) {
      if (E.untracked(S, id)) continue;
      const ind = !!(E.ing(S, id) || {}).ind, stock = E.stock(S, id), need = ind ? 0 : ing[id], missing = ind ? (shortage[id] ? 1 : 0) : shortage[id] || 0, ref = E.favRef(S, id);
      let packs = 0, spend = 0, after = remaining[id];
      if (missing > 1e-9) {
        if (ref && ref.size > 0) { packs = Math.ceil(missing / ref.size - 1e-9); const lp = E.lastPrice(ref); spend = lp ? packs * (lp.normalPrice ?? lp.price) : null; after = remaining[id] + packs * ref.size - missing; }
        else { spend = null; after = null; }
      }
      rows.push({ ingId: id, need, ind, stock, covered: need - missing, missing, ref, packs, spend, after, date: first[id], by: Object.keys(per).filter(pid => id in per[pid].ing) });
    }
    rows.sort((a, b) => (b.missing > 0) - (a.missing > 0) || (E.ing(S, a.ingId).name).localeCompare(E.ing(S, b.ingId).name));
    return rows;
  };
  /* coût d’un projet : mêmes disponibilités que les courses (dates des préparations, projets précédents) + coût réel des préparations déjà fabriquées */
  E.projectCost = (S, p) => {
    const active = E.activeProjects(S), sim = E.simulate(S, active.some(x => x.id === p.id) ? active : [p]), P = sim.per[p.id];
    const ingMap = Object.assign({}, P.ing); for (const x of p.extras || []) if (x.done) ingMap[x.ingId] = (ingMap[x.ingId] || 0) + x.qty;
    const ingC = E.costOf(S, ingMap);
    const prods = (S.productions || []).filter(x => x.projectId === p.id);
    const real = prods.reduce((a, x) => a + (x.cost || 0), 0), realFinal = prods.every(x => x.costKnown !== false && x.status !== 'à régulariser');
    const doneCost = p.items.filter(it => it.done).reduce((a, it) => a + ((prods.find(x => x.id === it.prodId) || {}).cost || 0), 0);
    const doneKnown = p.items.filter(it => it.done).every(it => { const x = prods.find(y => y.id === it.prodId); return x && x.costKnown !== false; });
    const supplies = (p.supplies || []).reduce((a, s) => a + (s.qty || 1) * (s.cost || 0), 0);
    const food = ingC.total + P.prepCost + doneCost, known = !ingC.missing.length && !P.prepUnknown.length && !P.errors.length && doneKnown;
    return { food, supplies, total: food + supplies, known, missing: ingC.missing, missingPreps: P.prepUnknown, rows: ingC.rows, preps: P.preps, prepCost: P.prepCost, doneCost, real, realFinal, errors: P.errors };
  };
  /* dépense immédiate = ce qu'il faut acheter pour CE projet compte tenu du stock et des projets avant lui ; null si un prix manque */
  E.projectSpend = (S, p) => {
    const active = E.activeProjects(S), i = active.findIndex(x => x.id === p.id), before = i < 0 ? active.filter(x => x.date < p.date) : active.slice(0, i);
    const withP = E.shopping(S, before.concat([p])), without = E.shopping(S, before);
    if (withP.some(r => r.missing > 0 && r.spend == null)) return null;
    const sum = rows => rows.reduce((a, r) => a + (r.spend || 0), 0);
    return Math.max(0, sum(withP) - sum(without));
  };

  /* ---- production : contrôle, fabrication stricte ou provisoire, régularisation ---- */
  E.checkBatch = (S, n, actual = {}) => {
    const short = [], unknown = [], invalid = [], prep = [], prepUnknown = [];
    const allocated=new Map();
    for (const [id, v] of Object.entries(n.ing)) {
      const need = actual[id] ?? v;
      if (!Number.isFinite(need) || need < 0) { invalid.push(id); continue; }
      if (E.untracked(S, id)) continue;
      if(!need && E.ing(S,id)?.ind && !E.stock(S,id))short.push({ingId:id,need:1,avail:0,missing:1});
      let left = need;
      for (const lot of E.orderLots(S, id)) { if (left <= 1e-9) break; const free=lot.qty-(allocated.get(lot.id)||0);if(free<=1e-9)continue;
        if(!Number.isFinite(lot.unitCost)&&!unknown.includes(id))unknown.push(id);
        const used=Math.min(free,left);allocated.set(lot.id,(allocated.get(lot.id)||0)+used);left-=used; }
      if (left > 1e-9) short.push({ ingId: id, need, avail: need - left, missing: left });
    }
    for(const pick of n.fills||[])for(const t of pick.lots){
      const l=S.lots.find(x=>x.id===t.lotId),used=(allocated.get(t.lotId)||0)+t.qty;
      if(!l||used>l.qty+1e-9)invalid.push(pick.to);
      else if(!Number.isFinite(l.unitCost)&&!unknown.includes(pick.to))unknown.push(pick.to);
      allocated.set(t.lotId,used);
    }
    const av = E.prepAvail(S);
    for (const [id, v] of Object.entries(n.preps)) { if (v > (av[id] || 0) + 1e-9) prep.push({ recipeId: id, missing: v - (av[id] || 0) }); else if (E.prepCostInStock(S, id, E.today(), v) == null) prepUnknown.push(id); }
    return { ok: !n.errors.length && !short.length && !unknown.length && !invalid.length && !prep.length && !prepUnknown.length, errors: n.errors, short, unknown, invalid, prep, prepUnknown };
  };
  E.validateBatch = (S, n, actual = {}) => {
    const c = E.checkBatch(S, n, actual), nm = id => (E.ing(S, id) || {}).name || id;
    if (c.errors.length) throw Error(c.errors.join(' · '));
    if (c.invalid.length) throw Error('Pesée invalide · ' + c.invalid.map(nm).join(', '));
    if (c.short.length) throw Object.assign(Error('Stock insuffisant · ' + c.short.map(s => nm(s.ingId)).join(', ')), { check: c });
    if (c.prep.length || c.prepUnknown.length) throw Object.assign(Error('Vérifie le stock et le coût de la préparation'), { check: c });
    if (c.unknown.length) throw Object.assign(Error('Prix du lot à compléter · ' + c.unknown.map(nm).join(', ')), { check: c });
    return c;
  };
  /* déduit une fois ; en mode provisoire, déduit seulement le disponible et garde le manque « à régulariser » */
  function runBatch(S, n, actual, prod) {
    for (const rid in n.preps) { const c = E.consumePrep(S, rid, n.preps[rid], { projectId: prod.projectId, prodId: prod.id }); prod.taken.push(...c.taken); if (c.short) prod.pending.push({ kind: 'prep', id: rid, qty: c.short }); }
    prod.doses=n.doses;
    for (const id in n.ing) {
      if(n.doses[id]?.drops===null){
        const l=E.orderLots(S,id)[0],a=E.lotAlg(S,l);
        prod.taken.push({ingId:id,lotId:l.id,refId:l.refId,lotNo:l.lotNo,qty:0,qs:true,alg:a.alg,algDoc:a.doc});
        continue;
      }
      const c = E.consume(S, id, actual[id] ?? n.ing[id], { projectId: prod.projectId, prodId: prod.id, note: prod.label }); prod.taken.push(...c.taken); if (c.short) prod.pending.push({ kind: 'ing', id, qty: c.short }); }
    if(n.fills?.length){
      prod.fills=n.fills.map(({from,to,qty})=>({from,to,qty}));
      for(const x of n.fills)for(const t of x.lots){
        const l=S.lots.find(v=>v.id===t.lotId);
        const c=E.consume({...S,lots:[l]},x.to,t.qty,{prodId:prod.id,projectId:prod.projectId,note:'Complément · '+prod.label});
        if(c.short)throw Error('Stock du complément insuffisant.');
        prod.taken.push(...c.taken);
      }
    }
    E.refreshProd(S, prod);
  }
  E.completeDose=(S,p,id,drops)=>{
    const t=p.taken.find(t=>t.ingId===id&&t.qs);
    if(!t||p.doses?.[id]?.drops!==null)throw Error('Dose déjà enregistrée.');
    const lot=S.lots.find(l=>l.id===t.lotId);
    if(!lot)throw Error('Lot initial introuvable.');
    const single={...S,lots:[lot]},v=E.dose(single,id,drops);
    E.consume(single,id,v.qty,{type:'régularisation',prodId:p.id,projectId:p.projectId});
    t.qty=v.qty;delete t.qs;p.doses[id]=v;
    (p.regs||=[]).push({date:E.today(),mode:'Gouttes précisées',note:E.ing(S,id).name+' · '+drops+' gouttes'});
    E.refreshProd(S,p);
  };
  E.prodCost = (S, prod) => {
    let cost = 0, known = true;
    for (const t of prod.taken) {
      if (t.lotId) { const l = S.lots.find(x => x.id === t.lotId); if (!l || !Number.isFinite(l.unitCost)) known = false; else cost += t.qty * l.unitCost; }
      else if (t.prepId) { const p = S.preps.find(x => x.id === t.prepId); if (!p || !Number.isFinite(p.unitCost)) known = false; else cost += t.qty * p.unitCost; }
    }
    return { cost, known: known && !prod.pending.length && !prod.taken.some(t=>t.qs) };
  };
  /* recalcul sans aucune déduction : coût, statut, coût unitaire de la préparation produite, puis fabrications dépendantes */
  E.dependents = (S, prod) => prod.prepId ? S.productions.filter(x => x.id !== prod.id && (x.taken || []).some(t => t.prepId === prod.prepId)) : [];
  E.refreshProd = (S, prod, seen = new Set()) => {
    if (seen.has(prod.id)) return prod; seen.add(prod.id);
    const c = E.prodCost(S, prod); prod.cost = c.cost; prod.costKnown = c.known;
    prod.status = prod.pending.length || !c.known ? 'à régulariser' : (prod.wasPending ? 'régularisée' : 'validée');
    if (prod.status === 'à régulariser') prod.wasPending = true;
    if (prod.prepId) { const pp = S.preps.find(x => x.id === prod.prepId); if (pp) pp.unitCost = c.known && pp.init > 0 ? c.cost / pp.init : null; }
    for (const d of E.dependents(S, prod)) E.refreshProd(S, d, seen);
    return prod;
  };
  E.produceItem = (S, projectId, itemId, opt = {}) => {
    const p = E.proj(S, projectId); const it = p.items.find(i => i.id === itemId);
    if (!it) throw new Error('Élément introuvable');
    if (it.done) throw new Error('Préparation déjà validée : aucune nouvelle déduction.');
    if (p.status === 'annulé') throw new Error('Projet annulé');
    const n = E.itemNeeds(S, p, it, { prepAvail: E.prepAvail(S) }), actual = withDoses(S,n,opt);
    if (opt.provisional) { const c = E.checkBatch(S, n, actual); if (c.errors.length || c.invalid.length) E.validateBatch(S, n, actual); } else E.validateBatch(S, n, actual);
    const prod = { id: E.uid('pr'), date: E.today(), projectId, itemId, recipeId: it.recipeId, factor: it.factor, label: (E.rec(S, it.recipeId) || {}).name || '', taken: [], pending: [], regs: [], provisional: !!opt.provisional, cost: 0, costKnown: true, status: 'validée' };
    runBatch(S, n, actual, prod);
    it.done = true; it.prodId = prod.id;
    if (p.status === 'prévu' || p.status === 'réservé') p.status = 'en cours';
    S.productions.push(prod); return prod;
  };
  /* fabriquer une préparation de base en lot (ex. 1 200 g de crème) -> stock préparation, rendement constaté mémorisé */
  E.produceBase = (S, recipeId, factor, opt = {}) => {
    const r = E.rec(S, recipeId), n = E.expand(S, recipeId, factor, null, {}), actual = withDoses(S,n,opt);
    if (opt.provisional) { const c = E.checkBatch(S, n, actual); if (c.errors.length || c.invalid.length) E.validateBatch(S, n, actual); } else E.validateBatch(S, n, actual);
    const qty = opt.produced != null ? opt.produced : E.effYield(r) * factor;
    if (!(qty > 0)) throw Error('Indique le poids produit');
    const prod = { id: E.uid('pr'), date: E.today(), projectId: '', recipeId, factor, label: r.name, taken: [], pending: [], regs: [], provisional: !!opt.provisional, cost: 0, costKnown: true, status: 'validée' };
    const prep = { id: E.uid('pp'), recipeId, qty, init: qty, unitCost: null, date: E.today(), dlc: opt.dlc || '', loc: opt.loc || 'Réfrigérateur', prodId: prod.id };
    S.preps.push(prep); prod.prepId = prep.id;
    runBatch(S, n, actual, prod);
    r.yieldHist = (r.yieldHist || []).concat([{ date: E.today(), theo: E.batchYield(r) * factor, real: qty }]).slice(-20);
    S.productions.push(prod); return prep;
  };
  /* fabrication hors projet (produit fini) */
  E.produceFree = (S, recipeId, factor, opt = {}) => {
    const r = E.rec(S, recipeId), n = E.expand(S, recipeId, factor, null, { prepAvail: E.prepAvail(S) }), actual = withDoses(S,n,opt);
    if (opt.provisional) { const c = E.checkBatch(S, n, actual); if (c.errors.length || c.invalid.length) E.validateBatch(S, n, actual); } else E.validateBatch(S, n, actual);
    const prod = { id: E.uid('pr'), date: E.today(), projectId: '', recipeId, factor, label: r.name, taken: [], pending: [], regs: [], provisional: !!opt.provisional, cost: 0, costKnown: true, status: 'validée' };
    runBatch(S, n, actual, prod); S.productions.push(prod); return prod;
  };
  /* régularisation : déduire le manque maintenant (une seule fois) ou constater qu'il n'a pas été utilisé */
  E.regularize = (S, prodId, idx, mode, note = '') => {
    const prod = S.productions.find(x => x.id === prodId); if (!prod) throw Error('Fabrication introuvable');
    const pend = prod.pending[idx]; if (!pend) throw Error('Rien à régulariser');
    if (mode === 'consume') {
      const c = pend.kind === 'prep' ? E.consumePrep(S, pend.id, pend.qty, { prodId, projectId: prod.projectId, type: 'régularisation' }) : E.consume(S, pend.id, pend.qty, { prodId, projectId: prod.projectId, type: 'régularisation' });
      const used = pend.qty - c.short; if (!(used > 1e-9)) throw Error('Toujours pas de stock disponible : enregistre d’abord l’achat ou corrige le stock.');
      prod.taken.push(...c.taken); prod.regs.push({ date: E.today(), at: new Date().toISOString(), kind: pend.kind, id: pend.id, qty: used, mode: 'déduit', note });
      pend.qty = c.short;
    } else {
      prod.regs.push({ date: E.today(), at: new Date().toISOString(), kind: pend.kind, id: pend.id, qty: pend.qty, mode: 'non utilisé', note }); pend.qty = 0;
    }
    prod.pending = prod.pending.filter(x => x.qty > 1e-9);
    return E.refreshProd(S, prod);
  };
  E.setLotCost = (S, lotId, unitCost) => {
    const l = S.lots.find(x => x.id === lotId); if (!l || !(unitCost >= 0)) throw Error('Coût invalide');
    l.unitCost = unitCost; E.move(S, { type: 'correction coût', ingId: l.ingId, qty: 0, lotId, note: 'coût du lot renseigné' });
    const seen = new Set(); for (const p of S.productions) if (p.taken && p.taken.some(t => t.lotId === lotId)) E.refreshProd(S, p, seen);
  };
  E.closeProject = (S, p) => {
    if (p.status === 'terminé') return;
    const c = E.projectCost(S, p);
    p.frozen = { date: E.today(), real: c.real, realFinal: c.realFinal, supplies: c.supplies, estimate: c.total };
    p.status = 'terminé'; // aucune déduction supplémentaire
  };
  E.cancelProject = (S, p) => { p.status = 'annulé'; }; // réservations libérées (calcul dynamique), productions conservées

  /* ---- allergènes : par référence commerciale si renseignés, sinon par ingrédient ---- */
  E.ingAlg = (S, ingId) => {
    const i = E.ing(S, ingId) || {}, r = E.favRef(S, ingId);
    if (r && r.alg) return { alg: r.alg, doc: !!r.algDoc, refId: r.id };
    return { alg: i.alg || {}, doc: !!i.algDoc };
  };
  E.allergensOf = (S, ingIds) => {
    const res = {}, unknown = [];
    for (const id of ingIds) {
      if (!E.ing(S, id)) continue; const a = E.ingAlg(S, id);
      if (!a.doc) unknown.push(id);
      for (const k in a.alg) { const v = a.alg[k]; if (v === 'P' || !res[k]) res[k] = v; }
    }
    return { res, unknown };
  };
  E.recipeAllergens = (S, recipeId) => {
    const n=E.expand(S,recipeId,1),a=E.allergensOf(S,Object.keys(n.ing));
    if(n.errors.length)a.unknown.push('recette');
    return a;
  };
  E.projectAllergens = (S, p) => {
    const ids = new Set(); for (const it of p.items) Object.keys(E.itemNeeds(S, p, it, {}, 1).ing).forEach(x => ids.add(x));
    (p.extras || []).forEach(x => ids.add(x.ingId));
    // Par précaution, cumuler recette, lots prévus et fabrications déjà effectuées.
    const a=E.allergensOf(S,[...ids]), active=E.activeProjects(S);
    const plan=E.simulate(S,active.some(x=>x.id===p.id)?active:[p]).per[p.id];
    const merge=prod=>{
      const b=E.prodAllergens(S,prod);
      for(const [k,v] of Object.entries(b.res))if(v==='P'||!a.res[k])a.res[k]=v;
      if(b.unknown.length)a.unknown.push([...ids][0]||'lot');
    };
    if(plan.taken.length)merge({id:'project-preview',taken:plan.taken});
    if(plan.errors.length)a.unknown.push([...ids][0]||'recette');
    for(const it of p.items.filter(i=>i.done)){
      const prod=S.productions.find(x=>x.id===it.prodId);
      if(prod)merge(prod);else a.unknown.push([...ids][0]||'fabrication');
    }
    return a;
  };
  E.checkFree = (S, p, key) => { // ne garantit jamais l'absence
    const a = E.projectAllergens(S, p), present = [], traces = [];
    const ids = new Set(); for (const it of p.items) Object.keys(E.itemNeeds(S, p, it, {}, 1).ing).forEach(x => ids.add(x)); (p.extras || []).forEach(x => ids.add(x.ingId));
    for (const id of ids) { const v = E.ingAlg(S, id).alg[key]; if (v === 'P') present.push(id); else if (v === 'T') traces.push(id); }
    if(a.res[key]==='P'&&!present.length)present.push('lot');
    if(a.res[key]==='T'&&!traces.length)traces.push('lot');
    return { present, traces, unknown: a.unknown, ok: !present.length && !traces.length && !a.unknown.length };
  };
  /* allergènes réellement consommés : lots utilisés (instantané pris à la consommation), préparations résolues récursivement */
  E.prodAllergens = (S, prod, seen = new Set()) => {
    const res = {}, unknown = [], add = (a, lab, doc, why) => { for (const k in a || {}) if (a[k] === 'P' || !res[k]) res[k] = a[k]; if (!doc) unknown.push({ label: lab, reason: why || 'allergènes non vérifiés' }); };
    if (seen.has(prod.id)) return { res, unknown: [{ label: prod.label || '', reason: 'boucle de préparations' }] }; seen.add(prod.id);
    if(!prod.taken?.length || prod.pending?.length || prod.status==='à régulariser')unknown.push({label:prod.label||'Lot',reason:'fabrication incomplète'});
    for (const t of prod.taken || []) {
      if (t.lotId || (t.ingId && !t.prepId)) {
        const lab = (E.ing(S, t.ingId) || {}).name || t.ingId;
        if (t.alg) add(t.alg, lab, t.algDoc);
        else { const l = S.lots.find(x => x.id === t.lotId); const a = l ? E.lotAlg(S, l) : E.ingAlg(S, t.ingId); add(a.alg, lab, a.doc, a.doc ? '' : 'allergènes non vérifiés'); if (a.doc) unknown.push({ label: lab, reason: 'données actuelles (instantané absent)' }); }
      } else if (t.prepId) {
        const pp = S.preps.find(x => x.id === t.prepId), lab = (E.rec(S, t.recipeId || (pp || {}).recipeId) || {}).name || 'Préparation';
        const src = pp && pp.prodId ? S.productions.find(x => x.id === pp.prodId) : null;
        if (src) { const sub = E.prodAllergens(S, src, new Set(seen)); for (const k in sub.res) if (sub.res[k] === 'P' || !res[k]) res[k] = sub.res[k]; unknown.push(...sub.unknown.map(u => Object.assign({}, u, { label: lab + ' › ' + u.label }))); }
        else { const r = E.recipeAllergens(S, t.recipeId || (pp || {}).recipeId); for (const k in r.res) if (r.res[k] === 'P' || !res[k]) res[k] = r.res[k]; unknown.push({ label: lab, reason: 'fabrication d’origine inconnue : estimation par la recette' }); }
      }
    }
    return { res, unknown };
  };
  /* ---- sauvegarde : contrôle de cohérence avant restauration ---- */
  E.checkBackup = raw => {
    const errs = [], warn = []; const st = raw && (raw.state || raw);
    if (!st || !Array.isArray(st.ings) || !Array.isArray(st.refs) || !Array.isArray(st.recipes)) return { ok: false, errs: ['Fichier non reconnu'], warn, need: [], have: [] };
    const have = Object.keys(raw.images || {}), need = Object.keys(st.imgs || {});
    const missing = need.filter(h => !have.includes(h));
    if (raw.manifest && raw.manifest.count != null && raw.manifest.count !== have.length) errs.push(`Photos annoncées ${raw.manifest.count}, présentes ${have.length}`);
    if (raw.manifest && raw.manifest.missing && raw.manifest.missing.length) warn.push(`${raw.manifest.missing.length} photo(s) déjà absente(s) lors de l’export`);
    if (missing.length) warn.push(`${missing.length} photo(s) référencée(s) mais non incluse(s)`);
    for (const h of have) if (typeof raw.images[h] !== 'string' || !/^data:image\//.test(raw.images[h])) errs.push('Photo illisible : ' + h);
    return { ok: !errs.length, errs, warn, need, have, missing };
  };

  /* ---- marché ---- */
  E.marketSum = totals => totals.some(t=>!t.costKnown)?null:totals.reduce((a,t)=>a+t.result,0);
  E.marketMade = i => Math.max(i.made ?? i.planned ?? 0, (i.sold || 0) + (i.lost || 0));
  E.marketTotals = (m, kmCost = 0) => {
    let ca = 0, cost = 0, costKnown = true;
    for (const it of m.items) { ca += (it.sold || 0) * it.price; if (it.unitCost == null) costKnown = false; else cost += E.marketMade(it) * it.unitCost; }
    const fees = (m.other || 0) + (m.fee || 0) + (m.km || 0) * kmCost;
    return { ca, cost, fees, margin: ca - cost, result: ca - cost - fees, costKnown, sold: m.items.reduce((a, i) => a + (i.sold || 0), 0), unsold: m.items.reduce((a, i) => a + Math.max(0, E.marketMade(i) - (i.sold || 0) - (i.lost || 0)), 0) };
  };

  /* ---- adaptation des quantités ---- */
  E.scale = {
    portions: (a, b) => b / a,
    round: (d1, d2, h1 = 1, h2 = h1) => (d2 / d1) ** 2 * (h2 / h1),
    rect: (l1, w1, l2, w2, h1 = 1, h2 = h1) => (l2 * w2) / (l1 * w1) * (h2 / h1),
    pieces: (a, b) => b / a
  };

  /* ---- prix de vente ---- */
  E.salePrice = ({ cost = 0, hours = 0, rate = 0, fixed = 0, markRate = 0, prop = 0, portions = 1 }) => {
    const base = cost + hours * rate + fixed, denom = 1 - markRate - prop;
    if (!(denom > 0)) return { impossible: true, base, reason: 'Taux de marque + charges proportionnelles ≥ 100 %' };
    const price = base / denom, charges = price * prop, margin = price - charges - base;
    return {
      base, price, charges, margin, markRate: price > 0 ? margin / price : null, marginRate: base > 0 ? margin / base : null,
      perPortion: portions > 0 ? price / portions : null, hourly: hours > 0 ? (hours * rate + margin) / hours : null,
      breakEven: prop < 1 ? base / (1 - prop) : null
    };
  };
  E.analyzePrice = ({ price, cost = 0, hours = 0, rate = 0, fixed = 0, prop = 0 }) => {
    const base = cost + hours * rate + fixed, charges = price * prop, margin = price - charges - base;
    return { base, price, margin, markRate: price > 0 ? margin / price : null, marginRate: base > 0 ? margin / base : null, hourly: hours > 0 ? (hours * rate + margin) / hours : null, loss: price < base + charges };
  };
  E.energy = (watts, hours, duty = 1, kwhPrice = 0) => { const kwh = watts / 1000 * hours * duty; return { kwh, cost: kwh * kwhPrice }; };

  /* ---- devis ---- */
  E.quoteTotals = q => {
    const ht = q.lines.reduce((a, l) => a + l.qty * l.unit, 0) + (q.delivery || 0) - (q.discount || 0);
    const vat = q.vat ? ht * q.vat : 0, ttc = ht + vat, dep = ttc * (q.depositRate || 0);
    return { ht, vat, ttc, deposit: dep, rest: ttc - (q.paid || 0) };
  };
  E.acceptQuote = q => { q.status = 'accepté'; q.snapshot = JSON.parse(JSON.stringify({ lines: q.lines, delivery: q.delivery, discount: q.discount, vat: q.vat, depositRate: q.depositRate })); q.locked = true; };
  E.reviseQuote = (S, q) => { const n = JSON.parse(JSON.stringify(q)); n.id = E.uid('q'); n.version = (q.version || 1) + 1; n.status = 'brouillon'; n.locked = false; delete n.snapshot; n.date = E.today(); S.quotes.push(n); return n; };

  /* ---- recherche approximative ---- */
  E.norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9% ]/g, ' ').replace(/\s+/g, ' ').trim();
  E.lev = (a, b) => { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; };
  E.match = (q, text) => {
    q = E.norm(q); const t = E.norm(text); if (!q) return 0; if (t.includes(q)) return 3 - (t.indexOf(q) > 0 ? 1 : 0);
    const ws = t.split(' '), qs = q.split(' ');
    let s = 0; for (const w of qs) { if (ws.some(x => x.startsWith(w))) s += 1; else if (w.length > 3 && ws.some(x => E.lev(w, x.slice(0, w.length + 1)) <= 1)) s += .6; }
    return s / qs.length >= .6 ? s / qs.length : 0;
  };
  E.findIng = (S, q) => S.ings.map(i => ({ i, s: Math.max(E.match(q, i.name), ...(i.syn || []).map(x => E.match(q, x))) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.i);

  return E;
})();
if (typeof module !== 'undefined') module.exports = E;
