import { presmeruj, ulozZaZavesem } from '../_lib.js';
import { vyzvaZVolby, radkyVyzvy } from '../_vyzva.js';

const ZANRY = ['fantasy-a-scifi', 'detektivka-a-napeti', 'romantika', 'humor', 'za-zavesem'];
const FORMY = ['mikropovidka', 'povidka', 'novela', 'na-pokracovani', 'poezie', 'denik-a-eseje'];

function slug(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'text';
}

function b64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

async function gh(env, cesta, metoda = 'GET', telo) {
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${cesta}`, {
    method: metoda,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'krajka-a-chilli-web',
      'Content-Type': 'application/json',
    },
    body: telo ? JSON.stringify(telo) : undefined,
  });
  if (!r.ok) {
    const chyba = new Error(`GitHub ${metoda} ${cesta}: ${r.status} ${await r.text()}`);
    chyba.status = r.status;
    throw chyba;
  }
  return r.json();
}

// Uloží text jako pull request. Kateřina ho schválí tlačítkem „Merge“ na GitHubu.
export async function onRequestPost({ request, env }) {
  const f = await request.formData();
  if (f.get('web')) return presmeruj('/dekujeme/'); // spam do medového hrnce

  const nazev = String(f.get('nazev') || '').trim().slice(0, 120);
  const autor = String(f.get('autor') || '').trim().slice(0, 60);
  const email = String(f.get('email') || '').trim().slice(0, 120);
  const perex = String(f.get('perex') || '').trim().slice(0, 240);
  const upozorneni = String(f.get('upozorneni') || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const zanr = String(f.get('zanr') || '');
  const forma = String(f.get('forma') || '');
  const text = String(f.get('text') || '').replace(/\r\n/g, '\n').trim().slice(0, 300000);
  const serie = String(f.get('serie') || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  const dilCislo = parseInt(String(f.get('dil') || ''), 10);
  const dil = serie && dilCislo >= 1 && dilCislo <= 999 ? dilCislo : null;
  const vyzvaDne = f.get('vyzvaDne') === 'ano';
  // Odpověď na konkrétní výzvu: text dopočítá server z volby (dnešní nebo včerejší ráno/večer).
  const vyzva = vyzvaDne ? vyzvaZVolby(f.get('vyzvaVolba')) : null;

  if (!nazev || !autor || !text || !ZANRY.includes(zanr) || !FORMY.includes(forma)) {
    return presmeruj('/poslat/?chyba=pole');
  }

  const pocetSlov = (text.match(/\S+/g) || []).length;
  const datum = new Date().toISOString().slice(0, 10);
  const id = `${datum}-${slug(nazev)}-${Math.random().toString(36).slice(2, 6)}`;
  const obsah = [
    '---',
    `nazev: ${JSON.stringify(nazev)}`,
    `autor: ${JSON.stringify(autor)}`,
    `zanr: ${zanr}`,
    `forma: ${forma}`,
    `datum: ${datum}`,
    `vyzvaDne: ${vyzvaDne}`,
    ...radkyVyzvy(vyzva),
    ...(perex ? [`perex: ${JSON.stringify(perex)}`] : []),
    ...(serie ? [`serie: ${JSON.stringify(serie)}`] : []),
    ...(dil ? [`dil: ${dil}`] : []),
    ...(upozorneni ? [`upozorneni: ${JSON.stringify(upozorneni)}`] : []),
    '---',
    '',
    text,
    '',
  ].join('\n');

  // Za závěsem nejde do GitHubu (jeho pravidla zakazují explicitní obsah): uloží se do Cloudflare KV
  // a Kateřina ho schválí na /sprava/.
  if (zanr === 'za-zavesem') {
    if (f.get('dospely') !== 'ano') return presmeruj('/poslat/?chyba=vek');
    try {
      await ulozZaZavesem(env, {
        id, nazev, autor, email, perex, upozorneni, forma, serie, dil, vyzvaDne, ...(vyzva || {}), datum, slov: pocetSlov, text,
      });
    } catch (e) {
      console.error('Za závěsem: uložení do KV selhalo', e);
      return presmeruj('/poslat/?chyba=ulozeni');
    }
    return presmeruj('/dekujeme/');
  }

  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) {
    console.error('Chybí proměnná GITHUB_TOKEN nebo GITHUB_REPO v Cloudflare Pages.');
    return presmeruj('/poslat/?chyba=nastaveni');
  }

  try {
    const repo = await gh(env, '');
    const zaklad = repo.default_branch;
    const ref = await gh(env, `/git/ref/heads/${zaklad}`);
    const vetev = `text/${id}`;
    await gh(env, '/git/refs', 'POST', { ref: `refs/heads/${vetev}`, sha: ref.object.sha });
    await gh(env, `/contents/src/content/texty/${id}.md`, 'PUT', {
      message: `Nový text: ${nazev} (${autor})`,
      content: b64(obsah),
      branch: vetev,
    });
    await gh(env, '/pulls', 'POST', {
      title: `Nový text: ${nazev}`,
      head: vetev,
      base: zaklad,
      body: `**Autor:** ${autor}\n**Kontakt:** ${email || '(nevyplněn)'}\n**Žánr:** ${zanr} · **Forma:** ${forma}\n**Slov:** ${pocetSlov}\n**Série:** ${serie ? `${serie}${dil ? `, díl ${dil}` : ''}` : '(samostatný text)'}\n**Upozornění na obsah:** ${upozorneni || '(žádné)'}\n**Výzva:** ${vyzva ? `${vyzva.vyzva} (${vyzva.vyzvaDatum}, ${vyzva.vyzvaTyp === 'rano' ? 'ráno' : 'večer'})` : '(žádná)'}\n\nSchvaluj na webu v /sprava/ (náhled, úprava, e-mail autorovi). Na GitHubu nic klikat nemusíš.\n\n<!-- meta: ${JSON.stringify({ nazev, autor, email, zanr, forma, slov: pocetSlov, serie, dil, perex, upozorneni, ...(vyzva || {}) }).replace(/>/g, '\\u003e')} -->`,
    });
  } catch (e) {
    console.error('Odeslání textu na GitHub selhalo', e);
    // Kód pomůže kurátorce poznat příčinu: 401 = neplatný token, 403 = token nemá práva, 404 = token nevidí repozitář.
    return presmeruj(`/poslat/?chyba=github&kod=${e.status || 0}`);
  }
  return presmeruj('/dekujeme/');
}
