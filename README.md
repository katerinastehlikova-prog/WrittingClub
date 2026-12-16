# Krajka a chilli

Web klubu spisovatelů a čtenářů. Každý večer kousek příběhu. Sekce Za závěsem je jen pro dospělé (18+), pod heslem.

## Jak to funguje

- **Web:** Astro, statické stránky, hosting zdarma na Cloudflare Pages.
- **Věková brána:** při první návštěvě okno „Je ti 18?“.
- **Za závěsem:** sekce pod jedním sdíleným heslem. Chrání ji `functions/_middleware.js` na serveru, bez hesla se text vůbec neodešle.
- **Poslat text:** členové vyplní formulář na `/poslat/`. Z textu vznikne pull request na GitHubu. **Merge = schváleno a publikováno**, Close = zamítnuto.
- **Texty Za závěsem nejsou na GitHubu.** Pravidla GitHubu zakazují explicitní sexuální obsah, i textový. Proto se ukládají do Cloudflare KV (`ZAVES`) a schvaluješ je na `/sprava/` (vlastní heslo `SPRAVA_HESLO`). Před schválením je můžeš upravit, vydané můžeš stáhnout. O novém textu tě upozorní issue na GitHubu (bez názvu a obsahu). Kdyby se explicitní text omylem dostal do `src/content/texty/` se žánrem `za-zavesem`, build selže.
- **Registrace do klubu:** `/pridej-se/` (jméno, e-mail, každý večer nebo jen nedělní souhrn, souhlas a 18+). Registrace čekají na schválení na `/sprava/`, kde je i přehled členů. Každý e-mail má odkaz `/odber/` na změnu frekvence a odhlášení (údaje se smažou). Ukládá se v KV `PISU`.
- **Dnes píšu:** stránka `/dnes-pisu/`, kde se členové večer přihlásí ke psaní. Ukládá se do Cloudflare KV.
- **Večerní e-mail:** členům s volbou „každý večer“ denně ve 20:00, členům s volbou „neděle“ v neděli souhrn za 7 dní (GitHub Actions + Resend): výzva dne z kalendáře výzev, nové texty za 24 h a kdo včera psal. Za závěsem jen počet nových textů a odkaz, žádné názvy ani úryvky (Resend explicitní obsah zakazuje).
- **Výzvy (jedno místo):** `data/kalendar-vyzev.json` má na každý den večerní výzvu (20:00) a ranní rozcvičku (8:00) a témata měsíců. Čte z něj web (úvod, `/dnes-pisu/`, sekce `/vyzvy/` a `/vyzvy/YYYY-MM-DD/`), večerní i ranní e-mail. Upravuje se ve správě (`/sprava/#vyzvy`): uložení = commit do main přes `GITHUB_TOKEN`, web se přestaví, e-maily čtou repo. Web ukazuje měsíce jen do `data/zverejneno.js` (posouvá workflow „Zveřejnění výzev“ 1. dne v měsíci). Středeční varianty Za závěsem: výchozí v `functions/_zaves-vyzvy.js`, úpravy ze správy v KV `ZAVES` (klíč `vyzvy-zz`), nikdy na web ani do e-mailu. Dny mimo kalendář: záložní rotace `data/vyzvy.json` a `data/vyzvy-rano.json` (kotva 15. 12. 2026).
- **Lajky:** tlačítko „Líbí se mi“ pod každým textem, bez účtu. Počty v KV (`PISU` klíč `lajk:<id>`, texty Za závěsem v `ZAVES` přes `/za-zavesem/lajky` pod heslem). Prohlížeč si lajk pamatuje, server pustí z jedné IP nejvýš 3 lajky na text (IP se neukládá, jen solený otisk; sůl `LAJK_SUL`, jinak `EMAIL_KLIC`). Jeden lajk = jeden zápis do KV (Free limit 1000 zápisů denně pro celé úložiště).
- **Texty:** soubory `.md` ve `src/content/texty/`. Ukázkové texty `ukazka-*.md` smaž, až vyjdou první skutečné.
- **Autoři:** profil `/autori/<jmeno>/` vznikne sám po prvním schváleném textu. Texty se párují podle jména bez ohledu na velká písmena a diakritiku („Jana Nová“ = „jana nova“). Veřejný profil ukazuje jen veřejné texty, texty Za závěsem jsou na `/za-zavesem/?autor=<jmeno>` pod heslem a žebříček za závěsem na `/za-zavesem/zebricek/` (počítá se v prohlížeči z dat v Cloudflare).
- **Můj profil:** fotku a bio pošle člen formulářem `/muj-profil/` (fotku ořízne prohlížeč na 600 × 600 JPEG). Vznikne PR do `src/content/autori/` a `public/autori/`. Pokud PR přepisuje existující profil, upozorní na to v popisu.
- **Žebříček:** `/zebricek/` počítá ze schválených textů, každý měsíc od nuly: nejvíc textů, slov, výzev dne a nejdelší řada dní. Za závěsem má vlastní žebříček pod heslem. Aktualizuje se s každým nasazením (merge).

