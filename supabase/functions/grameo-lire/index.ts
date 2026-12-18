// Graméo — lecture de photos par Gemini (offre gratuite de Google).
// Réservé aux comptes connectés (vérification du jeton). La clé GEMINI_API_KEY reste côté serveur.
// Les consignes sont fixées ici : le client ne choisit que la tâche, pas le texte envoyé à l'IA.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ORIGINS = ["https://grameo.netlify.app", "http://localhost:8765"];
const MODELS = (Deno.env.get("GEMINI_MODELS") || "gemini-flash-latest,gemini-flash-lite-latest,gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",").map((s) => s.trim()).filter(Boolean);
const RULES = "Règles absolues : recopie uniquement ce qui est écrit ou clairement visible sur les images ; n'invente, ne complète et ne devine jamais une valeur ; mets null quand c'est absent ou illisible ; liste dans \"unsure\" les champs douteux. Réponds en français, en JSON strict, sans texte autour.";
const PROMPTS: Record<string, string> = {
  recipe: `Tu lis une ou plusieurs photos de pages d'un livre ou d'une fiche de boulangerie-pâtisserie (dans l'ordre).
Décide d'abord la nature du document :
- "recette" : il y a une liste d'ingrédients avec des quantités ;
- "methode" : c'est une méthode ou technique de travail sans liste d'ingrédients chiffrée (tourage, façonnage, pliage, pochage, tempérage, cuisson…) ;
- "autre" : ni l'un ni l'autre.
JSON : {"kind":"recette"|"methode"|"autre","name":string|null,
"yield":{"qty":number|null,"unit":"pièces"|"parts"|"personnes"|"g"|null,"text":string|null},
"ingredients":[{"name":string,"qty":number|null,"unit":"g"|"ml"|"pc"|null,"text":string,"group":string|null}],
"steps":[{"t":string,"min":number,"page":number,"box":[number,number,number,number]|null}],
"temp":string|null,"unsure":[string]}
Détails :
- name : le titre exact de la recette ou de la méthode tel qu'imprimé.
- yield : le rendement écrit (« pour 25 pièces » → qty 25, unit "pièces" ; « 8 personnes » → "personnes" ; « 6 à 8 parts » → qty 8, unit "parts", text "6 à 8 parts" ; « 1,2 kg de pâte » → qty 1200, unit "g"). Croissants, pains au chocolat, chouquettes, macarons, cookies, baguettes… se comptent en "pièces", jamais en parts. Si aucun rendement n'est écrit : qty null, unit null.
- ingredients : un par ligne de la liste, dans l'ordre. qty converti en unité de base : kg → g (1 kg = 1000 g), cl et l → ml, « 3 œufs » → qty 3, unit "pc". name garde les précisions utiles telles qu'écrites : type de farine (« Farine T55 », « Farine T45 »), pourcentage (« Crème liquide 35 % »), état (« Beurre doux », « Beurre de tourage »). text = la ligne exacte imprimée. group = le sous-titre de la liste s'il y en a un (« Détrempe », « Beurre de tourage », « Dorure »), sinon null. Une quantité en pourcentage du boulanger sans poids : qty null et recopie-la dans text.
- steps : les étapes dans l'ordre, reformulées au plus près du texte. min = durée indiquée en minutes (0 si aucune). page = index de la photo (0 = première). box = zone [x, y, largeur, hauteur] en fractions (0 à 1) de la photo ou du schéma qui illustre l'étape, sinon null.
- temp : température de cuisson écrite (« 180 °C »), sinon null.
${RULES}`,
  cover: `Tu lis la photo d'une couverture (ou d'une page de titre ou d'un dos) d'un livre de cuisine, de boulangerie ou de pâtisserie.
JSON : {"title":string|null,"subtitle":string|null,"author":string|null,"publisher":string|null,"year":string|null,"unsure":[string]}
title = titre principal tel qu'imprimé ; author = auteur(s) ou chef(s), séparés par « , » ; publisher = maison d'édition seulement si son nom ou son logo est lisible ; year = année seulement si elle est imprimée.
${RULES}`,
  product: `Analyse ces photos d'UN produit alimentaire en magasin (emballage, étiquette de prix, composition).
JSON : {"name":string|null,"brand":string|null,"size":number|null,"unit":"g"|"ml"|"pc"|null,"price":number|null,"kgShown":number|null,"store":string|null,"barcode":string|null,"promo":string|null,"composition":string|null,"allergens":[string],"traces":[string],"unsure":[string]}
size = poids ou volume net dans l'unité (1 kg => 1000, "g"). kgShown = prix au kg ou au litre affiché. allergens et traces : parmi gluten, crustaces, oeufs, poissons, arachides, soja, lait, fruits_coque, celeri, moutarde, sesame, sulfites, lupin, mollusques.
${RULES}`,
  ticket: `Lis ce ticket de caisse ou cette facture.
JSON : {"store":string|null,"date":"AAAA-MM-JJ"|null,"total":number|null,"lines":[{"label":string,"qty":number,"total":number,"discount":number|null}],"unsure":[string]}
total de ligne = montant payé après remise immédiate.
${RULES}`,
};

const CHAT_TOOLS = ["lire_donnees", "calculer_recette", "comparer_recettes", "proposer_action"];
const CHAT_BASE = {
  systemInstruction: { parts: [{ text: "Tu es l'assistant de Graméo, l'application de laboratoire de boulangerie-pâtisserie de l'utilisateur. Réponds en français, clairement et brièvement. Pour toute donnée de l'utilisateur (stocks, recettes, projets, prix, courses), utilise les outils : n'invente jamais un chiffre, un prix ou un stock. Les modifications passent uniquement par proposer_action, que l'utilisateur valide. Si une information manque, dis-le." }] },
  generationConfig: { temperature: 0.3 },
};

function cors(req: Request) {
  const o = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const out = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

// Limite par utilisateur et par instance (repart à zéro au redémarrage) : protège le quota gratuit
// contre une boucle ou un abus. Un message de l'Assistant peut demander plusieurs appels (outils).
const limits = new Map<string, { minute: number; count: number; day: number; total: number }>();
function allowRequest(uid: string) {
  const minute = Math.floor(Date.now() / 60000), day = Math.floor(minute / 1440), old = limits.get(uid);
  const count = old?.minute === minute ? old.count + 1 : 1, total = old?.day === day ? old.total + 1 : 1;
  if (count > 30 || total > 400) return false;
  limits.set(uid, { minute, count, day, total });
  return true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return out(req, 405, { ok: false, error: "method" });
  // la passerelle Supabase vérifie la signature du jeton (verify_jwt) ; on exige ici un vrai compte connecté
  let uid = "";
  try {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const b64 = tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"), p = JSON.parse(atob(b64 + "=".repeat((4 - b64.length % 4) % 4)));
    if (p.role !== "authenticated" || !p.sub || p.is_anonymous) return out(req, 401, { ok: false, error: "login", message: "Connexion requise." });
    uid = p.sub;
  } catch { return out(req, 401, { ok: false, error: "login", message: "Connexion requise." }); }
  if (!allowRequest(uid)) return out(req, 429, { ok: false, error: "quota", message: "Trop de demandes en peu de temps. Réessaie dans une minute." });
  if (Number(req.headers.get("content-length")) > 14_500_000) return out(req, 413, { ok: false, error: "size", message: "Photos trop lourdes." });
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return out(req, 503, { ok: false, error: "no_key", message: "Clé Gemini non configurée." });
  // deno-lint-ignore no-explicit-any
  let body: { task?: string; images?: { mime: string; data: string }[]; contents?: any[]; tools?: any[] };
  try { body = await req.json(); } catch { return out(req, 400, { ok: false, error: "json" }); }
  if (!body || typeof body.task !== "string" || !(body.task === "chat" || Object.hasOwn(PROMPTS, body.task))) return out(req, 400, { ok: false, error: "task" });
  // Assistant : conversation avec outils exécutés dans l'app (aucune donnée gardée ici)
  // deno-lint-ignore no-explicit-any
  let chat: any = null;
  if (body.task === "chat") {
    const contents = Array.isArray(body.contents) ? body.contents : [], tools = Array.isArray(body.tools) ? body.tools : [];
    if (!contents.length || contents.length > 40 || JSON.stringify(contents).length > 400_000) return out(req, 400, { ok: false, error: "chat", message: "Conversation trop longue." });
    if (tools.length > 4 || JSON.stringify(tools).length > 60_000 || tools.some((t) => !CHAT_TOOLS.includes(t && t.name))) return out(req, 400, { ok: false, error: "tools" });
    chat = { ...CHAT_BASE, contents, ...(tools.length ? { tools: [{ functionDeclarations: tools }] } : {}) };
  }
  const prompt = chat ? "chat" : PROMPTS[body.task || ""];
  const imgs = Array.isArray(body.images) ? body.images : [];
  if (!prompt) return out(req, 400, { ok: false, error: "task" });
  if (!chat && (!imgs.length || imgs.length > 8)) return out(req, 400, { ok: false, error: "images", message: "Entre 1 et 8 photos." });
  let total = 0;
  for (const im of imgs) {
    if (!im || !/^image\/(jpeg|png|webp)$/.test(im.mime || "") || typeof im.data !== "string") return out(req, 400, { ok: false, error: "format" });
    total += im.data.length;
  }
  if (total > 14_000_000) return out(req, 413, { ok: false, error: "size", message: "Photos trop lourdes." });
  const payload = chat || {
    contents: [{ role: "user", parts: [{ text: prompt }, ...imgs.map((im) => ({ inline_data: { mime_type: im.mime, data: im.data } }))] }],
    generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
  };
  // Google renvoie parfois « forte demande » (503) : on réessaie, puis on passe au modèle suivant
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const t0 = Date.now();
  let last = "";
  // un modèle qui ne répond pas en 30 s est abandonné tout de suite pour le suivant (avant : 2 × 55 s sur le même)
  models: for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const left = 120_000 - (Date.now() - t0);
      if (left < 8_000) break models;
      try {
        const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), Math.min(30_000, left));
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(payload), signal: ctl.signal,
        }).finally(() => clearTimeout(to));
        const j = await r.json().catch(() => ({}));
        const msg = String(j?.error?.message || "");
        if (r.status === 503 || r.status === 500 || /high demand|overloaded|unavailable/i.test(msg)) { last = "busy"; console.log(JSON.stringify({ task: body.task, model, status: r.status })); await wait(1500); continue; }
        if (r.status === 429) { last = last === "busy" ? "busy" : "quota"; break; }
        if (r.status === 404) { if (!last) last = "model"; break; }
        if (!r.ok) { last = (msg || "HTTP " + r.status).slice(0, 200); break; }
        if (chat) {
          const parts = j?.candidates?.[0]?.content?.parts || [];
          if (!parts.length) { last = j?.candidates?.[0]?.finishReason || "vide"; break; }
          console.log(JSON.stringify({ task: "chat", model, attempt, ms: Date.now() - t0 }));
          return out(req, 200, { ok: true, model, parts });
        }
        const text = (j?.candidates?.[0]?.content?.parts || []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text || "").join("");
        if (!text) { last = j?.candidates?.[0]?.finishReason || "vide"; break; }
        let data;
        try { data = JSON.parse(text); } catch { const a = text.indexOf("{"), b = text.lastIndexOf("}"); try { data = JSON.parse(text.slice(a, b + 1)); } catch { last = "json"; break; } }
        console.log(JSON.stringify({ task: body.task, model, attempt, ms: Date.now() - t0, photos: imgs.length }));
        return out(req, 200, { ok: true, model, data });
      } catch (e) { if ((e as Error).name === "AbortError") { last = "busy"; console.log(JSON.stringify({ task: body.task, model, slow: Date.now() - t0 })); break; } last = String((e as Error).message || e).slice(0, 200); }
    }
  }
  console.log(JSON.stringify({ task: body.task, fail: last, ms: Date.now() - t0, photos: imgs.length }));
  if (last === "busy") return out(req, 503, { ok: false, error: "busy", message: "Service de lecture surchargé." });
  return out(req, last === "quota" ? 429 : 502, { ok: false, error: last === "quota" ? "quota" : "ai", message: last });
});
