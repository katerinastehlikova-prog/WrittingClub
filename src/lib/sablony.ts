// Šablony e-mailů autorům ze /sprava/. Klidně je přepiš: {jmeno}, {nazev}, {odkaz} a {poslat} se doplní samy.
// Řádek v [hranatých závorkách] je místo pro tvou osobní větu. Dokud tam zůstane, správa tě před odesláním upozorní.

export type Akce = 'schvalit' | 'vratit' | 'zamitnout';

export const SABLONY: Record<Akce, { predmet: string; telo: string }> = {
  schvalit: {
    predmet: 'Tvůj text „{nazev}“ je venku',
    telo: `Ahoj {jmeno},

díky za „{nazev}“. Právě jsem ho vydala, za pár minut bude na webu:
{odkaz}

[Sem napiš jednu větu, co tě na textu chytlo.]

Těším se na další. Piš dál, klidně každý večer.

kurátorka
Krajka a chilli`,
  },
  vratit: {
    predmet: 'K textu „{nazev}“: jedna úprava a vydám ho',
    telo: `Ahoj {jmeno},

díky za „{nazev}“. Moc se mi líbí a skoro je hotový. Než ho vydám, poprosím o úpravu:

[Sem napiš, co upravit. Konkrétně a laskavě, třeba: „Zkrať úvod na polovinu, ať se rychleji dostaneme k jádru.“]

Upravenou verzi pošli znovu přes formulář:
{poslat}

kurátorka
Krajka a chilli`,
  },
  zamitnout: {
    predmet: 'K textu „{nazev}“',
    telo: `Ahoj {jmeno},

díky, že jsi poslal(a) „{nazev}“. Tentokrát ho nevydám.

[Sem napiš proč, jednou větou. Třeba: „Nesedí do žádného z našich žánrů.“]

Budu ráda za další text. Výzva dne čeká na webu každý den.

kurátorka
Krajka a chilli`,
  },
};

export function vypln(sablona: string, hodnoty: Record<string, string>): string {
  return sablona.replace(/\{(\w+)\}/g, (cele, klic) => hodnoty[klic] ?? cele);
}

export const maZavorku = (text: string) => /\[Sem napiš[^\]]*\]/.test(text);
