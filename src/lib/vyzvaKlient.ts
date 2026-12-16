// Dnešní výzva v prohlížeči: kalendář z <KalendarVyzev />, jinak záložní rotace. Stejná logika jako e-maily (data/vyzva-dne.js).
import zaloha from '../../data/vyzvy.json';
import { vyzvaDne, datumPraha } from '../../data/vyzva-dne.js';

export function dnesniVyzva() {
  const kal = ((window as any).__kalendarVyzev || {}) as Record<string, { vecer: string; rano: string }>;
  const datum = datumPraha();
  return { datum, text: vyzvaDne(kal, zaloha, datum), vKalendari: Boolean(kal[datum]) };
}
