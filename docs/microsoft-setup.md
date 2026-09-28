# Agenda Sync – app-registratie in Microsoft Entra ID

Voor: de beheerder van de Microsoft 365-omgeving van Zorgzaam Scheiden.

## Wat de app doet

Agenda Sync is een kleine, zelfgebouwde tool. Hij maakt in de mailbox van
**mariska@zorgzaamscheiden.nl** één extra agenda aan: **"Mariska – Beschikbaarheid"**.
Daarin zet de tool afspraken met de titel "Beschikbaar" op momenten waarop Mariska
vrij is. Een collega kan die agenda in Outlook openen en een blok omzetten in een
afspraak.

- De tool werkt met **gedelegeerde rechten**. Hij handelt alleen namens Mariska,
  nadat zij één keer heeft ingelogd.
- De tool heeft **geen toegang tot andere mailboxen** en gebruikt geen
  applicatierechten (application permissions).
- De tool leest en schrijft alleen in de agenda "Mariska – Beschikbaarheid". Met
  Calendars.ReadWrite kan technisch ook Mariska's andere agenda's worden gelezen.
  Er is geen smallere Graph-permissie voor één agenda.

## 1. App registreren

1. Ga naar https://entra.microsoft.com en kies **Identity → Applications → App registrations → New registration**.
2. Vul het volgende in:
   - **Name:** `Agenda Sync`
   - **Supported account types:** *Accounts in this organizational directory only (Single tenant)*
   - **Redirect URI:** platform **Web**, URI `http://localhost:3200/auth/microsoft/callback`
3. Klik op **Register**.

Microsoft staat `http://localhost` toe als redirect URI voor ontwikkeling. Zodra de
tool op een server draait, komt daar een `https://`-adres bij.

## 2. Client secret aanmaken

**Certificates & secrets → Client secrets → New client secret**. Geef als
omschrijving `Agenda Sync` en kies een looptijd van maximaal 24 maanden.
Kopieer de **Value**; die is maar één keer zichtbaar.

## 3. API-permissies

**API permissions → Add a permission → Microsoft Graph → Delegated permissions**:

| Permissie | Waarom |
|---|---|
| `User.Read` | Controleren met welk account is ingelogd (staat er standaard al) |
| `Calendars.ReadWrite` | Agenda aanmaken, blokken plaatsen en verwijderen, boekingen lezen, agenda delen |
| `offline_access` | Refresh token, zodat Mariska niet steeds opnieuw hoeft in te loggen |
| `openid`, `profile` | Standaard bij het inloggen |

Klik daarna op **Grant admin consent for Zorgzaam Scheiden**. Dat is nodig als
gebruikers in deze tenant zelf geen toestemming aan apps mogen geven. Het is ook
aan te raden als dat wel mag.

## 4. Gegevens doorgeven

Deze drie waarden zijn nodig, te vinden op de pagina **Overview** van de app:

- **Application (client) ID**
- **Directory (tenant) ID**
- **Client secret (Value)** uit stap 2

Stuur het client secret via een veilig kanaal, niet in platte tekst per e-mail.
Een wachtwoordmanager of een eenmalige deellink werkt goed.

## 5. Agenda delen met een collega

De tool deelt de agenda via Graph (`calendarPermissions`) met de rol **write**
("kan bewerken").

- **Collega binnen Zorgzaam Scheiden:** werkt direct.
- **Iemand buiten de organisatie:** hangt af van het deelbeleid (sharing policy)
  van Exchange Online. Outlook biedt externe ontvangers gewoonlijk alleen
  leesrechten aan. Kan bewerken niet, dan boekt die persoon via de webpagina
  van de tool in plaats van rechtstreeks in Outlook.

## Documentatie van Microsoft

- App registreren: https://learn.microsoft.com/entra/identity-platform/quickstart-register-app
- Authorization code flow: https://learn.microsoft.com/entra/identity-platform/v2-oauth2-auth-code-flow
- Graph-permissies: https://learn.microsoft.com/graph/permissions-reference
- Agenda aanmaken: https://learn.microsoft.com/graph/api/user-post-calendars
- Agenda delen: https://learn.microsoft.com/graph/api/calendar-post-calendarpermissions
