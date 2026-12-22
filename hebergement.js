/* Conventions de stage · version hébergée gratuite (Supabase)
   Ce fichier relie l'application à sa base de données en ligne et gère les connexions.
   Réglages : fichier config.js (adresse et clé publique du projet Supabase). */
(function () {
  'use strict';
  const CFG = Object.assign({}, window.PFMP_CONFIG || {});
  try { const o = JSON.parse(localStorage.getItem('pfmp-config') || 'null'); if (o && !CFG.url) Object.assign(CFG, o); } catch (e) {}
  const DOMAINE = String(CFG.domaineEleves || 'eleves.invalid').replace(/^@/, '');
  const TITRE = CFG.nom || 'Conventions de stage';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slug = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9._-]/g, '-');
  const emailEleve = ident => slug(ident) + '@' + DOMAINE;
  // comptes sans e-mail : élève = nom.i@domaine, professeur = prof.nom.i@domaine, vie scolaire = viescolaire@domaine
  const emailCompte = (typ, login) => typ === 'vs' ? 'viescolaire@' + DOMAINE : (typ === 'prof' ? 'prof.' : '') + slug(login) + '@' + DOMAINE;
  const mdpCompte = (typ, m) => typ === 'vs' ? String(m || '').trim().toLowerCase() : String(m || '').replace(/\D/g, '');

  const create = window.__SB_MOCK || (window.supabase && window.supabase.createClient);
  const sb = CFG.url && CFG.cle && create ? create(CFG.url, CFG.cle, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;

  // lien sécurisé envoyé à l'entreprise : ?ent=<convention>.<jeton>
  const ENT = (() => { const m = /[?&]ent=([A-Za-z0-9_-]{1,60})\.([a-f0-9]{64})/.exec(location.search); return m ? { cid: m[1], tok: m[2] } : null; })();
  let session = null, membre = null, resolveReady;
  const ready = new Promise(r => { resolveReady = r; });

  /* ---------------- écran de connexion ---------------- */
  const css = `
  #hGate{position:fixed;inset:0;z-index:2147483000;background:#f4f6fb;overflow:auto;font:15px/1.5 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#14213d}
  #hGate .hTop{background:#0a2f6e;color:#fff;padding:18px 20px;border-bottom:4px solid #e0a800;display:flex;align-items:center;gap:12px}
  #hGate .hTop b{font-size:19px}#hGate .hTop small{display:block;color:#e0a800;letter-spacing:.14em;text-transform:uppercase;font-size:11px;font-weight:700}
  #hGate .hCard{max-width:440px;margin:28px auto;background:#fff;border:1px solid #dde3ee;border-radius:16px;padding:22px;box-shadow:0 8px 30px rgba(10,47,110,.08)}
  #hGate h2{margin:0 0 4px;font-size:20px}#hGate p{margin:6px 0}
  #hGate .hTabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:14px 0}
  #hGate .hTabs button{padding:10px 4px;font-size:14px!important;overflow-wrap:anywhere;border-radius:10px;border:1px solid #dde3ee;background:#f7f9fd;font:inherit;font-weight:600;cursor:pointer;color:#14213d}
  #hGate .hTabs button[aria-pressed=true]{background:#e8eefb;border:2px solid #0a3d91;color:#0a3d91}
  #hGate label{display:block;font-weight:600;margin-top:12px;font-size:14px}
  #hGate input{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:12px;border:1px solid #c9d2e3;border-radius:10px;font:inherit;font-size:16px}
  #hGate input:focus{outline:3px solid rgba(10,61,145,.25);border-color:#0a3d91}
  #hGate .hBtn{display:block;width:100%;margin-top:16px;padding:13px;border:0;border-radius:10px;background:#0a3d91;color:#fff;font:inherit;font-weight:700;font-size:16px;cursor:pointer}
  #hGate .hBtn[disabled]{opacity:.6;cursor:wait}
  #hGate .hLink{background:none;border:0;color:#0a3d91;text-decoration:underline;font:inherit;cursor:pointer;padding:0;margin-top:12px;display:inline-block}
  #hGate .hMsg{margin-top:12px;padding:10px 12px;border-radius:10px;display:none}
  #hGate .hMsg.err{display:block;background:#fdecea;color:#9b1c1c}#hGate .hMsg.ok{display:block;background:#e7f6ec;color:#1d6b35}
  #hGate .hSub{color:#5b6680;font-size:13.5px}
  #hGate .hStar{width:34px;height:34px;flex:none}`;
  const star = '<svg class="hStar" viewBox="0 0 100 100" aria-hidden="true"><g stroke="#e0a800" stroke-width="5" stroke-linecap="round"><path d="M50 4v14M50 82v14M4 50h14M82 50h14M17 17l10 10M73 73l10 10M17 83l10-10M73 27l10-10"/></g><path fill="#e0a800" d="M50 24l7.6 16.8 18.4 2-13.7 12.4 3.8 18L50 64l-16.1 9.2 3.8-18L24 42.8l18.4-2z"/></svg>';
  let gate = null, onglet = localStorage.getItem('pfmp-onglet') || 'eleve';

  function showGate(html) {
    if (!gate) {
      const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
      gate = document.createElement('div'); gate.id = 'hGate'; gate.setAttribute('role', 'dialog'); gate.setAttribute('aria-modal', 'true');
      (document.body || document.documentElement).appendChild(gate);
    }
    gate.hidden = false;
    gate.innerHTML = `<div class="hTop">${star}<div><b>${esc(TITRE)}</b><small>Recherche de stage · PFMP</small></div></div><div class="hCard">${html}</div>`;
    const f = gate.querySelector('input'); if (f) setTimeout(() => { const ae = document.activeElement; if (!(ae && ae.tagName === 'INPUT' && gate.contains(ae))) f.focus(); }, 30);
  }
  function hideGate() { if (gate) { gate.hidden = true; gate.innerHTML = ''; } }
  function msg(t, ok) { const m = gate && gate.querySelector('.hMsg'); if (m) { m.className = 'hMsg ' + (ok ? 'ok' : 'err'); m.textContent = t; } }
  function busy(f, on) { const b = f.querySelector('.hBtn'); if (b) b.disabled = on; }
  const data = f => Object.fromEntries(new FormData(f));

  function ecranConnexion(info) {
    if (onglet === 'pp') onglet = 'prof';
    if (/^#compta/.test(location.hash)) onglet = 'adulte';
    if (!['eleve', 'prof', 'vs', 'adulte'].includes(onglet)) onglet = 'eleve';
    const ad = onglet === 'adulte', el = onglet === 'eleve', vs = onglet === 'vs';
    showGate(`<h2>Connexion</h2>
      <div class="hTabs" role="group" aria-label="Qui êtes-vous ?"><button type="button" data-o="eleve" aria-pressed="${el}">🎒 Élève</button><button type="button" data-o="prof" aria-pressed="${onglet === 'prof'}">👩‍🏫 Professeur</button><button type="button" data-o="vs" aria-pressed="${vs}">📋 Vie scolaire</button><button type="button" data-o="adulte" aria-pressed="${ad}">🛠️ Administration · comptabilité</button></div>
      <form id="hF" novalidate>
      ${ad ? `<label>Adresse e-mail<input name="email" type="email" autocomplete="username" required></label>
              <label>Mot de passe<input name="mdp" type="password" autocomplete="current-password" required></label>`
           : `<label>Identifiant<input name="ident" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="${vs ? '' : 'nom.initiale, ex. : dupont.m'}" required></label>
              <label>Mot de passe<input name="mdp" type="password" autocomplete="current-password"${vs ? '' : ' inputmode="numeric" placeholder="JJMMAAAA, ex. : 01022010"'} required></label>`}
      <button class="hBtn" type="submit">Se connecter</button><div class="hMsg" role="alert"></div></form>
      ${ad ? `<button class="hLink" data-go="creer">Créer mon compte (sur invitation)</button><br><button class="hLink" data-go="oubli">Mot de passe oublié</button>`
           : vs ? `<p class="hSub" style="margin-top:12px">Identifiant et mot de passe de la vie scolaire, communiqués par la direction.</p>`
           : `<p class="hSub" style="margin-top:12px">${el ? 'Identifiant : ton nom en minuscules attaché, un point, l’initiale de ton prénom (ex. : dupont.m).<br>Mot de passe : ta date de naissance en chiffres, jour-mois-année (ex. : né(e) le 1er février 2010 → 01022010).' : 'Identifiant : votre nom en minuscules attaché, un point, l’initiale de votre prénom (ex. : dupont.m).<br>Mot de passe : votre date de naissance en chiffres, jour-mois-année (ex. : né(e) le 7 mars 1980 → 07031980).'}</p>`}`);
    if (info) msg(info, true);
    gate.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { onglet = b.dataset.o; localStorage.setItem('pfmp-onglet', onglet); ecranConnexion(); });
    gate.querySelectorAll('[data-go]').forEach(b => b.onclick = () => ({ creer: ecranCreer, oubli: ecranOubli })[b.dataset.go]());
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, d = data(f);
      if (ad) {
        const email = String(d.email || '').trim().toLowerCase();
        if (!email || !d.mdp) { msg('Entrez votre adresse et votre mot de passe.'); return; }
        busy(f, true); const { error } = await sb.auth.signInWithPassword({ email, password: d.mdp }); busy(f, false);
        if (error) msg(/confirm/i.test(error.message) ? 'Adresse pas encore confirmée : ouvrez le lien reçu par e-mail.' : 'Adresse ou mot de passe incorrect.');
        else await apresConnexion();
        return;
      }
      const login = slug(d.ident), typ = el ? 'eleve' : (vs || login === 'viescolaire') ? 'vs' : 'prof', mdp = mdpCompte(typ, d.mdp);
      if (!login || !mdp) { msg('Entre ton identifiant et ton mot de passe.'); return; }
      if (typ !== 'vs' && mdp.length !== 8) { msg('Le mot de passe est la date de naissance en 8 chiffres, jour-mois-année (ex. : 1er février 2010 → 01022010).'); return; }
      busy(f, true);
      try {
        const email = emailCompte(typ, login);
        let r = await sb.auth.signInWithPassword({ email, password: mdp });
        if (!r.error) { await apresConnexion(); return; }
        const v = await sb.rpc('activer_compte', { p_type: typ, p_login: login, p_mdp: mdp });
        if (v.error) throw new Error('Base injoignable : ' + v.error.message);
        if (v.data === 'bloque') throw new Error('Trop d’essais ratés : réessaie dans 15 minutes.');
        if (v.data === 'existe') throw new Error('Identifiant ou mot de passe incorrect. Si ta date de naissance vient d’être corrigée, demande à l’administration de réinitialiser ton compte.');
        if (v.data !== 'nouveau') throw new Error('Identifiant ou mot de passe incorrect.');
        r = await sb.auth.signUp({ email, password: mdp });
        if (r.error) throw new Error(/registered|exists/i.test(r.error.message) ? 'Ce compte est bloqué : demande à l’administration de le réinitialiser.' : 'Création impossible : ' + r.error.message);
        if (!r.data.session) throw new Error('La base demande une confirmation par e-mail : l’administration doit désactiver « Confirm email » dans Supabase.');
        const j = await sb.rpc('rejoindre_compte', { p_type: typ, p_login: login, p_mdp: mdp });
        if (j.error) throw new Error('Liaison impossible : ' + j.error.message);
        await apresConnexion();
      } catch (e) { busy(f, false); msg(e.message); }
    };
  }

  function ecranCreer() {
    showGate(`<h2>Créer mon compte</h2><p class="hSub">Utilisez l’adresse e-mail à laquelle l’administration vous a invité(e).</p>
      <form id="hF" novalidate>
      <label>Adresse e-mail<input name="email" type="email" autocomplete="username" required></label>
      <label>Mot de passe (10 caractères minimum)<input name="mdp" type="password" autocomplete="new-password" minlength="10" required></label>
      <label>Confirmation<input name="mdp2" type="password" autocomplete="new-password" required></label>
      <button class="hBtn" type="submit">Créer mon compte</button><div class="hMsg" role="alert"></div></form>
      <button class="hLink" data-go="retour">← Retour</button>`);
    gate.querySelector('[data-go]').onclick = () => ecranConnexion();
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, d = data(f), email = String(d.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg('Adresse e-mail invalide.'); return; }
      if (String(d.mdp || '').length < 10) { msg('10 caractères minimum.'); return; }
      if (d.mdp !== d.mdp2) { msg('Les deux saisies diffèrent.'); return; }
      busy(f, true);
      let r = await sb.auth.signUp({ email, password: d.mdp, options: { emailRedirectTo: location.href.split('#')[0] } });
      busy(f, false);
      if (r.error) { msg(/registered|exists/i.test(r.error.message) ? 'Un compte existe déjà pour cette adresse : connectez-vous.' : r.error.message); return; }
      if (!r.data.session) { onglet = 'adulte'; ecranConnexion('Compte créé. Ouvrez le lien de confirmation reçu par e-mail, puis connectez-vous.'); return; }
      await apresConnexion();
    };
  }

  function ecranOubli() {
    showGate(`<h2>Mot de passe oublié</h2><p class="hSub">Vous recevrez un e-mail avec un lien pour choisir un nouveau mot de passe.</p>
      <form id="hF" novalidate><label>Adresse e-mail<input name="email" type="email" required></label>
      <button class="hBtn" type="submit">Recevoir le lien</button><div class="hMsg" role="alert"></div></form>
      <button class="hLink" data-go="retour">← Retour</button>`);
    gate.querySelector('[data-go]').onclick = () => ecranConnexion();
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, email = String(data(f).email || '').trim().toLowerCase();
      if (!email) return; busy(f, true);
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] });
      busy(f, false); if (error) msg(error.message); else msg('Si un compte existe pour cette adresse, un e-mail vient de partir. Pensez à regarder les indésirables.', true);
    };
  }

  function ecranNouveauMdp() {
    showGate(`<h2>Nouveau mot de passe</h2><form id="hF" novalidate>
      <label>Nouveau mot de passe (10 caractères minimum)<input name="mdp" type="password" autocomplete="new-password" required></label>
      <label>Confirmation<input name="mdp2" type="password" autocomplete="new-password" required></label>
      <button class="hBtn" type="submit">Enregistrer</button><div class="hMsg" role="alert"></div></form>`);
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, d = data(f);
      if (String(d.mdp || '').length < 10) { msg('10 caractères minimum.'); return; }
      if (d.mdp !== d.mdp2) { msg('Les deux saisies diffèrent.'); return; }
      busy(f, true); const { error } = await sb.auth.updateUser({ password: d.mdp }); busy(f, false);
      if (error) msg(error.message); else await apresConnexion();
    };
  }

  function ecranSansAcces(email) {
    showGate(`<h2>Compte sans accès</h2><p>Vous êtes connecté(e) avec <b>${esc(email || '')}</b>, mais aucune invitation ne correspond à cette adresse.</p>
      <p class="hSub">Demandez à l’administration (DDFPT) de vous inviter avec cette adresse exacte, puis reconnectez-vous.</p>
      <button class="hBtn" type="button" id="hOut">Se déconnecter</button>`);
    gate.querySelector('#hOut').onclick = () => sortir();
  }

  function ecranSansConfig() {
    const essai = /[?&]reglage\b/.test(location.search);
    showGate(`<h2>Application pas encore reliée</h2><p>Cette application n’est pas encore reliée à sa base de données. Le fichier <b>config.js</b> doit contenir l’adresse et la clé publique du projet Supabase.</p>
      ${essai ? `<form id="hF" novalidate><label>Adresse du projet (https://….supabase.co)<input name="url" required></label><label>Clé publique (anon / publishable)<input name="cle" required></label>
        <button class="hBtn" type="submit">Enregistrer sur ce poste</button></form>` : ''}`);
    const f = gate.querySelector('#hF');
    if (f) f.onsubmit = ev => { ev.preventDefault(); const d = data(f); localStorage.setItem('pfmp-config', JSON.stringify({ url: d.url.trim(), cle: d.cle.trim() })); location.reload(); };
  }

  async function sortir() { try { await sb.auth.signOut(); } catch (e) {} try { sessionStorage.clear(); } catch (e) {} location.replace(location.pathname + location.search); }

  async function apresConnexion() {
    const s = await sb.auth.getSession(); session = s.data && s.data.session;
    if (!session) { ecranConnexion(); return; }
    const j = await sb.rpc('rejoindre');
    if (j.error) { showGate(`<h2>Base injoignable</h2><p>${esc(j.error.message)}</p><button class="hBtn" onclick="location.reload()">Réessayer</button>`); return; }
    if (!j.data) { ecranSansAcces(session.user.email); return; }
    const m = await sb.from('membres').select('*').eq('user_id', session.user.id).maybeSingle();
    if (m.error || !m.data) { ecranSansAcces(session.user.email); return; }
    membre = m.data;
    api.membre = membre; api.role = membre.role;
    hideGate(); resolveReady();
  }

  /* ---------------- base de données (même interface que l'application Claude) ---------------- */
  const cache = {}, subs = {};
  let charge = false, canal = null, coupe = false;
  const col = c => cache[c] || (cache[c] = new Map());
  const snap = c => ({ docs: [...col(c)].map(([id, d]) => ({ id, data: () => d })), metadata: { fromCache: false } });
  const docSnap = (c, id) => { const d = col(c).get(id); return { exists: !!d, data: () => d, metadata: { fromCache: false } }; };
  const pending = new Set(); let tEmit = 0;
  function emit(c) { pending.add(c); clearTimeout(tEmit); tEmit = setTimeout(() => { const cs = [...pending]; pending.clear(); cs.forEach(k => (subs[k] || []).forEach(f => { try { f(); } catch (e) { console.error(e); } })); }, 40); }

  async function chargerTout() {
    const vu = new Set(); let from = 0; const pas = 1000;
    for (;;) {
      const { data, error } = await sb.from('docs').select('col,id,data').order('col').order('id').range(from, from + pas - 1);
      if (error) throw error;
      for (const r of data) { col(r.col).set(r.id, r.data); vu.add(r.col + '\u0000' + r.id); }
      if (data.length < pas) break; from += pas;
    }
    if (membre && (membre.role === 'prof' || membre.role === 'vs')) {
      const r = await sb.rpc('annuaire_profs');
      if (!r.error) for (const x of r.data || []) if (!vu.has('profs\u0000' + x.id)) { col('profs').set(x.id, x.data); vu.add('profs\u0000' + x.id); }
    }
    for (const [c, m] of Object.entries(cache)) for (const id of [...m.keys()]) if (!vu.has(c + '\u0000' + id)) m.delete(id);
    charge = true; Object.keys(subs).concat(Object.keys(cache)).forEach(emit);
  }
  function ecouter() {
    canal = sb.channel('docs-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
        if (p.eventType === 'DELETE') { const o = p.old || {}; if (o.col) { col(o.col).delete(o.id); emit(o.col); } }
        else { const n = p.new; col(n.col).set(n.id, n.data); emit(n.col); }
      })
      .subscribe(st => {
        if (st === 'SUBSCRIBED') { if (coupe) { coupe = false; chargerTout().catch(() => {}); } }
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') coupe = true;
      });
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && charge) (ENT ? chargerEnt() : chargerTout()).catch(() => {}); });
  async function chargerEnt() {
    const r = await sb.rpc('ent_dossier', { p_cid: ENT.cid, p_tok: ENT.tok });
    for (const m of Object.values(cache)) m.clear();
    if (!r.error) for (const x of r.data || []) col(x.col).set(x.id, x.data);
    charge = true; ['config', 'conventions', 'eleves', 'classes', 'periodes', 'entreprises', 'esign', 'profils'].concat(Object.keys(subs)).forEach(emit);
  }

  const erreur = e => { const c = e && e.code; const x = new Error(e && e.message || 'erreur'); x.code = c === '42501' || /row-level security|permission/i.test(x.message) ? 'denied' : /quota|space|size/i.test(x.message) ? 'quota_exceeded' : 'network'; return x; };
  async function ecrire(c, id, obj) {
    if (ENT) {
      const r = await sb.rpc('ent_ecrire', { p_cid: ENT.cid, p_tok: ENT.tok, p_col: c, p_id: id, p_data: obj });
      if (r.error) throw erreur(r.error);
      col(c).set(id, obj); emit(c);
      if (r.data === 'reset') { ['eleve', 'resp'].forEach(k => col('esign').delete(ENT.cid + '_' + k)); emit('esign'); emit('conventions'); }
      return;
    }
    const { error } = await sb.from('docs').upsert({ col: c, id, data: obj }, { onConflict: 'col,id' });
    if (error) throw erreur(error);
    col(c).set(id, obj); emit(c);
  }
  async function effacer(c, id) {
    const { error } = await sb.from('docs').delete().eq('col', c).eq('id', id);
    if (error) throw erreur(error);
    col(c).delete(id); emit(c);
  }
  async function effacerLot(c, ids) {
    for (let i = 0; i < ids.length; i += 100) {
      const lot = ids.slice(i, i + 100);
      const { error } = await sb.from('docs').delete().eq('col', c).in('id', lot);
      if (error) throw erreur(error);
      lot.forEach(id => col(c).delete(id));
    }
    emit(c);
  }
  const ref = (c, id) => ({
    set: o => ecrire(c, id, JSON.parse(JSON.stringify(o))),
    delete: () => effacer(c, id),
    onSnapshot(cb, err) { (subs[c] = subs[c] || []).push(() => cb(docSnap(c, id))); if (charge) cb(docSnap(c, id)); return () => {}; }
  });
  const db = {
    collection: c => ({
      doc: id => ref(c, id),
      deleteMany: ids => effacerLot(c, ids),
      onSnapshot(cb, err) { (subs[c] = subs[c] || []).push(() => cb(snap(c))); if (charge) cb(snap(c)); return () => {}; }
    }),
    doc: path => { const [c, id] = path.split('/'); return ref(c, id); }
  };
  let dbPret = null;
  const ouvrirDb = () => dbPret || (dbPret = (async () => { if (ENT) { await chargerEnt(); return db; } await ready; await chargerTout(); ecouter(); return db; })());

  /* ---------------- fichiers (administration) ---------------- */
  const signes = new Map();
  async function urlSignee(path) {
    const s = signes.get(path); if (s && s.t > Date.now()) return s.u;
    const { data, error } = await sb.storage.from('fichiers').createSignedUrl(path, 3600);
    if (error) throw error; signes.set(path, { u: data.signedUrl, t: Date.now() + 3000e3 }); return data.signedUrl;
  }
  const assets = {
    async upload(file) {
      const nom = String(file.name || 'fichier').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').slice(-80);
      const path = new Date().toISOString().slice(0, 7) + '/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '_' + nom;
      const { error } = await sb.storage.from('fichiers').upload(path, file, { contentType: file.type || 'application/octet-stream' });
      if (error) throw erreur(error);
      return { id: path, url: '/_blob/' + path };
    }
  };
  const blobPath = u => { const s = String(u || ''); const i = s.indexOf('/_blob/'); return i >= 0 && (i === 0 || s.startsWith(location.origin)) ? decodeURIComponent(s.slice(i + 7)) : null; };
  document.addEventListener('click', ev => {
    const a = ev.target.closest && ev.target.closest('a[href]'); if (!a) return;
    const p = blobPath(a.getAttribute('href')); if (!p || !sb) return;
    ev.preventDefault(); ev.stopPropagation(); const w = window.open('about:blank', '_blank');
    urlSignee(p).then(u => { if (w) w.location = u; else location.href = u; }).catch(() => { if (w) w.close(); alert('Fichier introuvable ou accès refusé.'); });
  }, true);
  const fetch0 = window.fetch.bind(window);
  window.fetch = (input, init) => { const p = typeof input === 'string' ? blobPath(input) : null; return p && sb ? urlSignee(p).then(u => fetch0(u, init)) : fetch0(input, init); };
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) { if (n.nodeType !== 1) continue; const imgs = n.tagName === 'IMG' ? [n] : n.querySelectorAll ? n.querySelectorAll('img[src*="/_blob/"]') : []; imgs.forEach(img => { const p = blobPath(img.getAttribute('src')); if (p) urlSignee(p).then(u => { img.src = u; }).catch(() => {}); }); } })
    .observe(document.documentElement, { childList: true, subtree: true });

  /* ---------------- téléchargements ---------------- */
  const downloads = {
    async save({ filename, data }) {
      const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
      const a = document.createElement('a'); a.href = u; a.download = String(filename || 'fichier').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.()-]+/g, '_').replace(/_+/g, '_'); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
    }
  };

  /* ---------------- administration des comptes ---------------- */
  const ok = r => { if (r.error) throw erreur(r.error); return r.data; };
  const admin = {
    async list() {
      const [m, i] = await Promise.all([
        sb.from('membres').select('*').order('created_at'),
        sb.from('invitations').select('*').order('created_at')
      ]);
      return { membres: ok(m) || [], invitations: ok(i) || [] };
    },
    async invite({ email, nom, role, classes }) { ok(await sb.from('invitations').upsert({ email: String(email).trim().toLowerCase(), nom: nom || '', role, classes: classes || [] })); },
    async uninvite(email) { ok(await sb.from('invitations').delete().eq('email', email)); },
    async update(user_id, o) { ok(await sb.from('membres').update(o).eq('user_id', user_id)); },
    async remove(user_id) { ok(await sb.rpc('retirer_membre', { p_user: user_id })); },
    async resetCompte(type, ref) { ok(await sb.rpc('reinit_compte', { p_type: type, p_ref: ref })); },
  };

  /* ---------------- mon compte ---------------- */
  function changerMdp() {
    const min = 10;
    showGate(`<h2>Changer mon mot de passe</h2><form id="hF" novalidate>
      <label>Nouveau mot de passe (${min} caractères minimum)<input name="mdp" type="password" autocomplete="new-password" required></label>
      <label>Confirmation<input name="mdp2" type="password" autocomplete="new-password" required></label>
      <button class="hBtn" type="submit">Enregistrer</button><div class="hMsg" role="alert"></div></form><button class="hLink" data-go="x">Annuler</button>`);
    gate.querySelector('[data-go]').onclick = hideGate;
    gate.querySelector('#hF').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target, d = data(f);
      if (String(d.mdp || '').length < min) { msg(min + ' caractères minimum.'); return; }
      if (d.mdp !== d.mdp2) { msg('Les deux saisies diffèrent.'); return; }
      busy(f, true); const { error } = await sb.auth.updateUser({ password: d.mdp }); busy(f, false);
      if (error) msg(error.message); else { msg('Mot de passe changé.', true); setTimeout(hideGate, 900); }
    };
  }

  const api = { membre: null, role: '', signOut: sortir, changePassword: changerMdp, admin, lien: () => location.origin + location.pathname, identEmail: emailEleve,
    ent: ENT ? { cid: ENT.cid } : null,
    async entLien(cid) { const r = await sb.rpc('ent_lien', { p_cid: cid }); if (r.error) throw erreur(r.error); return location.origin + location.pathname + '?ent=' + cid + '.' + r.data; } };

  window.claude = {
    hosted: api,
    async use(n) {
      if (n === 'downloads') return downloads;
      if (!sb) return null;
      if (n === 'user' && ENT) return { id: async () => '', isOwner: async () => false, canEdit: async () => false, can: async () => true, membre: { role: 'ent' }, profiles: async () => ({}) };
      if (n === 'user') {
        await ready;
        return {
          id: async () => session.user.id,
          isOwner: async () => membre.role === 'admin',
          canEdit: async () => membre.role === 'admin',
          can: async () => true,
          membre,
          profiles: async ids => { const o = {}; for (const i of ids || []) if (i === session.user.id) o[i] = { name: membre.nom || session.user.email }; return o; }
        };
      }
      if (n === 'db') return ouvrirDb();
      if (n === 'assets') { await ready; return membre.role === 'admin' ? assets : null; }
      if (n === 'mail') {
        // envoi direct d'e-mails aux professeurs (fonction Supabase « envoyer-mail », voir le guide)
        await ready; if (!CFG.envoiDirect || ENT || !membre || !['admin', 'prof'].includes(membre.role)) return null;
        return { async envoyer(o) {
          const r = await sb.functions.invoke('envoyer-mail', { body: o });
          if (r.error) { let c = ''; try { c = (await r.error.context.json()).error || ''; } catch (e) {} const x = new Error(c || r.error.message); x.code = c; throw x; }
          return r.data;
        } };
      }
      return null;
    }
  };

  /* ---------------- démarrage ---------------- */
  async function demarrer() {
    if (!sb) { ecranSansConfig(); return; }
    if (ENT) return;
    sb.auth.onAuthStateChange((ev, s) => {
      if (ev === 'PASSWORD_RECOVERY') ecranNouveauMdp();
      else if (ev === 'SIGNED_OUT' && membre) location.replace(location.pathname + location.search);
    });
    const s = await sb.auth.getSession();
    if (/type=recovery/.test(location.hash)) return;
    if (s.data && s.data.session) await apresConnexion(); else ecranConnexion();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();

  /* ---------------- mises à jour : nouvelle version disponible, puis confirmation ---------------- */
  (function () {
    const meta = n => (document.querySelector(`meta[name="${n}"]`) || {}).content || '';
    const VER = meta('pfmp-version'), NOTE = meta('pfmp-note');
    if (!VER) return;
    const dateV = v => { try { return new Date(v).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return v; } };
    window.PFMP_VERSION = { version: VER, note: NOTE, date: dateV(VER) };
    const box = (html, couleur) => { let b = document.getElementById('hMaj'); if (!b) { b = document.createElement('div'); b.id = 'hMaj'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
      b.style.cssText = `position:fixed;left:50%;transform:translateX(-50%);bottom:76px;z-index:2147483002;max-width:min(640px,94vw);background:${couleur};color:#fff;border-radius:14px;padding:12px 16px;font:600 15px/1.4 Inter,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.28);display:flex;gap:12px;align-items:center;flex-wrap:wrap`;
      b.innerHTML = html; return b; };
    // 1) juste après une mise à jour : confirmation
    let vu = ''; try { vu = localStorage.getItem('pfmp-vu') || ''; localStorage.setItem('pfmp-vu', VER); } catch (e) {}
    if (vu && vu !== VER) setTimeout(() => { const b = box(`<span style="flex:1">✅ Application mise à jour (version du ${esc(dateV(VER))})${NOTE ? ' · ' + esc(NOTE) : ''}</span><button type="button" style="background:#fff;color:#1d6b2f;border:0;border-radius:8px;padding:7px 12px;font:700 14px system-ui;cursor:pointer">OK</button>`, '#1d6b2f'); b.querySelector('button').onclick = () => b.remove(); setTimeout(() => b.remove(), 20000); }, 1500);
    // 2) application restée ouverte : une nouvelle version est en ligne
    let vue = false;
    async function verifier() {
      if (vue || document.hidden || navigator.onLine === false) return;
      try { const r = await fetch('index.html?v=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; const t = await r.text();
        const m = /<meta name="pfmp-version" content="([^"]+)">/.exec(t), n = /<meta name="pfmp-note" content="([^"]*)">/.exec(t);
        if (!m || m[1] === VER || m[1] < VER) return; vue = true;
        const d = document.createElement('textarea'); d.innerHTML = n ? n[1] : ''; const note = d.value;
        const b = box(`<span style="flex:1">🆕 Une nouvelle version de l’application est disponible${note ? ' : ' + esc(note) : ''}.<br><small style="font-weight:500">Pensez à enregistrer ce que vous êtes en train de saisir.</small></span><button type="button" id="hMajGo" style="background:#fff;color:#0a3d91;border:0;border-radius:8px;padding:8px 14px;font:700 14px system-ui;cursor:pointer">Mettre à jour</button><button type="button" id="hMajNo" aria-label="Plus tard" style="background:transparent;color:#fff;border:1px solid #fff8;border-radius:8px;padding:8px 10px;font:600 13px system-ui;cursor:pointer">Plus tard</button>`, '#0a3d91');
        b.querySelector('#hMajGo').onclick = () => location.reload(); b.querySelector('#hMajNo').onclick = () => b.remove();
      } catch (e) {}
    }
    setInterval(verifier, 5 * 60 * 1000); document.addEventListener('visibilitychange', verifier); setTimeout(verifier, 30000);
  })();

  /* ---------------- application installable (téléphone, tablette, ordinateur) ---------------- */
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  let instEvt = null;
  const autonome = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const st = document.createElement('style');
  st.textContent = `#hInst{position:fixed;right:12px;bottom:12px;z-index:2147483001;display:flex;gap:2px;box-shadow:0 6px 20px rgba(10,47,110,.25);border-radius:999px;font:600 15px/1.2 Inter,system-ui,sans-serif}
  #hInst button{border:0;background:#0a3d91;color:#fff;font:inherit;cursor:pointer;padding:12px 16px}#hInst .hI1{border-radius:999px 0 0 999px}#hInst .hI2{border-radius:0 999px 999px 0;padding:12px 12px;background:#08306f}
  #hInstAide{position:fixed;inset:0;z-index:2147483002;background:rgba(10,20,40,.55);display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.5 Inter,system-ui,sans-serif;color:#14213d}
  #hInstAide .hCard{background:#fff;border-radius:16px;padding:22px;max-width:440px;width:100%}#hInstAide h2{margin:0 0 8px;font-size:20px}#hInstAide li{margin:6px 0}
  #hInstAide .hBtn{display:block;width:100%;margin-top:14px;padding:13px;border:0;border-radius:10px;background:#0a3d91;color:#fff;font:inherit;font-weight:700;cursor:pointer}
  @media print{#hInst{display:none}}`;
  document.head.appendChild(st);
  function aideInst() {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const d = document.createElement('div'); d.id = 'hInstAide';
    d.innerHTML = `<div class="hCard" role="dialog" aria-label="Installer l’application"><h2>📲 Installer l’application</h2>${ios
      ? '<ol><li>Ouvrez ce site dans <b>Safari</b>.</li><li>Touchez <b>Partager</b> (le carré avec une flèche vers le haut).</li><li>Choisissez <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b>.</li></ol>'
      : '<ol><li><b>Android</b> (Chrome) : menu <b>⋮</b> › <b>« Installer l’application »</b> ou « Ajouter à l’écran d’accueil ».</li><li><b>Ordinateur</b> (Chrome, Edge) : icône d’installation à droite de la barre d’adresse.</li></ol>'}
      <p style="color:#5b6680;font-size:14px">L’icône « PFMP » apparaît sur l’écran d’accueil : l’application s’ouvre en plein écran, comme une application classique, et reste connectée.</p><button class="hBtn" type="button">J’ai compris</button></div>`;
    d.querySelector('.hBtn').onclick = () => d.remove(); d.onclick = ev => { if (ev.target === d) d.remove(); };
    document.body.appendChild(d);
  }
  async function installer() {
    if (instEvt) { instEvt.prompt(); const r = await instEvt.userChoice.catch(() => null); instEvt = null; if (r && r.outcome === 'accepted') majInst(true); return; }
    aideInst();
  }
  function majInst(fini) {
    let b = document.getElementById('hInst');
    let non = false; try { non = !!localStorage.getItem('pfmp-inst-non'); } catch (e) {}
    if (fini || autonome() || ENT || non || !document.body) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'hInst';
      b.innerHTML = '<button type="button" class="hI1">📲 Installer l’application</button><button type="button" class="hI2" aria-label="Masquer ce bouton">×</button>';
      b.querySelector('.hI1').onclick = installer;
      b.querySelector('.hI2').onclick = () => { try { localStorage.setItem('pfmp-inst-non', '1'); } catch (e) {} b.remove(); };
      document.body.appendChild(b);
    }
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEvt = e; majInst(); });
  window.addEventListener('appinstalled', () => majInst(true));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => majInst()); else majInst();
  api.installer = installer;
})();
