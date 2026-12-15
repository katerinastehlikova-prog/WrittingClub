// Texty Za závěsem se vykreslují v prohlížeči přes innerHTML: HTML od autora se nesmí provést.
import { describe, it, expect } from 'vitest';
import { vykresli, esc } from '../src/lib/zavesKlient';

describe('Vykreslení textu Za závěsem', () => {
  it('escapuje HTML a skripty', () => {
    const html = vykresli('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });
  it('escapuje i uvozovky v atributech', () => {
    expect(esc(`"><a href='x'>`)).toBe('&quot;&gt;&lt;a href=&#39;x&#39;&gt;');
  });
  it('podporuje kapitoly, předěly, kurzívu a tučné', () => {
    const html = vykresli('## Kapitola 1\n\nRáno *tiše* a **nahlas**.\n\n***\n\n### Předěl');
    expect(html).toContain('<h2>Kapitola 1</h2>');
    expect(html).toContain('<em>tiše</em>');
    expect(html).toContain('<strong>nahlas</strong>');
    expect(html).toContain('<hr>');
    expect(html).toContain('<h3>Předěl</h3>');
  });
});
