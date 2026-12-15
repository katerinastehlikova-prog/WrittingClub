// Společný rám e-mailů klubu: noční Budoár (jako web v černé verzi).
// Používá ho večerní e-mail (scripts/vecerni-email.mjs) i e-maily autorům ze správy (functions/sprava/fronta.js).
//
// Proč to vypadá takhle složitě:
// - Logo a tlačítka jsou obrázky (public/email/, generuje scripts/email-hlavicka.mjs): Gmail neumí webová písma
//   a v tmavém režimu na iPhonu přebarvuje text i pozadí, obrázky nechává být.
// - Tmavé pozadí má navíc background-image s gradientem: Gmail na iOS jinak tmavé pozadí převrátí na světlé.
// - Světlý text je obalený dvěma spany s mix-blend-mode (třídy gs/gd, platí jen v Gmailu přes „u + .body“):
//   Gmail ho převrátí na tmavý a blend ho vrátí zpátky na světlý. Jinde se nic neděje.

export const BARVY = {
  noc: '#0b0b0c',
  inkoust: '#ede6dc',
  sediva: '#a59e95',
  svetla: '#7d776f',
  linka: '#2a2828',
  karmin: '#d4142a',
  karminText: '#e8384c', // karmín pro text na černé (čitelnější než #d4142a)
};
const B = BARVY;

export const PISMO = {
  tenke: "'Josefin Sans','Helvetica Neue',Helvetica,Arial,sans-serif",
  kniha: "'Cormorant Garamond',Georgia,'Times New Roman',serif",
};

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Světlý text odolný proti převrácení v Gmailu.
export const svetly = (html) => `<span class="gs"><span class="gd">${html}</span></span>`;

// Pozadí, které Gmail nepřebarví.
export const pozadi = (barva) => `background-color:${barva};background-image:linear-gradient(${barva},${barva})`;

// Malé kapitálky s prostrkáním (jako menu a štítky na webu).
export const kapitalky = (text, barva = B.sediva, velikost = 11) =>
  `<div style="font-family:${PISMO.tenke};font-weight:300;font-size:${velikost}px;letter-spacing:.3em;text-transform:uppercase;color:${barva};line-height:1.6">${barva === B.karminText || barva === B.karmin ? text : svetly(text)}</div>`;

// Odkaz-tlačítko jako obrázek (alt se ukáže, když jsou obrázky vypnuté).
export const tlacitko = (web, href, soubor, text, sirka) =>
  `<a href="${esc(href)}" style="display:inline-block;text-decoration:none;margin:0 10px 12px 0"><img src="${esc(web)}/email/${soubor}.png" width="${sirka}" height="44" alt="${esc(text)}" style="display:block;border:0;height:44px;width:${sirka}px;font-family:${PISMO.tenke};font-size:13px;letter-spacing:.2em;text-transform:uppercase;color:${B.karminText}"></a>`;

export const tlacitkaVecer = (web) =>
  tlacitko(web, `${web}/dnes-pisu/`, 'dnes-pisu', 'Dnes píšu', 145) + tlacitko(web, `${web}/poslat/`, 'poslat-text', 'Poslat text', 168);

// Prostý text → odstavce (pro e-maily ze správy).
export const odstavce = (text) =>
  String(text ?? '').trim().split(/\n{2,}/).map((p) =>
    `<p style="margin:0 0 16px;font-family:${PISMO.tenke};font-weight:300;font-size:16px;line-height:1.7;color:${B.inkoust}">${svetly(esc(p).replace(/\n/g, '<br>'))}</p>`).join('');

