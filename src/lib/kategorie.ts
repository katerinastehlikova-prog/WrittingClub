export const ZANRY = {
  'fantasy-a-scifi': { nazev: 'Fantasy a sci-fi', popis: 'Jiné světy, magie, budoucnost.' },
  'detektivka-a-napeti': { nazev: 'Detektivka a napětí', popis: 'Záhady, thrillery, horor.' },
  'romantika': { nazev: 'Romantika', popis: 'Láska a vztahy, smyslnost bez explicitních scén.' },
  'humor': { nazev: 'Humor', popis: 'Satira, fejetony, absurdní povídky.' },
  'za-zavesem': { nazev: 'Za závěsem', popis: 'Explicitní erotika. Jen pod heslem.' },
} as const;

export const FORMY = {
  'mikropovidka': 'Mikropovídka (do 300 slov)',
  'povidka': 'Povídka',
  'novela': 'Novela a delší próza',
  'na-pokracovani': 'Na pokračování',
  'poezie': 'Poezie',
  'denik-a-eseje': 'Deník a eseje',
} as const;

export type Zanr = keyof typeof ZANRY;
export type Forma = keyof typeof FORMY;
export const VEREJNE_ZANRY = (Object.keys(ZANRY) as Zanr[]).filter((z) => z !== 'za-zavesem');
