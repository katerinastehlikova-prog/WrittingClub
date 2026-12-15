import { presmeruj } from '../_lib.js';

// Musí odpovídat klicAutora() v src/lib/autori.ts.
function klic(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'anonym';
}

function b64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

async function gh(env, cesta, metoda = 'GET', telo, povol404 = false) {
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
  if (povol404 && r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${metoda} ${cesta}: ${r.status} ${await r.text()}`);
  return r.json();
}

// Uloží profil (a fotku) jako pull request. Kateřina ho schválí tlačítkem „Merge“.
export async function onRequestPost({ request, env }) {
  const f = await request.formData();
  if (f.get('adresa')) return presmeruj('/dekujeme/');

  const jmeno = String(f.get('jmeno') || '').trim().slice(0, 60);
  const bio = String(f.get('bio') || '').replace(/\r\n/g, '\n').trim().slice(0, 600);
  const email = String(f.get('email') || '').trim().slice(0, 120);
  let web = String(f.get('web') || '').trim().slice(0, 200);
  const foto = String(f.get('foto') || '').replace(/\s/g, '');

  if (!jmeno) return presmeruj('/muj-profil/?chyba=1');
  if (web && !/^https?:\/\/[^\s"<>]+$/i.test(web)) web = '';

  let fotoB64 = '';
  if (foto) {
    // Jen JPEG z prohlížeče (začíná bajty FF D8), max. cca 400 kB.
    if (foto.length > 550000 || !/^[A-Za-z0-9+/]+=*$/.test(foto) || !foto.startsWith('/9j/')) {
      return presmeruj('/muj-profil/?chyba=1');
    }
    fotoB64 = foto;
  }

  const k = klic(jmeno);
  const cestaMd = `src/content/autori/${k}.md`;
  const cestaFoto = `public/autori/${k}.jpg`;

  try {
    const repo = await gh(env, '');
    const zaklad = repo.default_branch;
    const ref = await gh(env, `/git/ref/heads/${zaklad}`);
    const staryMd = await gh(env, `/contents/${cestaMd}?ref=${zaklad}`, 'GET', undefined, true);
    const staraFoto = await gh(env, `/contents/${cestaFoto}?ref=${zaklad}`, 'GET', undefined, true);
    const maFoto = Boolean(fotoB64 || staraFoto);

    const obsah = [
      '---',
      `jmeno: ${JSON.stringify(jmeno)}`,
      ...(maFoto ? [`foto: "/autori/${k}.jpg"`] : []),
      ...(web ? [`web: ${JSON.stringify(web)}`] : []),
      '---',
      '',
      bio,
      '',
    ].join('\n');

    const vetev = `profil/${k}-${Math.random().toString(36).slice(2, 6)}`;
    await gh(env, '/git/refs', 'POST', { ref: `refs/heads/${vetev}`, sha: ref.object.sha });
    if (fotoB64) {
      await gh(env, `/contents/${cestaFoto}`, 'PUT', {
        message: `Fotka autora: ${jmeno}`,
        content: fotoB64,
        branch: vetev,
        ...(staraFoto ? { sha: staraFoto.sha } : {}),
      });
    }
    await gh(env, `/contents/${cestaMd}`, 'PUT', {
      message: `Profil autora: ${jmeno}`,
      content: b64(obsah),
      branch: vetev,
      ...(staryMd ? { sha: staryMd.sha } : {}),
    });
    const varovani = staryMd
      ? '\n\n> **Pozor: tento profil už existuje a PR ho přepíše.** Ověř, že ho posílá stejný člověk (třeba podle e-mailu).'
      : '';
    await gh(env, '/pulls', 'POST', {
      title: `${staryMd ? 'Úprava profilu' : 'Nový profil'}: ${jmeno}`,
      head: vetev,
      base: zaklad,
      body: `**Autor:** ${jmeno}\n**Kontakt:** ${email || '(nevyplněn)'}\n**Fotka:** ${fotoB64 ? 'nová' : staraFoto ? 'beze změny' : 'bez fotky'}${varovani}\n\nFotku a text zkontroluj v záložce *Files changed*. Schválení = **Merge**, zamítnutí = **Close**.`,
    });
  } catch (e) {
    console.error(e);
    return presmeruj('/muj-profil/?chyba=1');
  }
  return presmeruj('/dekujeme/?co=profil');
}
