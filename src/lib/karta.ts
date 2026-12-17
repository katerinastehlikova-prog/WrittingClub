// Karta „Moje věta“: obrázek 1080 × 1350 (formát pro Instagram) s jednou větou z veřejného textu.
// Kreslí se v prohlížeči do <canvas>, nic se neposílá na server. Pro Za závěsem se nepoužívá.
export const SIRKA = 1080;
export const VYSKA = 1350;
export const MAX_ZNAKU = 220;

const B = { pozadi: '#faf7f3', inkoust: '#1b1a1f', sediva: '#6d6870', karmin: '#b3122b', linka: '#e2dbd4' };

/** První rozumně dlouhá věta textu (40–220 znaků), jinak začátek textu zkrácený na celé slovo. */
export function vychoziVeta(text: string): string {
  const cisty = text.replace(/\s+/g, ' ').trim();
  const vety = cisty.match(/[^.!?…]+[.!?…]+["“”«»]?/g) || [];
  const dobra = vety.map((v) => v.trim()).find((v) => v.length >= 40 && v.length <= MAX_ZNAKU);
  if (dobra) return dobra;
  return zkrat(cisty, MAX_ZNAKU);
}

export function zkrat(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const rez = t.slice(0, max - 1);
  const mezera = rez.lastIndexOf(' ');
  return `${(mezera > max * 0.6 ? rez.slice(0, mezera) : rez).replace(/[\s,;:–-]+$/, '')}…`;
}

/** Rozdělí text na řádky podle šířky, kterou vrátí `sirka` (v testech stačí počet znaků). */
export function zalom(text: string, maxSirka: number, sirka: (s: string) => number): string[] {
  const radky: string[] = [];
  let radek = '';
  for (const slovo of text.split(/\s+/).filter(Boolean)) {
    const zkus = radek ? `${radek} ${slovo}` : slovo;
    if (radek && sirka(zkus) > maxSirka) { radky.push(radek); radek = slovo; } else radek = zkus;
  }
  if (radek) radky.push(radek);
  // Předložky a spojky na konci řádku přesunout na další (česká typografie).
  for (let i = 0; i < radky.length - 1; i++) {
    const m = radky[i].match(/^(.*\S)\s+([kKsSvVzZoOuUaAiI])$/);
    if (m) { radky[i] = m[1]; radky[i + 1] = `${m[2]} ${radky[i + 1]}`; }
  }
  return radky;
}

function kapitalky(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, rozpal: number) {
  // Canvas neumí letter-spacing všude: písmena klademe ručně, vycentrovaná na x.
  const pismena = [...text.toUpperCase()];
  const celkem = pismena.reduce((s, p) => s + ctx.measureText(p).width, 0) + rozpal * (pismena.length - 1);
  let cx = x - celkem / 2;
  ctx.textAlign = 'left';
  for (const p of pismena) { ctx.fillText(p, cx, y); cx += ctx.measureText(p).width + rozpal; }
}

export async function nakresliKartu(platno: HTMLCanvasElement, o: { veta: string; autor: string; nazev: string }) {
  platno.width = SIRKA; platno.height = VYSKA;
  const ctx = platno.getContext('2d')!;
  try {
    await Promise.all([
      document.fonts.load('italic 500 60px "Cormorant Garamond"'),
      document.fonts.load('300 28px "Josefin Sans"'),
      document.fonts.load('600 28px "Josefin Sans"'),
    ]);
  } catch { /* náhradní písmo */ }
  const serif = '"Cormorant Garamond", Georgia, serif';
  const tenke = '"Josefin Sans", system-ui, sans-serif';

  ctx.fillStyle = B.pozadi; ctx.fillRect(0, 0, SIRKA, VYSKA);
  // jemný rám a karmínový pruh vlevo (motiv z moodboardu)
  ctx.strokeStyle = B.linka; ctx.lineWidth = 2; ctx.strokeRect(48, 48, SIRKA - 96, VYSKA - 96);
  ctx.fillStyle = B.karmin; ctx.fillRect(48, 48, 10, VYSKA - 96);

  ctx.fillStyle = B.inkoust; ctx.font = `600 30px ${tenke}`;
  kapitalky(ctx, 'Krajka & chilli', SIRKA / 2, 170, 9);
  ctx.fillStyle = B.karmin; ctx.fillRect(SIRKA / 2 - 40, 200, 80, 2);

  // věta: velikost podle délky, ať se vejde
  const veta = zkrat(o.veta, MAX_ZNAKU);
  let velikost = veta.length > 160 ? 56 : veta.length > 100 ? 66 : 78;
  let radky: string[] = [];
  for (; velikost >= 44; velikost -= 4) {
    ctx.font = `italic 500 ${velikost}px ${serif}`;
    radky = zalom(`„${veta}“`, SIRKA - 280, (s) => ctx.measureText(s).width);
    if (radky.length * velikost * 1.22 <= 720) break;
  }
  const vyskaRadku = velikost * 1.22;
  const zacatek = 300 + (760 - radky.length * vyskaRadku) / 2 + velikost * 0.8;
  ctx.fillStyle = B.inkoust; ctx.textAlign = 'center';
  radky.forEach((r, i) => ctx.fillText(r, SIRKA / 2, zacatek + i * vyskaRadku));

  ctx.fillStyle = B.karmin; ctx.font = `600 28px ${tenke}`;
  kapitalky(ctx, zkrat(o.autor, 40), SIRKA / 2, 1120, 6);
  ctx.fillStyle = B.sediva; ctx.font = `italic 500 34px ${serif}`; ctx.textAlign = 'center';
  ctx.fillText(zkrat(o.nazev, 48), SIRKA / 2, 1168);

  ctx.fillStyle = B.sediva; ctx.font = `300 22px ${tenke}`;
  kapitalky(ctx, 'krajkachilli.cz · Příběh · Touha · Pokušení', SIRKA / 2, 1250, 4);
}
