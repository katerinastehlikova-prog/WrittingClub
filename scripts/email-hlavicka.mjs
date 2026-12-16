// Vyrenderuje hlavičky e-mailů: public/email/hlavicka.jpg (noční Budoár – noční stůl s lampou a čajem)
// a public/email/hlavicka-rano.jpg (světlý Budoár – espresso, zápisník a pero na lněném ubruse), obě s logem KRAJKA & CHILLI.
// Plus tlačítka pro noční (dnes-pisu, poslat-text) i světlý e-mail (dnes-pisu-rano, poslat-text-rano).
// Logo je obrázek schválně: Gmail webová písma neumí a v tmavém režimu na iPhonu přebarvuje text, obrázky ne.
// Spuštění: node scripts/email-hlavicka.mjs (potřebuje Playwright s Chromiem).
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const b64 = (p) => readFileSync(p).toString('base64');
const font = (rodina, soubor, vaha, styl = 'normal') =>
  `@font-face{font-family:'${rodina}';src:url(data:font/woff2;base64,${b64(`node_modules/@fontsource/${soubor}`)}) format('woff2');font-weight:${vaha};font-style:${styl}}`;

const html = `<!doctype html><html><head><style>
${font('Josefin Sans', 'josefin-sans/files/josefin-sans-latin-ext-300-normal.woff2', 300)}
${font('Josefin Sans L', 'josefin-sans/files/josefin-sans-latin-300-normal.woff2', 300)}
${font('Cormorant Garamond', 'cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2', 500, 'italic')}
html,body{margin:0;background:#0b0b0c}
.h{position:relative;width:560px;height:300px;overflow:hidden;color:#ede6dc}
.h img{width:100%;height:100%;object-fit:cover;object-position:50% 55%;filter:contrast(1.05) brightness(0.95)}
.h:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,11,12,.35),rgba(11,11,12,0) 40%,rgba(11,11,12,.25) 75%,#0b0b0c)}
.r{position:absolute;z-index:1;left:50%;top:46%;transform:translate(-50%,-50%);width:270px;padding:26px 14px 22px;text-align:center;
  background:rgba(11,11,12,.6);border:1px solid rgba(237,230,220,.18)}
.logo{font:300 30px/1.15 'Josefin Sans','Josefin Sans L';letter-spacing:.28em;text-transform:uppercase;margin:0}
.logo b{font-weight:inherit;margin-right:-.28em}
.logo i{font-family:'Cormorant Garamond';color:#d4142a;letter-spacing:0;font-size:1.45em;text-transform:none;display:block;line-height:.85;margin:0}
.c{width:1px;height:26px;background:#ede6dc;margin:14px auto 12px;opacity:.7}
.s{font:300 10px 'Josefin Sans','Josefin Sans L';letter-spacing:.34em;text-transform:uppercase;margin-right:-.34em}
</style></head><body><div class="h"><img src="data:image/jpeg;base64,${b64('scripts/email-foto.jpg')}">
<div class="r"><p class="logo"><b>Krajka</b><i>&amp;</i><b>Chilli</b></p><div class="c"></div><div class="s">Příběh. Touha. Pokušení.</div></div></div></body></html>`;


const htmlRano = `<!doctype html><html><head><style>
${font('Josefin Sans', 'josefin-sans/files/josefin-sans-latin-ext-300-normal.woff2', 300)}
${font('Josefin Sans L', 'josefin-sans/files/josefin-sans-latin-300-normal.woff2', 300)}
${font('Cormorant Garamond', 'cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2', 500, 'italic')}
html,body{margin:0;background:#faf7f3}
.h{position:relative;width:560px;height:300px;overflow:hidden;color:#1b1a1f}
.h img{width:100%;height:100%;object-fit:cover;object-position:50% 60%;filter:brightness(1.02) saturate(.95)}
.h:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(250,247,243,0) 55%,rgba(250,247,243,.7) 88%,#faf7f3)}
.r{position:absolute;z-index:1;left:50%;top:47%;transform:translate(-50%,-50%);width:270px;padding:26px 14px 22px;text-align:center;
  background:rgba(255,255,255,.72);border:1px solid rgba(27,26,31,.14)}
.logo{font:300 30px/1.15 'Josefin Sans','Josefin Sans L';letter-spacing:.28em;text-transform:uppercase;margin:0}
.logo b{font-weight:inherit;margin-right:-.28em}
.logo i{font-family:'Cormorant Garamond';color:#b3122b;letter-spacing:0;font-size:1.45em;text-transform:none;display:block;line-height:.85;margin:0}
.c{width:1px;height:26px;background:#1b1a1f;margin:14px auto 12px;opacity:.6}
.s{font:300 10px 'Josefin Sans','Josefin Sans L';letter-spacing:.34em;text-transform:uppercase;margin-right:-.34em}
</style></head><body><div class="h"><img src="data:image/jpeg;base64,${b64('scripts/email-foto-rano.jpg')}">
<div class="r"><p class="logo"><b>Krajka</b><i>&amp;</i><b>Chilli</b></p><div class="c"></div><div class="s">Příběh. Chvilka. Tady a teď.</div></div></div></body></html>`;

const tlacitko = (text, plne, svetle = false) => `<!doctype html><html><head><style>
${font('Josefin Sans', 'josefin-sans/files/josefin-sans-latin-ext-400-normal.woff2', 400)}
${font('Josefin Sans L', 'josefin-sans/files/josefin-sans-latin-400-normal.woff2', 400)}
html,body{margin:0;background:${svetle ? '#faf7f3' : '#0b0b0c'}}
a{display:inline-flex;align-items:center;box-sizing:border-box;height:44px;padding:3px 26px 0;font:400 12px 'Josefin Sans','Josefin Sans L';letter-spacing:.25em;text-transform:uppercase;
  color:${plne ? '#fff' : svetle ? '#1b1a1f' : '#ede6dc'};background:${plne ? (svetle ? '#b3122b' : '#d4142a') : svetle ? '#faf7f3' : '#0b0b0c'};
  border:1px solid ${plne ? (svetle ? '#b3122b' : '#d4142a') : svetle ? 'rgba(27,26,31,.45)' : 'rgba(237,230,220,.55)'}}
</style></head><body><a>${text}</a></body></html>`;

const prohlizec = await chromium.launch();
for (const [soubor, text, plne, svetle] of [['dnes-pisu', 'Dnes píšu', true], ['poslat-text', 'Poslat text', false],
  ['dnes-pisu-rano', 'Dnes píšu', true, true], ['poslat-text-rano', 'Poslat text', false, true]]) {
  const s = await prohlizec.newPage({ deviceScaleFactor: 2 });
  await s.setContent(tlacitko(text, plne, svetle));
  await s.evaluate(() => document.fonts.ready);
  writeFileSync(`public/email/${soubor}.png`, await s.locator('a').screenshot());
  const { width } = await s.locator('a').boundingBox();
  console.log(soubor, 'šířka', Math.round(width));
  await s.close();
}
const stranka = await prohlizec.newPage({ viewport: { width: 560, height: 300 }, deviceScaleFactor: 2 });
await stranka.setContent(html);
await stranka.evaluate(() => document.fonts.ready);
writeFileSync('public/email/hlavicka.jpg', await stranka.screenshot({ type: 'jpeg', quality: 82 }));
await stranka.setContent(htmlRano);
await stranka.evaluate(() => document.fonts.ready);
writeFileSync('public/email/hlavicka-rano.jpg', await stranka.screenshot({ type: 'jpeg', quality: 82 }));
await prohlizec.close();
console.log('public/email/hlavicka.jpg a hlavicka-rano.jpg hotovo');
