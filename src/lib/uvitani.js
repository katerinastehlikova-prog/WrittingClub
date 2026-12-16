// Uvítací e-mail pro nově schváleného člena. Světlý Budoár jako Ranní espresso (ramecRano, ochrana pro Gmail dark mode).
// Odesílá functions/sprava/uvitani.js hned po schválení ve /sprava/ (jde vypnout ve správě, záložka Členové).
import { osloveni } from './sklonovani.js';
import { ramecRano, tmavy, kapitalkyRano, tlacitkaRano, esc, PISMO, BARVY_RANO as R } from './email-ramec.js';

export const POPIS_FREKVENCE = {
  rano: 'Ranní espresso v 8:00',
  denne: 'Večerní šálek čaje ve 20:00',
  obe: 'ráno v 8:00 i večer ve 20:00',
  tydne: 'jen nedělní souhrn',
};

export const TIP = 'Nastav si budík na deset minut a piš bez mazání. Škrtat můžeš zítra. Dnešní verze má jediný úkol: existovat.';

// Oslovení v 5. pádě (Eva → Evo), viz sklonovani.js.
export const predmetUvitani = (jmeno) => `${jmeno ? `${osloveni(jmeno)}, jsi` : 'Jsi'} součástí komunity. Vítej v Krajce a chilli`;

/**
 * @param {object} o
 * @param {string} o.web       adresa webu bez lomítka na konci
 * @param {string} o.jmeno
 * @param {string} o.frekvence rano | denne | obe | tydne
 * @param {string} [o.odberUrl] odkaz na změnu frekvence (/odber/?t=…)
 * @param {string} [o.muzaUrl]  pozvánka „Přiveď múzu“
 * @param {string} [o.heslo]    heslo Za závěsem; prázdné = e-mail jen řekne, že heslo pošle kurátorka
 * @returns {{ predmet: string, html: string, text: string }}
 */
