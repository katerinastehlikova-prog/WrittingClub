// Noční rám e-mailů: Gmail v tmavém režimu (iPhone) nesmí převrátit pozadí ani světlý text.
import { describe, it, expect } from 'vitest';
import { vecerniEmail, ramec, odstavce } from '../src/lib/email-ramec.js';
import { htmlAutorovi } from '../functions/sprava/fronta.js';

const web = 'https://krajkachilli.cz';
const vecer = (o = {}) => vecerniEmail({ web, vyzva: 'Popiš <noc> & lampu.', datum: 'úterý 15. prosince', ...o });

describe('email-ramec', () => {
  it('drží tmavý vzhled i v Gmailu', () => {
    const h = vecer();
    expect(h).toContain('<meta name="color-scheme" content="dark">');
    expect(h).toContain('<body class="body"');
    expect(h).toContain('<u></u>');
    expect(h).toContain('u + .body .gs { background:#000; mix-blend-mode:screen; }');
    expect(h).toContain('background-image:linear-gradient(#0b0b0c,#0b0b0c)');
    expect(h).toContain(`${web}/email/hlavicka.jpg`);
    expect(h).toContain(`${web}/email/poslat-text.png`);
    expect(h).toContain(`href="${web}/poslat/"`);
    expect(h).not.toContain('dnes-pisu');
    expect(h).not.toContain('Dnes píšu');
  });
  it('escapuje výzvu i jména', () => {
    const h = vecer({ nove: [{ nazev: '"X"', autor: '<b>Eva</b>', url: `${web}/texty/x/` }] });
    expect(h).toContain('Popiš &lt;noc&gt; &amp; lampu.');
    expect(h).not.toContain('<b>Eva</b>');
    expect(h).toContain('&quot;X&quot;');
  });
  it('sekce jen když je co ukázat', () => {
    expect(vecer()).not.toContain('Nově na webu');
    expect(vecer({ zavesNove: 3 })).toContain('přibyly 3 nové texty');
    expect(vecer({ tydenni: true })).toContain('Nedělní souhrn');
  });
  it('patička s odkazem na odběr', () => {
    expect(vecer({ odberUrl: `${web}/odber/?t=abc` })).toContain('Změnit frekvenci nebo se odhlásit');
    expect(vecer()).toContain('slovem „odhlásit“');
  });
  it('e-mail autorovi: odstavce a jeho text', () => {
    const h = htmlAutorovi(web, 'Ahoj Evo,\n\nzkrať úvod.', 'Světlo <blikalo>.');
    expect(h).toContain('zkrať úvod.');
    expect(h).toContain('Tvůj text');
    expect(h).toContain('Světlo &lt;blikalo&gt;.');
    expect(odstavce('a\nb\n\nc').match(/<p /g)).toHaveLength(2);
    expect(ramec({ web, obsah: 'x' })).toContain('Krajka &amp; Chilli');
  });
});