## Nasazení na Cloudflare Pages (jednorázově, cca 15 minut)

1. Na [dash.cloudflare.com](https://dash.cloudflare.com) → *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → vyber tento repozitář.
2. Build: framework **Astro**, příkaz `npm run build`, výstup `dist`.
3. V *Settings → Variables and Secrets* nastav:
   - `ZAVES_HESLO` – heslo k sekci Za závěsem (změnou hesla se všichni odhlásí).
   - `SPRAVA_HESLO` – tvoje heslo ke schvalování na `/sprava/`. Jiné než `ZAVES_HESLO`.
   - `SITE_URL` – adresa webu (pro odkaz v upozornění).
   - `GITHUB_REPO` – `katerinastehlikova-prog/WrittingClub`
   - `GITHUB_TOKEN` – fine-grained token jen pro tento repozitář s právy *Contents: Read and write*, *Pull requests: Read and write* a *Issues: Read and write* (upozornění na texty Za závěsem).
   - `EMAIL_KLIC` – libovolný dlouhý náhodný řetězec (stejný jako v GitHubu níže).
4. V *Workers & Pages → KV* vytvoř dvě úložiště a v nastavení projektu je připoj jako bindingy:
   - `kac-pisu` → binding `PISU`
   - `kac-zaves` → binding `ZAVES` (texty Za závěsem)
5. Po nasazení připoj vlastní doménu v *Custom domains*.

## Večerní e-mail (jednorázově, cca 10 minut)

1. Založ účet na [resend.com](https://resend.com) (zdarma), ověř svou doménu a vytvoř API klíč.
2. V GitHubu: *Settings → Secrets and variables → Actions*:
   - Secrets: `RESEND_API_KEY`, `EMAIL_KLIC` (stejný jako v Cloudflare). Nepovinně `CLENOVE` (e-maily oddělené čárkou) pro lidi mimo registraci, ti dostávají denně.
   - Variables: `ODESILATEL` = `Krajka a chilli <vecer@tvoje-domena.cz>`, `SITE_URL` = adresa webu, volitelně `ODPOVEDI_NA` = tvůj e-mail pro odpovědi.
3. Zkouška: *Actions → Večerní e-mail → Run workflow* (se zaškrtnutou zkouškou jen vypíše e-mail do logu).

Nový člen se registruje na `/pridej-se/` a ty ho schválíš na `/sprava/`. Hned po schválení mu odejde uvítací e-mail (frekvence e-mailů, Dnes píšu, Poslat text, seriály, tip a heslo za závěs). Vypnout ho (nebo jen heslo v něm) a otevřít náhled jde ve správě v záložce Členové; tam je u každého člena i „poslat uvítání“.

## Testy

- `npm test` – unit testy serverových funkcí (heslo, správa, formuláře, registrace, odběr) a kontrola buildu (doména, sitemap, noindex, 18+ brána). Před tím `npm run build`.
- `npm run test:e2e` – testy v prohlížeči proti lokálnímu webu (Wrangler s falešným KV a testovacími hesly). Celé toky: text Za závěsem → schválení → čtení, registrace → schválení, Dnes píšu.
- `npm run test:zive` – jen čtecí kontrola ostrého webu (nic nezapisuje).
- GitHub Actions: *Testy* u každého PR a pushe (u textů a profilů jen rychlá část), *Kontrola ostrého webu* každé ráno.

## Lokální vývoj

```
npm install
npm run dev
```
