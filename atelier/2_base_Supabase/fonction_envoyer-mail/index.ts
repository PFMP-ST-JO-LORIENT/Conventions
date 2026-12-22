// Conventions de stage · fonction « envoyer-mail » (Supabase Edge Function)
// Envoie un e-mail directement dans la boîte (Outlook ou autre) d'un professeur enregistré
// dans Paramètres › Équipe PFMP. Utilisée par le bouton « ✉️ Prévenir » des visites de PFMP.
// Secrets à créer dans Supabase (Edge Functions › Secrets) :
//   BREVO_API_KEY     clé API Brevo (compte gratuit : 300 e-mails par jour)
//   EXPEDITEUR_EMAIL  adresse d'envoi validée dans Brevo (par exemple stages@votre-lycee.fr)
//   EXPEDITEUR_NOM    nom affiché (facultatif, par exemple « Stages · Lycée Saint Joseph »)
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const rep = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return rep({ error: 'methode' }, 405);
  try {
    const cle = Deno.env.get('BREVO_API_KEY'), de = Deno.env.get('EXPEDITEUR_EMAIL');
    if (!cle || !de) return rep({ error: 'non_configure' }, 501);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // 1. la personne connectée doit être un professeur ou l'administration
    const jeton = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u, error: eu } = await sb.auth.getUser(jeton);
    if (eu || !u?.user) return rep({ error: 'non_connecte' }, 401);
    const { data: m } = await sb.from('membres').select('role,nom,email,prof').eq('user_id', u.user.id).maybeSingle();
    if (!m || !['admin', 'prof'].includes(m.role)) return rep({ error: 'interdit' }, 403);

    // 2. le destinataire doit être un professeur enregistré dans l'équipe PFMP
    const b = await req.json().catch(() => ({}));
    const a = norm(b.to), objet = String(b.subject || '').slice(0, 200), texte = String(b.text || '').slice(0, 20000);
    if (!a || !objet || !texte) return rep({ error: 'incomplet' }, 400);
    const { data: P } = await sb.from('docs').select('id,data').eq('col', 'profs');
    const dest = (P || []).find((r) => norm(r.data?.email) === a);
    if (!dest) return rep({ error: 'destinataire_inconnu' }, 400);

    // 3. réponse : vers l'expéditeur réel (professeur principal ou administration)
    let repondre = '';
    if (m.prof) repondre = norm((P || []).find((r) => r.id === m.prof)?.data?.email);
    if (!repondre && /@/.test(m.email || '') && !/\.invalid$/i.test(m.email)) repondre = norm(m.email);

    const html = '<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.45;color:#1f2937">'
      + esc(texte).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>') + '</div>';
    const nomDest = [dest.data?.prenom, dest.data?.nom].filter(Boolean).join(' ');
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': cle, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: de, name: Deno.env.get('EXPEDITEUR_NOM') || m.nom || 'Conventions de stage' },
        to: [{ email: a, ...(nomDest ? { name: nomDest } : {}) }],
        ...(repondre ? { replyTo: { email: repondre, ...(m.nom ? { name: m.nom } : {}) } } : {}),
        subject: objet, textContent: texte, htmlContent: html,
      }),
    });
    if (!r.ok) return rep({ error: 'envoi', detail: (await r.text()).slice(0, 300) }, 502);
    return rep({ ok: true });
  } catch (e) {
    return rep({ error: 'erreur', detail: String(e).slice(0, 200) }, 500);
  }
});
