# CLAUDE.md

Web klubu **Krajka & chilli** (krajkachilli.cz). Majitelka a kurátorka: Kateřina. Komunikace s ní česky a stručně.
Podrobný popis funkcí a nasazení je v `README.md`. Tady je jen to, co potřebuješ, ať není nutné číst celý kód.

## Architektura

- **Astro 7, statický web** (`src/`) na **Cloudflare Pages** (projekt `krajkachilli`, builduje jen `main`, preview buildy vypnuté).
- **Pages Functions** (`functions/`) jen pro `/api/*`, `/za-zavesem/*`, `/sprava/*` (viz `public/_routes.json`). Zbytek je statický, ať se nečerpá denní limit Functions.
- **Cloudflare KV**: `PISU` (členové, registrace, lajky `lajk:<id>`, texty e-mailů, tokeny) a `ZAVES` (texty Za závěsem `text:`/`cekajici:`/`skryto:`/`vraceno:`, `index`, lajky, varianty výzev `vyzvy-zz`).
- **E-maily**: GitHub Actions (`.github/workflows/ranni-email.yml` 8:00, `vecerni-email.yml` 20:00) spouští `scripts/*.mjs`, posílá **Resend**. Přesný čas hlídá samostatný Worker `workers/planovac/` (cron → `functions/api/planovac.js` → spustí workflow).
- **Publikace textů**: formulář `/poslat/` udělá PR do `src/content/texty/` (větev `text/*`). Merge = publikováno. Profily: `/muj-profil/` → PR (větev `profil/*`).
- **Správa** `/sprava/` (heslo `SPRAVA_HESLO`): fronta, schvalování Za závěsem, členové, publikované, výzvy, texty e-mailů, uvítání.

## Důležité složky

| Cesta | Co tam je |
| --- | --- |
| `src/pages/` | stránky (texty, žánry, autoři, žebříček, výzvy, za-zavesem, sprava, og obrázky) |
| `src/lib/` | sdílená logika (texty, autoři, kalendář výzev, šablony a texty e-mailů, skloňování, lajky) |
| `src/content/texty/` | publikované texty `.md`. `src/content/autori/` profily, `src/content/skryte/` stažené texty |
| `functions/` | serverová logika. `_lib.js` pomocníci, `_middleware.js` heslo Za závěsem, `_email.js` Resend |
| `data/kalendar-vyzev.json` | jediný zdroj výzev (večer + ráno) pro web i e-maily. `data/zverejneno.js` = do kdy je web ukazuje |
| `scripts/` | generování a odeslání ranního/večerního e-mailu, zveřejnění výzev |
| `tests/` | vitest (`*.test.js`), Playwright (`tests/e2e/`, fixtures pro prázdný katalog) |

## Příkazy

```
npm install
npm run dev          # lokální vývoj
npm run build        # nutné před npm test (testy kontrolují dist/)
npm test             # vitest, unit testy funkcí + kontrola buildu
npm run test:e2e     # Playwright proti wrangler pages dev s lokálním KV
npm run test:zive    # jen čtecí kontrola ostrého webu
```

E2E v CI kopíruje `tests/e2e/fixtures/*.md` do `src/content/texty/` před buildem. Lokálně udělej totéž, když je katalog prázdný (a nekomituj to).
CI (`testy.yml`): build + vitest u každého PR, E2E jen mimo větve `text/*` a `profil/*`.

## Nasazení a tajné hodnoty (jen názvy)

- **Cloudflare Pages**: `ZAVES_HESLO`, `SPRAVA_HESLO`, `GITHUB_TOKEN` (fine-grained, jen toto repo, expirace 14. 12. 2027), `GITHUB_REPO`, `EMAIL_KLIC`, `RESEND_API_KEY`, `LAJK_SUL` (volitelně), `SITE_URL`, `ODESILATEL`, `ODPOVEDI_NA`, `NODE_VERSION=22`. Bindingy KV `PISU`, `ZAVES`.
- **GitHub Actions**: secrets `RESEND_API_KEY`, `EMAIL_KLIC`, `CLENOVE`. Variables `ODESILATEL`, `SITE_URL`, `ODPOVEDI_NA`.
- Merge do `main` = nasazení. Worker plánovače se nasazuje zvlášť (`npx wrangler deploy -c workers/planovac/wrangler.toml`).
- Nikdy nevypisuj ani nekomituj hodnoty tajemství.

## Klíčová rozhodnutí a limity

- **Za závěsem nikdy na GitHub.** Explicitní texty jsou jen v KV `ZAVES` (ToS GitHubu). Build selže, když se text se žánrem `za-zavesem` objeví v `src/content/texty/`. Do e-mailů jen počet a odkaz, žádné názvy ani úryvky (ToS Resend).
- **Resend Free: 100 e-mailů/den** (strop zhruba 100 denních členů). Nepřidávej rozesílky navíc bez počítání.
- **KV Free: 1000 zápisů/den** pro celé úložiště, 1 zápis/s na klíč. Každý lajk = 1 zápis. Nepřidávej zápisy při čtení stránek.
- **Functions Free: denní limit požadavků**, proto statický web a `_routes.json`.
- Brána 18+ jen před Za závěsem. Web je celý pro dospělé, ale bez dětského obsahu.
- Autoři se párují podle jména bez diakritiky a velikosti písmen. Žebříček je měsíční (reset každý měsíc), Za závěsem má vlastní pod heslem.
- Výzvy upravené ve správě = commit do `main` přes `GITHUB_TOKEN`.
- Lajk: druhý klik odlajkuje. Dvojklik jako lajk nechce.
- E-maily: noční šablona s triky proti Gmail dark mode (`src/lib/email-ramec.js`). Jméno v oslovení v 5. pádě (`src/lib/sklonovani.js`).
- Sekce „Dnes píšu“ je zrušená (web i e-maily). Nevracej ji.

## Workflow

- Pracuj na své `claude/*` větvi a otevři PR do `main`. Assignee **bludiste007-ship-it** zkus, ale účet není collaborator repa, takže GitHub ho tiše ignoruje (ověřeno u PR #45 až #49). Review request nezadávej vůbec. Nezdržuj se tím.
- **Drobné textové změny** (copy, překlep, jedna hláška): bez screenshotů a bez plných testů. Stačí `npm run build` a `npm test`, když se dotkneš kódu.
- Větší změny UI: screenshot (mobil i desktop) a E2E.
- Texty a profily od členů (větve `text/*`, `profil/*`) nemerguj, schvaluje Kateřina.

## Tone of voice (shrnutí)

Celá pravidla: `navody/tone-of-voice.md` ve sdílených souborech projektu (živá verze https://claude.ai/artifact/7R6jChP8dyUsjvHE6khw6T). Přečti před psaním jakéhokoli textu pro členy.

- Drzá kamarádka: rebelská, sexy, otevřená, pozitivní, krátká. Bez patosu, bez wellness a ezo frází.
- Název vždy **„Krajka & chilli“** (malé c), skloňujeme „z Krajky & chilli“.
- Tykáme jednomu člověku. Věty bez rodu: přestav větu, žádné „(a)“, „sám nebo sama“.
- Tečky místo vykřičníků, žádné pomlčky v textech pro členy.
- Nikdy „komunita“, „jsi uvnitř“, dveře, brána, prostor. Ano: „členové“, „autoři“, „kurátorka“, „odhrnout závěs“.
- Erotika jen v Za závěsem. V e-mailu jen zmínka.
