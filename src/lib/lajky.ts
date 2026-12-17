// Tlačítko „Líbí se mi“. Lajk si pamatuje prohlížeč (localStorage), počet je na serveru.
const PAMET = 'kac_lajky';

function pamet(): string[] {
  try { return JSON.parse(localStorage.getItem(PAMET) || '[]'); } catch { return []; }
}
function zapamatuj(klic: string) {
  const p = pamet();
  if (!p.includes(klic)) { p.push(klic); try { localStorage.setItem(PAMET, JSON.stringify(p.slice(-1000))); } catch {} }
}

function zapomen(klic: string) {
  try { localStorage.setItem(PAMET, JSON.stringify(pamet().filter((k) => k !== klic))); } catch {}
}

// Záloha, když prohlížeč fetch nepustí (blokátor, vestavěný prohlížeč): obyčejný formulář do skrytého rámu.
// Stránka se nikam nepřesune, odpověď jen nepřečteme. Server formulář přijme jen z vlastního webu.
function posliFormularem(api: string, id: string, zpet: boolean): Promise<void> {
  return new Promise((hotovo) => {
    const ram = document.createElement('iframe');
    ram.name = `lajk-${Date.now()}`; ram.hidden = true;
    const form = document.createElement('form');
    form.method = 'POST'; form.action = api; form.target = ram.name; form.hidden = true;
    for (const [k, v] of [['id', id], ['zpet', zpet ? '1' : '0']]) {
      const i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; form.append(i);
    }
    const uklid = () => { hotovo(); setTimeout(() => { ram.remove(); form.remove(); }, 0); };
    document.body.append(ram, form);
    // Až po vložení: prázdný rám hned po vložení „načte“ about:blank a to by ho uklidilo dřív, než formulář odejde.
    ram.addEventListener('load', uklid, { once: true });
    setTimeout(uklid, 8000);
    form.submit();
  });
}

export function zapojLajk(tlacitko: HTMLButtonElement, id: string) {
  const api = tlacitko.dataset.api || '/api/lajky';
  const klic = `${api}|${id}`;
  const pocet = tlacitko.querySelector('.pocet')!;
  const popis = tlacitko.querySelector('.popis')!;
  const srdce = tlacitko.querySelector('.srdce')!;
  const nastav = (n: number | null, moje: boolean) => {
    if (n !== null) pocet.textContent = n > 0 ? String(n) : '';
    tlacitko.setAttribute('aria-pressed', String(moje));
    srdce.textContent = moje ? '♥' : '♡';
    popis.textContent = moje ? 'Líbí se ti' : 'Líbí se mi';
    tlacitko.title = moje ? 'Klikni znovu a lajk vezmeš zpět' : 'Nebo dvakrát klikni do textu';
  };
  // Když to neprojde ani formulářem, řekneme to. Dřív se tlačítko potichu vrátilo a vypadalo rozbitě.
  let casovac: ReturnType<typeof setTimeout> | undefined;
  const selhalo = (pred: number, moje: boolean) => {
    nastav(pred, moje);
    popis.textContent = 'Nevyšlo to. Zkus znovu.';
    clearTimeout(casovac);
    casovac = setTimeout(() => nastav(null, pamet().includes(klic)), 4000);
  };
  nastav(null, pamet().includes(klic));
  tlacitko.hidden = false;

  const posli = (zpet: boolean) => fetch(api, {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(zpet ? { id, zpet: true } : { id }),
  });
  let bezi = false;
  // zpet = false: lajk, true: odlajkování
  const akce = async (zpet: boolean) => {
    if (bezi || pamet().includes(klic) !== zpet) return;
    bezi = true;
    clearTimeout(casovac);
    const pred = Number(pocet.textContent) || 0;
    const odhad = Math.max(0, pred + (zpet ? -1 : 1));
    nastav(odhad, !zpet);
    const hotovo = (n: number) => { if (zpet) zapomen(klic); else zapamatuj(klic); nastav(n, !zpet); };
    try {
      let r: Response | null = null;
      try {
        r = await posli(zpet).catch(async () => { await new Promise((ok) => setTimeout(ok, 800)); return posli(zpet); });
      } catch (chyba) {
        console.warn('Lajk: fetch selhal, posílám formulářem', chyba);
        await posliFormularem(api, id, zpet);
        hotovo(odhad);
        return;
      }
      const d = await r.json().catch(() => ({}));
      if (r.ok || (r.status === 429 && !zpet)) { hotovo(d.n ?? odhad); return; }
      selhalo(pred, zpet);
    } catch { selhalo(pred, zpet); } finally { bezi = false; }
  };
  const lajkni = () => akce(false);
  // Počet ze serveru načteme na pozadí, ať tlačítko i dvojklik fungují hned.
  fetch(`${api}?id=${encodeURIComponent(id)}`, { credentials: 'same-origin' })
    .then(async (r) => { if (r.ok && !bezi) nastav((await r.json())[id] ?? 0, pamet().includes(klic)); })
    .catch(() => {});
  tlacitko.addEventListener('click', () => akce(pamet().includes(klic)));

  // Dvojklik (na mobilu dvojťuk) kamkoli do textu = lajk, jako na Instagramu. Srdce vyskočí v místě kliknutí.
  const plocha = tlacitko.closest('article');
  if (!plocha) return;
  const mimo = (t: EventTarget | null) => t instanceof Element && Boolean(t.closest('a, button, input, textarea, select, dialog, summary'));
  let naposled = 0;
  const dvojklik = (x: number, y: number) => {
    const ted = Date.now();
    if (ted - naposled < 600) return; // dvojťuk a následný dblclick téhož gesta jen jednou
    naposled = ted;
    window.getSelection()?.removeAllRanges(); // dvojklik označí slovo, to tu nechceme
    srdceNa(x, y);
    lajkni();
  };
  plocha.addEventListener('dblclick', (e) => { if (!mimo(e.target)) dvojklik(e.clientX, e.clientY); });
  let tuk = { cas: 0, x: 0, y: 0 };
  plocha.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch' || mimo(e.target)) return;
    const blizko = Math.abs(e.clientX - tuk.x) < 40 && Math.abs(e.clientY - tuk.y) < 40;
    if (e.timeStamp - tuk.cas < 350 && blizko) { tuk.cas = 0; dvojklik(e.clientX, e.clientY); }
    else tuk = { cas: e.timeStamp, x: e.clientX, y: e.clientY };
  });
}

function srdceNa(x: number, y: number) {
  const s = document.createElement('span');
  s.className = 'lajk-srdce';
  s.textContent = '♥';
  s.setAttribute('aria-hidden', 'true');
  s.style.left = `${x}px`;
  s.style.top = `${y}px`;
  document.body.append(s);
  s.addEventListener('animationend', () => s.remove());
  setTimeout(() => s.remove(), 1500);
}
