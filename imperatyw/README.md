# Imperatyw

Turowa strategia na prawdziwej mapie świata: solo z AI albo online ze znajomymi (do 16 osób). Działa w przeglądarce, bez instalacji.

- 3694 prowincje i 286 stref morskich z danych Natural Earth, własny podział zgodny z granicami historycznymi
- scenariusze: Świat współczesny, II wojna światowa, I wojna światowa, Europa 1444, Świat 1936
- gospodarka, budynki, technologie, 6 rodzajów wojsk, oblężenia, dyplomacja, wydarzenia, bunty
- zapisy w IndexedDB (z eksportem do pliku), a gry online w bazie

## Uruchomienie

```bash
npm ci
npm run dev
```

Testy: `npm test`. Kompilacja: `npm run build` (wynik w `dist/`).

## Podłączenie multiplayera (raz, około 10 minut)

Tryb online potrzebuje darmowego projektu [Supabase](https://supabase.com). Bez niego gra solo działa normalnie, a ekran online informuje, że serwer nie jest podłączony.

1. Załóż projekt na supabase.com. Zapamiętaj hasło bazy.
2. W projekcie włącz **Authentication → Sign In / Providers → Allow anonymous sign-ins** (gra jako gość). Jeśli gracze mają się logować bez potwierdzania e-maila, wyłącz tam też **Confirm email**.
3. Na GitHubie w **Settings → Secrets and variables → Actions** dodaj:

   | Rodzaj | Nazwa | Skąd |
   |---|---|---|
   | Secret | `SUPABASE_ACCESS_TOKEN` | supabase.com → Account → Access Tokens |
   | Secret | `SUPABASE_DB_PASSWORD` | hasło bazy z punktu 1 |
   | Variable | `IMPERATYW_SUPABASE_PROJECT` | identyfikator projektu (Project ID) |
   | Variable | `IMPERATYW_SUPABASE_URL` | `https://<identyfikator>.supabase.co` |
   | Variable | `IMPERATYW_SUPABASE_ANON_KEY` | klucz publiczny: `anon` lub `publishable` |

   Klucza `service_role` nigdzie nie wpisuj. Funkcja serwerowa dostaje go od Supabase automatycznie.
4. **Actions → Imperatyw - Supabase → Run workflow**: tworzy tabele i wgrywa funkcję serwerową.
5. **Actions → Deploy static content to Pages → Run workflow**: buduje stronę z adresem serwera.

Darmowy projekt Supabase usypia po tygodniu bez ruchu. Budzi się go przyciskiem w panelu.

Ręcznie, bez GitHub Actions: `npm run build:functions`, `npx supabase link`, `npx supabase db push`, `npx supabase functions deploy game --no-verify-jwt`. Adres i klucz publiczny można też wpisać w `public/config.json`.

## Sterowanie

| | |
|---|---|
| Przesuwanie, zoom | przeciąganie lub strzałki, kółko lub `+` `-` |
| Wybór armii, marsz lub atak | klik w znacznik, potem klik w prowincję (`Shift` zaznacza kilka) |
| Widoki mapy | `1`–`6` |
| Koniec tury, auto-tury | `Enter`, `P` |
| Anuluj, menu | `Esc` |

Architektura, model danych i dodawanie scenariuszy: [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md).