export function uvitaciEmail({ web, jmeno = '', frekvence = 'denne', odberUrl = '', muzaUrl = '', heslo = '' }) {
  const { kniha, tenke } = PISMO;
  const teMas = POPIS_FREKVENCE[frekvence] || POPIS_FREKVENCE.denne;
  const nadpis = (t) => `<div style="margin:38px 0 12px">${kapitalkyRano(t, 'karmin')}</div>`;
  const odstavec = (html, barva = 'inkoust') =>
    `<p style="margin:0 0 14px;font-family:${tenke};font-weight:300;font-size:16px;line-height:1.7;color:${R[barva]}">${html}</p>`;
  const t = (s, b = 'inkoust') => tmavy(s, b);
  const odkaz = (href, text) => `<a href="${esc(href)}" style="color:${R.karmin};text-decoration:underline">${text}</a>`;
  const polozka = (nazev, popis, vybrano) => `<tr>
      <td width="2" style="width:2px;${vybrano ? `background-color:${R.karmin};background-image:linear-gradient(${R.karmin},${R.karmin})` : `background-color:${R.linka};background-image:linear-gradient(${R.linka},${R.linka})`}">&nbsp;</td>
      <td style="padding:4px 0 14px 18px">
        <div style="font-family:${kniha};font-weight:500;font-size:21px;line-height:1.3;color:${R.inkoust}">${t(nazev)}${vybrano ? ` <span style="font-family:${tenke};font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:${R.karmin}">· tvoje volba</span>` : ''}</div>
        <div style="font-family:${tenke};font-weight:300;font-size:15px;line-height:1.6;color:${R.sediva}">${t(popis, 'sediva')}</div>
      </td></tr>`;

  const sekceZaves = heslo
    ? `${nadpis('Za závěsem · 18+')}
  ${odstavec(t('Lechtivější texty a středeční výzvy s chilli. Vstup chrání heslo:'))}
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 16px"><tr>
    <td style="padding:12px 22px;border:1px solid ${R.karmin};background-color:${R.papir};background-image:linear-gradient(${R.papir},${R.papir})">
      <span style="font-family:${kniha};font-weight:500;font-size:26px;letter-spacing:.06em;color:${R.inkoust}">${t(esc(heslo))}</span>
    </td></tr></table>
  ${odstavec(`${t('Nikomu ho nedávej, občas ho měníme a nové ti přijde e-mailem.')} ${odkaz(`${web}/vstup/`, 'Odhrnout závěs')}`, 'sediva')}`
    : `${nadpis('Za závěsem · 18+')}
  ${odstavec(t('Lechtivější texty a středeční výzvy s pepřem jsou pod heslem. To ti pošlu zvlášť.'), 'sediva')}`;

  const obsah = `
  <div style="text-align:center;margin:4px 0 22px">${kapitalkyRano('Vítej v klubu', 'karmin', 12)}</div>
  <div style="text-align:center;margin:0 0 18px;font-family:${kniha};font-weight:500;font-size:32px;line-height:1.2;color:${R.inkoust}">${t(`${jmeno ? `${esc(osloveni(jmeno))}, jsi` : 'Jsi'} součástí komunity.`)}</div>
  <p style="text-align:center;margin:0 0 30px;font-family:${kniha};font-weight:500;font-style:italic;font-size:20px;line-height:1.45;color:${R.sediva}">${t('Tady se píše každý den. Bez svolení, bez hodnocení, bez výmluv. Deset minut, ty a tvá slova.', 'sediva')}</p>

  ${nadpis('Kdy ti budeme psát')}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    ${polozka('Ranní espresso · 8:00', 'Pětiminutová rozcvička, než ti den sebere nadhled.', frekvence === 'rano')}
    ${polozka('Večerní šálek čaje · 20:00', 'Delší výzva ke psaní a novinky z klubu.', frekvence === 'denne')}
    ${polozka('Obojí', 'Ráno se rozehřeješ, večer to rozepíšeš.', frekvence === 'obe')}
  </table>
  ${odstavec(`${t(`Teď máš: ${teMas}.`, 'sediva')}${odberUrl ? ` ${odkaz(odberUrl, 'Změnit jedním klikem')}` : ''}`, 'sediva')}

  ${nadpis('Výzvy nejsou povinné')}
  ${odstavec(t('Piš i mimo ně. Povídku, báseň, deník postavy. Nebo seriál na pokračování: ve formuláři Poslat text zvol formu „Na pokračování“, dej sérii název a posílej díl po dílu. Na webu se poskládají za sebou.'))}

  ${nadpis('Dva knoflíky, které se budou hodit')}
  ${odstavec(`<b style="font-weight:600">${t('Dnes píšu')}</b> ${t('je veřejný slib. Klikneš, napíšeš jméno a na čem děláš, a v e-mailu klubu tě uvidí ostatní. Pak už se necouvá.')}`)}
  ${odstavec(`<b style="font-weight:600">${t('Poslat text')}</b> ${t('je formulář pro hotové kousky, bez účtu. Kurátorka si text přečte a vydá ho na webu. Když něco drhne, napíše ti.')}`)}
  <div style="text-align:center;margin:22px 0 4px">${tlacitkaRano(web)}</div>

  ${sekceZaves}

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:34px 0 0"><tr>
    <td width="2" style="width:2px;background-color:${R.karmin};background-image:linear-gradient(${R.karmin},${R.karmin})">&nbsp;</td>
    <td style="padding:6px 0 6px 22px">
      ${kapitalkyRano('Tip na první večer', 'karmin', 11)}
      <div style="margin-top:8px;font-family:${kniha};font-weight:500;font-style:italic;font-size:21px;line-height:1.4;color:${R.inkoust}">${t(TIP)}</div>
    </td>
  </tr></table>
  ${muzaUrl ? `<p style="margin:34px 0 0;text-align:center;font-family:${tenke};font-weight:300;font-size:14px;line-height:1.7;color:${R.sediva}">${t('Komu by to taky slušelo? Pošli mu', 'sediva')} ${odkaz(muzaUrl, 'svůj odkaz do klubu')}.</p>` : ''}
  <p style="margin:34px 0 0;font-family:${kniha};font-weight:500;font-style:italic;font-size:19px;line-height:1.5;color:${R.inkoust}">${t('Těším se na tvoje první slova.')}<br>${t('Kateřina z Krajky a chilli', 'sediva')}</p>`;

  const paticka = `${tmavy('Dostáváš to, protože tě kurátorka právě schválila do klubu. Na tenhle e-mail můžeš odpovědět.', 'svetla')}${odberUrl ? ` <a href="${esc(odberUrl)}" style="color:${R.svetla};text-decoration:underline">${tmavy('Změnit, kdy ti píšeme, nebo se odhlásit', 'svetla')}</a>` : ''}`;
  const html = ramecRano({ web, obsah, paticka, nahled: 'Tady se píše každý den. Bez svolení a bez výmluv.' });

  const text = [
    `${jmeno ? `${osloveni(jmeno)}, jsi` : 'Jsi'} součástí komunity. Vítej v Krajce a chilli.`,
    'Tady se píše každý den. Bez svolení, bez hodnocení, bez výmluv. Deset minut, ty a tvá slova.',
    `KDY TI BUDEME PSÁT\n- Ranní espresso v 8:00: pětiminutová rozcvička, než ti den sebere nadhled.\n- Večerní šálek čaje ve 20:00: delší výzva ke psaní a novinky z klubu.\n- Obojí: ráno se rozehřeješ, večer to rozepíšeš.\nTeď máš: ${teMas}.${odberUrl ? ` Změnit: ${odberUrl}` : ''}`,
    'VÝZVY NEJSOU POVINNÉ\nPiš i mimo ně. Povídku, báseň, deník postavy. Nebo seriál na pokračování: ve formuláři Poslat text zvol formu „Na pokračování“, dej sérii název a posílej díl po dílu.',
    `DVA KNOFLÍKY\nDnes píšu (${web}/dnes-pisu/): veřejný slib. Klikneš, napíšeš jméno a na čem děláš, a v e-mailu klubu tě uvidí ostatní.\nPoslat text (${web}/poslat/): formulář pro hotové kousky, bez účtu. Kurátorka text přečte a vydá na webu.`,
    heslo
      ? `ZA ZÁVĚSEM · 18+\nHeslo: ${heslo}\nNikomu ho nedávej, občas ho měníme. Vstup: ${web}/vstup/`
      : 'ZA ZÁVĚSEM · 18+\nSekce je pod heslem. To ti pošlu zvlášť.',
    `TIP NA PRVNÍ VEČER\n${TIP}`,
    ...(muzaUrl ? [`Komu by to taky slušelo? Pošli mu svůj odkaz do klubu: ${muzaUrl}`] : []),
    'Těším se na tvoje první slova.\nKateřina z Krajky a chilli',
  ].join('\n\n');

  return { predmet: predmetUvitani(jmeno), html, text };
}
