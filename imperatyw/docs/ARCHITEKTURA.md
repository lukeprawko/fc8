# Architektura

## Jeden silnik, dwa tryby

`src/game` to czysty TypeScript bez zależności od przeglądarki. Stan gry (`GameState`) jest zwykłym JSON-em, a jedyną drogą zmiany są komendy:

```
applyCommand(gra, państwo, komenda)  -> ok albo powód odmowy
processTurn(gra, ziarno)             -> następna tura
```

- **Solo:** komendy działają lokalnie, turę liczy Web Worker, zapis trafia do IndexedDB.
- **Online:** klient stosuje komendę lokalnie (podgląd) i wysyła ją na serwer. Edge Function `game` sprawdza ją tą samą funkcją i zapisuje do historii. Po gotowości wszystkich serwer odtwarza rozkazy i liczy turę. Klient nigdy nie wysyła stanu gry.

Przebieg tury: ruch → bitwy i oblężenia → gospodarka → ludność → AI → dyplomacja → wydarzenia.

## Katalogi

| Ścieżka | Zawartość |
|---|---|
| `src/game` | silnik: `engine`, `map`, `economy`, `armies`, `battles`, `diplomacy`, `ai`, `events`, `turns` |
| `src/authority` | logika serwera niezależna od transportu (używana przez Edge Function i testy) |
| `src/multiplayer` | logowanie, pokoje, lobby, czat, synchronizacja tur |
| `src/components`, `src/store`, `src/services` | interfejs, stan aplikacji, zasoby i zapisy |
| `scenarios` | definicje scenariuszy, kompilowane do `public/scenarios` |
| `supabase` | migracja SQL i Edge Function |
| `tools` | generator mapy, kompilator scenariuszy, symulator |

## Mapa

`tools/build-map.mjs` rasteryzuje jednostki administracyjne (szerokość 16384 px), tnie je wzdłuż granic historycznych (`tools/historic-cuts.mjs`), scala małe, dzieli duże i śledzi granice jako **wspólne łuki**. Dzięki temu sąsiednie prowincje nie mają szczelin, a zmiana właściciela tylko przełącza styl łuku.

Renderer (`src/game/map/renderer.ts`) trzyma podkład w buforze większym niż ekran. Przesuwanie kopiuje bufor, a po zmianie kilku prowincji przerysowywany jest tylko ich prostokąt. Wojska rysuje osobna warstwa Canvas, zaznaczenie warstwa SVG.

Odtworzenie mapy wymaga plików GeoJSON 10m z Natural Earth oraz kafli wysokości (zoom 5) w podkatalogu `tiles`: `node tools/build-map.mjs <katalog>`.

## Baza danych

| Tabela | Rola | Odczyt | Zapis |
|---|---|---|---|
| `profiles` | nicki | zalogowani | `set_nick` |
| `rooms` | pokój, ustawienia, numer tury, termin | publiczne lub własne | funkcje lobby, serwer |
| `room_secrets` | skróty haseł | nikt | `create_room` |
| `room_players` | członkostwo, państwo, gotowość | widoczne pokoje | funkcje lobby, serwer |
| `game_states` | bieżący stan | uczestnicy | tylko serwer |
| `game_orders` | historia ruchów | własne; cudze dopiero po turze | tylko serwer |
| `game_turns` | podsumowania tur | uczestnicy | tylko serwer |
| `messages` | czat | uczestnicy | uczestnicy (limit tempa) |

Bezpieczeństwo i spójność:

- RLS na każdej tabeli, brak uprawnień `insert/update/delete` dla klienta (wyjątek: treść wiadomości czatu);
- unikalny indeks `(room_id, country)` rozstrzyga wyścig o państwo;
- `srv_claim_turn` + `srv_commit_turn` liczą każdą turę dokładnie raz, nawet przy równoczesnych wywołaniach;
- `client_id` rozkazu pozwala bezpiecznie ponawiać żądania;
- ziarno losowe powstaje na serwerze dopiero w chwili rozstrzygania tury.

Po upływie czasu dowolny klient zgłasza `tick`, a o tym, czy termin minął, decyduje zegar serwera. Gracz, który opuści trzy tury, zostaje zastąpiony przez AI i odzyskuje państwo po powrocie.

## Nowy scenariusz

1. Utwórz `scenarios/<id>.mjs` na wzór istniejących. Funkcja `tagOf(prowincja)` zwraca znacznik właściciela albo `null` dla ziem niczyich.
2. Dopisz `<id>` do listy w `tools/build-scenarios.mjs`.
3. `npm run build:scenarios`, potem `npm run simulate <id> 100`, żeby obejrzeć przebieg bez interfejsu.

Silnika nie trzeba zmieniać. W trybie online trzeba jeszcze raz wdrożyć funkcję serwerową, bo zawiera ona dane scenariuszy.

## Testy

- `npm test`: mapa, komendy, bitwy, dyplomacja, logika serwera i symulacje wszystkich scenariuszy;
- `tests/e2e/api.mjs`: trzy konta na prawdziwym Supabase (RLS, wyścigi, idempotencja, limity czasu, powroty);
- `tests/e2e/browser.cjs`: trzy przeglądarki grające jedną partię przez interfejs.
