// 5. pád (oslovení) pro křestní jména: Eva → Evo, Petr → Petře, Tomáš → Tomáši, Marek → Marku.
// Jedno slovo z písmen, nebo jméno + příjmení (pak jen křestní). Pseudonymy („Černá vdova“) a cokoli
// neobvyklého nechává beze změny: lepší „Černá vdova, jsi uvnitř“ než zkomolené jméno.
const SOUHLASKY = 'bcčdďfghjklmnňpqrřsštťvwxzž';

const VYJIMKY = {
  karel: 'Karle', pavel: 'Pavle', havel: 'Havle',
  ruth: 'Ruth', edith: 'Edith', judith: 'Judith',
};

export function osloveni(jmeno) {
  const cele = String(jmeno ?? '').trim().replace(/\s+/g, ' ');
  // Jméno a příjmení („Klára Vítaná“, obě velkým) → jen křestní: „Kláro“. Pseudonym („Černá vdova“) beze změny.
  const slova = cele.split(' ');
  const j = slova.length === 2 && slova.every((s) => /^\p{Lu}\p{Ll}+$/u.test(s)) ? slova[0] : cele;
  if (!/^\p{L}{2,}$/u.test(j)) return cele;
  const m = j.toLowerCase();
  const velke = (s) => (j === j.toUpperCase() ? s.toUpperCase() : s);
  if (VYJIMKY[m]) return velke(VYJIMKY[m]);
  const zaklad = j.slice(0, -1), konec = m.slice(-1), pred = m.slice(-2, -1);
  // Ženská (a některá mužská) jména na -a: Eva → Evo, Honza → Honzo
  if (konec === 'a') return zaklad + velke('o');
  // Samohláska na konci: Marie, Lucie, Jiří, Nikki, Hugo → beze změny
  if (!SOUHLASKY.includes(konec)) return j;
  // -něk/-těk/-děk → -ňku/-ťku/-ďku: Zdeněk → Zdeňku
  const mekke = { n: 'ň', t: 'ť', d: 'ď' };
  if (/[ntd]ěk$/.test(m) && m.length > 4) return j.slice(0, -3) + velke(mekke[m.slice(-3, -2)] + 'ku');
  // -ek → -ku: Marek → Marku, Radek → Radku
  if (m.endsWith('ek') && m.length > 3) return j.slice(0, -2) + velke('ku');
  // Souhláska + r → ře: Petr → Petře; samohláska + r → re: Igor → Igore
  if (konec === 'r') return SOUHLASKY.includes(pred) ? zaklad + velke('ře') : j + velke('e');
  // -el → -eli: Marcel → Marceli, Daniel → Danieli (Karel, Pavel jsou ve výjimkách)
  if (m.endsWith('el')) return j + velke('i');
  // k, h, g, ch → u: Vojtěch → Vojtěchu, Luk → Luku
  if ('khg'.includes(konec)) return j + velke('u');
  // Měkké a sykavky → i: Tomáš → Tomáši, Ondřej → Ondřeji, Max → Maxi, Mikuláš → Mikuláši
  if ('šžčřcjsxzť'.includes(konec)) return j + velke('i');
  // Ostatní tvrdé → e: Jan → Jane, Adam → Adame, Martin → Martine, Michal → Michale
  return j + velke('e');
}
