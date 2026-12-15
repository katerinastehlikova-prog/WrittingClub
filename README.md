# Krajka a chilli

Web klubu spisovatelů a čtenářů. Každý večer kousek příběhu. Jen pro dospělé (18+).

## Jak to funguje

- **Web:** Astro, statické stránky, hosting zdarma na Cloudflare Pages.
- **Věková brána:** při první návštěvě okno „Je ti 18?“.
- **Za závěsem:** sekce pod jedním sdíleným heslem. Chrání ji `functions/_middleware.js` na serveru, bez hesla se text vůbec neodešle.
- **Poslat text:** členové vyplní formulář na `/poslat/`. Z textu vznikne pull request na GitHubu. **Merge = schváleno a publikováno**, Close = zamítnuto.
- **Texty:** soubory `.md` ve `src/content/texty/`. Ukázkové texty `ukazka-*.md` smaž, až vyjdou první skutečné.

## Nasazení na Cloudflare Pages (jednorázově, cca 15 minut)

1. Na [dash.cloudflare.com](https://dash.cloudflare.com) → *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → vyber tento repozitář.
2. Build: framework **Astro**, příkaz `npm run build`, výstup `dist`.
3. V *Settings → Variables and Secrets* nastav:
   - `ZAVES_HESLO` – heslo k sekci Za závěsem (změnou hesla se všichni odhlásí).
   - `GITHUB_REPO` – `katerinastehlikova-prog/WrittingClub`
   - `GITHUB_TOKEN` – fine-grained token jen pro tento repozitář s právy *Contents: Read and write* a *Pull requests: Read and write*.
4. Po nasazení připoj vlastní doménu v *Custom domains*.

## Lokální vývoj

```
npm install
npm run dev
```
