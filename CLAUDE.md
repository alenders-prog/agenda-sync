# Agenda Sync – projectstand

Laatst bijgewerkt: 13 oktober 2026. Werk dit bestand bij aan het eind van elke sessie
(sectie "Status" en "Open punten"). Communiceer met de gebruiker in het Nederlands.

## Wat het is

Afsprakentool voor **Mariska Noordam (Zorgzaam Scheiden)**. Een externe partij,
**Richard Koolmees**, boekt namens Mariska afspraken met cliënten en beheert die.

- Boeken gaat via de **Google-boekingspagina** (afsprakenschema "Intake ZS") in Mariska's
  Google Agenda, ingesloten in onze pagina. Google regelt beschikbaarheid, buffer en
  dubbele boekingen; de instellingen beheert Mariska in Google.
- Onze app toont daarboven de **geplande afspraken** in een kalender in Google-stijl, met
  zoeken, "Vandaag", en per afspraak **Wijzigen** (cliëntnaam/notitie) en **Verwijderen**.
- Afspraken worden herkend aan Richards e-mailadres als gast (`EXTERNAL_BOOKER_EMAIL`).
  Cliëntnaam komt uit formulierveld **"Namen klanten"** (`GOOGLE_BOOKING_CLIENT_FIELD`).
- Nieuwe boekingen krijgen automatisch de titel "*cliëntnaam* – Intake ZS" (eenmalig,
  bij het laden van het overzicht; handmatige titels blijven staan).
- Google Agenda is de enige bron; de app bewaart geen kopie van afspraken.

## Architectuur

- Node.js 24 + Express 5, frontend in plain HTML/CSS/JS (`public/`).
- **Google**: OAuth via `google-auth-library`; scopes `openid`, `email`,
  `calendar.events.owned` (sensitive). Code in `src/google/`.
- **Supabase** (project `ftuuvnwmofxqahmgnqcp`, EU): Auth met e-mail + wachtwoord
  (zelf registreren uit; gebruikers handmatig aangemaakt) en tabel `oauth_tokens`
  (tokens AES-256-GCM versleuteld met `TOKEN_ENCRYPTION_KEY`; RLS aan, alleen service_role).
- `TOKEN_NAMESPACE`: lokaal leeg (`google`), online `prod` (`prod:google`) – zelfde database,
  gescheiden koppelingen.
- Rollen: `ALLOWED_EMAILS` (Richard) ziet en beheert afspraken; `ADMIN_EMAILS` (Mariska
  beide adressen, alenders@dalstein.nl) ook, plus blok **Beheer** (Google koppelen/ontkoppelen).
  Rolcontrole zit op de server (`src/auth/requireUser.js`).
- Google-koppeling wordt gestart door ingelogde beheerder; versleutelde state
  (`src/auth/oauthState.js`), geen serversessie nodig (serverless).
- Bestanden: `src/server.js` (exporteert app; luistert alleen lokaal), `src/routes/api.js`,
  `src/routes/googleAuth.js`, `src/google/appointments.js`, `src/storage/*`, `public/app.js`,
  `public/privacy.html`, `scripts/copy-vendor.js` (kopieert supabase-js bundel naar
  `public/vendor/`), `vercel.json` (headers), `.vercelignore`, `supabase/schema.sql`.
- Keepalive (22 dec 2026): Vercel Cron roept elke dag om 06:00 UTC `GET /api/keepalive` aan
  (`src/routes/keepalive.js`, alleen met `CRON_SECRET`, env var in Vercel) en doet één telling op
  `oauth_tokens`, zodat het Supabase-project niet wordt gepauzeerd als het naar een gratis organisatie gaat.
  Handmatig: `vercel crons run /api/keepalive` (in PowerShell; Git Bash verminkt het pad).
- Tests: `npm test` (node:test, 16 tests).

## Omgevingen

