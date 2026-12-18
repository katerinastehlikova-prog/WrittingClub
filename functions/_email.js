// Odeslání jednoho e-mailu přes Resend z Cloudflare (e-maily autorům i uvítání nových členů).
// Hlídá společný denní limit: Resend Free má 100/den dohromady s ranním a večerním e-mailem.
export const LIMIT_EMAILU = 20;
const uloziste = (env) => env.PISU || env.ZAVES;
const dnes = () => new Date().toISOString().slice(0, 10);
export const emailZapnuty = (env) => Boolean(env.RESEND_API_KEY && env.ODESILATEL);
export const platnyEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || ''));
// „vecer@posta.krajkachilli.cz“ nebo „Krajka a chilli <vecer@posta.krajkachilli.cz>“
const platnyOdesilatel = (s) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$|^[^<>]*<[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>$/.test(String(s || '').trim());

const NAPOVEDA = {
  400: 'Resend odmítl obsah e-mailu.',
  401: 'Chybí nebo nesedí RESEND_API_KEY v Cloudflare Pages.',
  403: 'Klíč nesmí posílat z této adresy, nebo doména odesílatele není v Resendu ověřená. Zkontroluj ODESILATEL (musí končit @posta.krajkachilli.cz) a RESEND_API_KEY v Cloudflare Pages.',
  422: 'Nesedí formát odesílatele, příjemce nebo adresy pro odpověď. Zkontroluj ODESILATEL a ODPOVEDI_NA v Cloudflare Pages.',
  429: 'Resend hlásí limit (moc e-mailů naráz nebo za den). Zkus to za chvíli.',
};

// Srozumitelný důvod chyby z odpovědi Resendu: HTTP kód, jeho zpráva, nápověda. Bez tajných hodnot.
export function duvodResendu(status, telo) {
  let zprava = '';
  try { const j = JSON.parse(telo); zprava = j.message || j.error || j.name || ''; } catch { zprava = String(telo || ''); }
  zprava = String(zprava).replace(/re_[A-Za-z0-9_]{6,}/g, 're_…').replace(/\s+/g, ' ').trim().slice(0, 300);
  const napoveda = NAPOVEDA[status] || (status >= 500 ? 'Výpadek na straně Resendu, zkus to za chvíli.' : '');
  return `HTTP ${status}${zprava ? `: ${zprava.replace(/\.$/, '')}` : ''}.${napoveda ? ` ${napoveda}` : ''}`;
}

export async function odeslanoDnes(env) {
  const kv = uloziste(env);
  return kv ? Number(await kv.get(`emaily:${dnes()}`)) || 0 : 0;
}

// → 'odeslano' | 'bez-emailu' | 'vypnuto' | 'limit' | 'chyba'
// Volitelný objekt info: při chybě do něj dáme info.duvod (co přesně se pokazilo).
export async function posliEmail(env, { komu, predmet, text, html }, info = {}) {
  if (!platnyEmail(komu)) return 'bez-emailu';
  if (!emailZapnuty(env)) return 'vypnuto';
  if (!platnyOdesilatel(env.ODESILATEL)) {
    info.duvod = 'ODESILATEL v Cloudflare Pages nemá platný tvar. Má být: Krajka a chilli <vecer@posta.krajkachilli.cz>';
    return 'chyba';
  }
  const pocet = await odeslanoDnes(env);
  if (pocet >= LIMIT_EMAILU) return 'limit';
  const odpovedi = String(env.ODPOVEDI_NA || '').trim();
  let r;
  try {
    r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${String(env.RESEND_API_KEY).trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: String(env.ODESILATEL).trim(),
        to: [komu],
        subject: String(predmet || 'Krajka & chilli').slice(0, 200),
        text,
        ...(html ? { html } : {}),
        ...(odpovedi ? { reply_to: odpovedi } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    console.error('Resend', e);
    info.duvod = e?.name === 'TimeoutError' ? 'Resend neodpověděl do 15 s, zkus to znovu.' : `Nepovedlo se spojit s Resendem (${e?.name || 'chyba sítě'}).`;
    return 'chyba';
  }
  if (!r.ok) {
    const telo = await r.text().catch(() => '');
    console.error('Resend', r.status, telo);
    info.duvod = duvodResendu(r.status, telo);
    return 'chyba';
  }
  await uloziste(env)?.put(`emaily:${dnes()}`, String(pocet + 1), { expirationTtl: 60 * 60 * 48 });
  return 'odeslano';
}