// Písma z vlastního webu (Apple Mail, iOS Mail; Gmail je ignoruje a vezme záložní).
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
function pisma(web) {
  const ff = (rodina, soubor, vaha, styl) => [['latin', LATIN], ['latin-ext', LATIN_EXT]].map(([sada, rozsah]) =>
    `@font-face{font-family:'${rodina}';font-style:${styl};font-weight:${vaha};src:url(${web}/email/pisma/${soubor.replace('SADA', sada)}.woff2) format('woff2');unicode-range:${rozsah}}`).join('\n');
  return [
    ff('Cormorant Garamond', 'cormorant-garamond-SADA-500-normal', 500, 'normal'),
    ff('Cormorant Garamond', 'cormorant-garamond-SADA-500-italic', 500, 'italic'),
    ff('Josefin Sans', 'josefin-sans-SADA-300-normal', 300, 'normal'),
  ].join('\n');
}

/**
 * Celý e-mail.
 * @param {object} o
 * @param {string} o.web      adresa webu bez lomítka na konci (obrázky a odkazy)
 * @param {string} o.obsah    HTML obsahu
 * @param {string} [o.paticka] HTML patičky (bez obalu)
 * @param {string} [o.nahled]  skrytý text náhledu v seznamu e-mailů
 */
export function ramec({ web, obsah, paticka = '', nahled = '' }) {
  return `<!doctype html>
<html lang="cs" style="color-scheme:dark;supported-color-schemes:dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<style>
${pisma(web)}
  :root { color-scheme: dark; supported-color-schemes: dark; }
  body { margin:0; padding:0; }
  a { color:${B.karminText}; }
  u + .body .gs { background:#000; mix-blend-mode:screen; }
  u + .body .gd { background:#000; mix-blend-mode:difference; }
  @media (max-width:600px) { .obsah { padding-left:22px !important; padding-right:22px !important; } }
</style>
</head>
<body class="body" style="margin:0;padding:0;${pozadi(B.noc)}"><u></u>
${nahled ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(nahled)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${B.noc}" style="${pozadi(B.noc)}">
<tr><td align="center" style="${pozadi(B.noc)}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;${pozadi(B.noc)}">
    <tr><td style="padding:0;${pozadi(B.noc)}"><a href="${esc(web)}/" style="text-decoration:none"><img src="${esc(web)}/email/hlavicka.jpg" width="560" alt="Krajka &amp; Chilli" style="display:block;width:100%;max-width:560px;height:auto;border:0;font-family:${PISMO.tenke};font-size:20px;letter-spacing:.3em;color:${B.inkoust};text-transform:uppercase;text-align:center"></a></td></tr>
    <tr><td class="obsah" style="padding:8px 36px 8px;${pozadi(B.noc)};color:${B.inkoust}">
      ${obsah}
    </td></tr>
    <tr><td class="obsah" style="padding:28px 36px 40px;${pozadi(B.noc)}">
      <div style="height:1px;line-height:1px;font-size:0;${pozadi(B.linka)};margin-bottom:22px">&nbsp;</div>
      <div style="font-family:${PISMO.tenke};font-weight:300;font-size:12px;line-height:1.7;color:${B.svetla}">${svetly(`Krajka &amp; Chilli · klub, kde se večer píše.${paticka ? `<br>${paticka}` : ''}`)}</div>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

// Večerní šálek čaje / nedělní souhrn.
// mesic = { nazev, tema, popis, url } jen 1. den v měsíci (nová sada výzev), zavesStreda = ve středu odkaz na variantu za závěsem.
export function vecerniEmail({ web, vyzva, datum, tydenni = false, odberUrl = '', nove = [], pisou = [], zavesNove = 0, mesic = null, zavesStreda = false }) {
  const { kniha, tenke } = PISMO;
  const tvar = (n) => (n === 1 ? 'nový text' : n < 5 ? 'nové texty' : 'nových textů');
  const nadpis = (t) => `<div style="margin:36px 0 12px">${kapitalky(t, B.karminText)}</div>`;
  const sekceNove = nove.length
    ? nadpis(tydenni ? 'Tento týden na webu' : 'Nově na webu') + nove.map((t) =>
        `<div style="margin:0 0 14px"><a href="${esc(t.url)}" style="font-family:${kniha};font-weight:500;font-size:21px;line-height:1.3;color:${B.karminText};text-decoration:none">${esc(t.nazev || 'Bez názvu')}</a>${t.autor ? kapitalky(esc(t.autor), B.svetla, 10) : ''}</div>`).join('')
    : '';
  const sekceZaves = zavesNove
    ? `<p style="margin:28px 0 0;font-family:${kniha};font-weight:500;font-style:italic;font-size:19px;line-height:1.5;color:${B.sediva}">${svetly(`Za závěsem ${zavesNove === 1 ? 'přibyl' : zavesNove < 5 ? 'přibyly' : 'přibylo'} ${zavesNove} ${tvar(zavesNove)}.`)} <a href="${esc(web)}/za-zavesem/" style="color:${B.karminText}">Nahlédnout</a></p>`
    : '';
  const sekcePisou = pisou.length
    ? nadpis(tydenni ? 'Tento týden psali' : 'Včera večer psali') + pisou.map((p) =>
        `<div style="margin:0 0 8px;font-family:${tenke};font-weight:300;font-size:15px;line-height:1.6;color:${B.inkoust}">${svetly(`${esc(p.jmeno)}${p.co ? ` <span style="color:${B.sediva}">· ${esc(p.co)}</span>` : ''}`)}</div>`).join('')
    : '';
  const sekceMesic = mesic
    ? `<div style="margin:30px 0 0;text-align:center">${kapitalky(`Nové výzvy · ${esc(mesic.nazev)}`, B.karminText, 11)}
      <div style="margin-top:8px;font-family:${kniha};font-weight:500;font-size:24px;line-height:1.3;color:${B.inkoust}">${svetly(esc(mesic.tema))}</div>
      <p style="margin:8px 0 0;font-family:${kniha};font-style:italic;font-size:17px;line-height:1.5;color:${B.sediva}">${svetly(esc(mesic.popis))} <a href="${esc(mesic.url)}" style="color:${B.karminText}">Celý měsíc výzev</a></p></div>`
    : '';
  const sekceStreda = zavesStreda
    ? `<p style="margin:22px 0 0;text-align:center;font-family:${kniha};font-style:italic;font-size:17px;line-height:1.5;color:${B.sediva}">${svetly('Středa: za závěsem má dnešní výzva lechtivější variantu.')} <a href="${esc(web)}/za-zavesem/" style="color:${B.karminText}">Odhrnout</a></p>`
    : '';
  const paticka = odberUrl
    ? `<a href="${esc(odberUrl)}" style="color:${B.svetla};text-decoration:underline">Změnit frekvenci nebo se odhlásit</a>`
    : 'Nechceš už? Odpověz na tenhle e-mail slovem „odhlásit“.';
  const obsahHtml = `
  <div style="text-align:center;margin:4px 0 26px">${kapitalky(tydenni ? 'Nedělní souhrn' : 'Večerní šálek čaje', B.inkoust, 12)}${kapitalky(esc(datum), B.sediva, 10)}</div>
  <p style="text-align:center;margin:0 0 26px;font-family:${kniha};font-weight:500;font-style:italic;font-size:19px;line-height:1.4;color:${B.sediva}">${svetly('Zastav se. Deset minut, ty a jedna věta.')}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="2" style="width:2px;${pozadi(B.karmin)}">&nbsp;</td>
    <td style="padding:6px 0 6px 22px;${pozadi(B.noc)}">
      ${kapitalky(tydenni ? 'Výzva na tento večer' : 'Výzva dne', B.karminText, 11)}
      <div style="margin-top:8px;font-family:${kniha};font-weight:500;font-size:27px;line-height:1.3;color:${B.inkoust}">${svetly(esc(vyzva))}</div>
    </td>
  </tr></table>
  ${sekceStreda}${sekceMesic}
  <div style="text-align:center;margin:34px 0 4px">${tlacitkaVecer(web)}</div>
  ${sekceNove}${sekceZaves}${sekcePisou}`;
  return ramec({ web, obsah: obsahHtml, paticka: `Dostáváš to jako člen klubu. ${paticka}`, nahled: vyzva });
}