| | Lokaal | Online (productie) |
|---|---|---|
| Adres | http://localhost:3200 (`npm start`) | https://agenda-sync-eight.vercel.app |
| Config | `.env` (niet in git) | Vercel env vars, project `alenders-progs-projects/agenda-sync` |
| Google-account | alenders@dalstein.nl (testschema "Kennismaking", link `calendar.app.google/z1h1BF6ku5X4SmoZA`) | mariska.noordam@hotmail.com, schema "Intake ZS" (`…/schedules/AcZssZ0z-KEIz…?gv=true`) |
| Boeker | home@dalstein.nl | richardkoolmees@zorgzaamscheiden.nl |

- Deployen: `vercel deploy --prod --yes`. Na wijzigen van env vars in Vercel opnieuw deployen.
- Env vars via CLI zetten **zonder** regeleinde (niet via PowerShell-pipe); config.js trimt
  waarden sinds een fout met `PUBLIC_URL` (`invalid_request` bij Google).
- Google Cloud project "AgendaSync": redirect URIs
  `https://agenda-sync-eight.vercel.app/auth/google/callback` en
  `http://localhost:3200/auth/google/callback`. Testgebruikers: alenders@dalstein.nl,
  mariska.noordam@hotmail.com.

## Geschiedenis (kort)

- Fase 1–7 oorspronkelijke opzet (eigen beschikbaarheid, Outlook/Graph-publicatie, eigen
  boekingspagina met Supabase-lock) staat in commit `3f67c7e`. Daarna bewust vervangen door
  de Google-boekingspagina; Outlook/Microsoft vervallen.
- Ingesloten Google-pagina kan niet worden aangepast (cross-origin, geen API); scrapen
  afgeraden. Variant "alles zelf berekenen" (B) is besproken maar niet gekozen.

## Status (13 okt 2026)

- Werkt online: inloggen, overzicht, zoeken, Vandaag, wijzigen, verwijderen, titel met
  cliëntnaam, kopieerknop voor Richards e-mailadres. Getest door de gebruiker.
- Gebruiker was bezig met **publiceren van de app bij Google** (Branding ingevuld:
  home page, privacy policy, authorized domain `agenda-sync-eight.vercel.app`; veld
  terms of service leeg laten). **Niet bevestigd** of "Publish app" is gelukt.
- **Alle wijzigingen sinds `3f67c7e` zijn nog niet gecommit.**

## Open punten

1. **Google publiceren** (Audience → Publish app → In production) controleren; daarna
   Mariska **opnieuw laten koppelen** (privévenster, ontkoppelen → koppelen, waarschuwing
   "niet geverifieerd" → Geavanceerd → Ga naar AgendaSync). Zolang status Testing is,
   verloopt de koppeling na 7 dagen. Eigen domein bij zorgzaamscheiden.nl is niet mogelijk.
2. **Vercel-plan**: Hobby is volgens voorwaarden niet-commercieel; advies Pro (±$20/mnd) of
   verhuizen naar Render (±$7/mnd). Gebruiker heeft nog niet gekozen.
3. **Git-commit** van de huidige werkende stand (gebruiker nog niet akkoord gegeven).
4. **E-mail**: Google verstuurt agenda-mails namens de organisator; test met dalstein.nl
   bounct (SPF `-all`). Productie: hotmail.com (DMARC p=none) → zorgzaamscheiden.nl (M365);
   controleren of Richard de mails ontvangt (ook Ongewenste e-mail).
5. **Buffer**: Google houdt buffer vermoedelijk alleen tussen geboekte afspraken, niet rond
   Mariska's andere afspraken (waargenomen in testagenda). Test in Mariska's agenda nog doen.
   Google heeft geen reistijd-functie; advies: aparte "Reistijd"-blokken (Bezet).
6. Gratis Google-account: alleen Mariska's **hoofdagenda** telt mee voor beschikbaarheid.
7. Richard kan Google-account op zijn werkadres maken zodat het boekingsformulier vooraf
   ingevuld wordt (anders kopieerknop / browser-autofill).
8. Lokale Google-koppeling (testaccount) is verlopen (`invalid_grant`); opnieuw koppelen via
   Beheer op localhost als lokaal testen nodig is.
9. Opruimen: `GOOGLE_CALENDAR_IDS` in `.env`/Vercel is ongebruikt.
