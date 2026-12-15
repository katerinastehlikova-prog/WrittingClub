# Krajka a chilli

Web klubu spisovatelů a čtenářů. Každý večer kousek příběhu. Sekce Za závěsem je jen pro dospělé (18+), pod heslem.

## Jak to funguje

- **Web:** Astro, statické stránky, hosting zdarma na Cloudflare Pages.
- **Věková brána:** při první návštěvě okno „Je ti 18?“.
- **Za závěsem:** sekce pod jedním sdíleným heslem. Chrání ji `functions/_middleware.js` na serveru, bez hesla se text vůbec neodešle.
- **Poslat text:** členové vyplní formulář na `/poslat/`. Z textu vznikne pull request na GitHubu. **Merge = schváleno a publikováno**, Close = zamítnuto.
- **Dnes píšu:** stránka `/dnes-pisu/`, kde se členové večer přihlásí ke psaní. Ukládá se do Cloudflare KV.
- **Večerní e-mail:** každý den ve 20:00 (GitHub Actions + Resend): výzva dne z `data/vyzvy.json`, nové texty za 24 h a kdo včera psal.
- **Texty:** soubory `.md` ve `src/content/texty/`. Ukázkové texty `ukazka-*.md` smaž, až vyjdou první skutečné.
- **Autoři:** profil `/autori/<jmeno>/` vznikne sám po prvním schváleném textu. Texty se párují podle jména bez ohledu na velká písmena a diakritiku („Jana Nová“ = „jana nova“). Veřejný profil ukazuje jen veřejné texty, texty Za závěsem jsou na `/za-zavesem/autori/<jmeno>/` pod heslem.
- **Můj profil:** fotku a bio pošle člen formulářem `/muj-profil/` (fotku ořízne prohlížeč na 600 × 600 JPEG). Vznikne PR do `src/content/autori/` a `public/autori/`. Pokud PR přepisuje existující profil, upozorní na to v popisu.
- **Žebříček:** `/zebricek/` počítá ze schválených textů, každý měsíc od nuly: nejvíc textů, slov, výzev dne a nejdelší řada dní. Za závěsem má vlastní žebříček pod heslem. Aktualizuje se s každým nasazením (merge).

## Nasazení na Cloudflare Pages (jednorázově, cca 15 minut)

1. Na [dash.cloudflare.com](https://dash.cloudflare.com) → *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → vyber tento repozitář.
2. Build: framework **Astro**, příkaz `npm run build`, výstup `dist`.
3. V *Settings → Variables and Secrets* nastav:
   - `ZAVES_HESLO` – heslo k sekci Za závěsem (změnou hesla se všichni odhlásí).
   - `GITHUB_REPO` – `katerinastehlikova-prog/WrittingClub`
   - `GITHUB_TOKEN` – fine-grained token jen pro tento repozitář s právy *Contents: Read and write* a *Pull requests: Read and write*.
   - `EMAIL_KLIC` – libovolný dlouhý náhodný řetězec (stejný jako v GitHubu níže).
4. V *Workers & Pages → KV* vytvoř úložiště `kac-pisu` a v nastavení projektu ho připoj jako binding s názvem `PISU`.
5. Po nasazení připoj vlastní doménu v *Custom domains*.

## Večerní e-mail (jednorázově, cca 10 minut)

1. Založ účet na [resend.com](https://resend.com) (zdarma), ověř svou doménu a vytvoř API klíč.
2. V GitHubu: *Settings → Secrets and variables → Actions*:
   - Secrets: `RESEND_API_KEY`, `EMAIL_KLIC` (stejný jako v Cloudflare), `CLENOVE` (e-maily členů oddělené čárkou).
   - Variables: `ODESILATEL` = `Krajka a chilli <vecer@tvoje-domena.cz>`, `SITE_URL` = adresa webu, volitelně `ODPOVEDI_NA` = tvůj e-mail pro odpovědi.
3. Zkouška: *Actions → Večerní e-mail → Run workflow* (se zaškrtnutou zkouškou jen vypíše e-mail do logu).

Nového člena přidáš tak, že připíšeš jeho e-mail do `CLENOVE`.

## Lokální vývoj

```
npm install
npm run dev
```
