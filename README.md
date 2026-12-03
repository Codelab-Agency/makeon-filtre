# Makeon Service

Aplicație internă pentru evidența clienților și mentenanța filtrelor de apă. Next.js, TypeScript, Tailwind CSS, Drizzle ORM, Better Auth și PostgreSQL, pregătită pentru Neon și Vercel.

Un client poate avea mai multe locații și aparate. Alegi locația la fiecare aparat sau lași aplicația să folosească prima locație. Adaugi filtrele din catalog și introduci data instalării sau a ultimului schimb pentru fiecare. Aplicația calculează termenul din valabilitatea tipului ales.

Pentru a continua lucrul pe alt calculator, citește [handoff-ul proiectului](HANDOFF.md).

## Pornire locală

Node.js 22+ și npm. Pe Windows PowerShell:

```powershell
npm.cmd ci
npm.cmd run db:seed
npm.cmd run dev
```

Deschide `http://127.0.0.1:3000`.

Cont demonstrativ local: **demo@example.test** / **Demo-local-2026!**. Datele sunt fictive, iar acest cont nu se creează în Neon sau producție.

Fără `DATABASE_URL`, aplicația folosește PostgreSQL local prin PGlite, cu date persistente în `.dev/data`. Oprește serverul înainte de a rula alte scripturi care deschid aceeași bază locală.

## Funcționalități disponibile

- Autentificare internă și deconectare; înscriere publică închisă.
- Panou cu clienți, filtre active, expirări apropiate și restante.
- Șase tipuri demonstrative editabile.
- Client cu date de contact, CUI și câmpuri de facturare separate pentru țară, județ, localitate și adresă. Pentru București, localitatea este sectorul.
- Abonament lunar pe client, notificare de facturare și emitere și încasare prin Oblio.
- Adăugarea și editarea locațiilor din fișa clientului. Mutarea aparatului păstrează termenele și istoricul filtrelor.
- Configurație editabilă per aparat, cu număr liber de filtre și dată opțională de igienizare.
- Căutare clienți, fișă client și liste paginate de filtre.
- Înregistrarea schimbului pe fiecare filtru, cu termen nou și istoric.
- Notificări pentru client și echipă, cu previzualizare și trimitere opțională prin Resend.
- Schemă PostgreSQL, migrări și teste automate.

Tipurile și intervalele inițiale sunt exemple. Programarea reviziilor este în lucru.

## Testare pe Vercel

1. Creează o ramură Neon de test. Copiază `.env.example` în `.env.local`, apoi setează `DATABASE_URL` cu adresa pooled și `DATABASE_URL_UNPOOLED` cu adresa directă a ramurii.
2. Aplică migrările cu `npm run db:migrate`. Pentru cele șase tipuri demonstrative rulează `npm run db:init-catalog`.
3. Completează variabilele `BOOTSTRAP_ADMIN_*` în `.env.local` și rulează `npm run admin:create` pentru contul de test. Șterge aceste variabile după ce ai creat contul.
4. Importă repo-ul în Vercel cu presetul Next.js. În setările proiectului adaugă `DATABASE_URL` pentru ramura de test, `BETTER_AUTH_SECRET` cu o valoare aleatorie de minimum 32 de caractere și `BETTER_AUTH_URL` cu originea HTTPS a aplicației.

Păstrează credențialele în `.env.local` și în setările Vercel. Comenzile de administrare se rulează local, pe ramura Neon de test.

## Notificări automate

Jobul Vercel verifică zilnic, programat la 07:00 UTC. Pregătește notificările pentru filtrele expirate sau care expiră în cel mult șapte zile. Clientul primește cel mult un mesaj pe ciclu, fără repetare la expirare. Echipa primește separat un mesaj pe ciclu, inclusiv pentru clienți fără email.

Trimiterea este oprită implicit. În Vercel, configurează `CRON_SECRET` (minimum 32 de caractere), `RESEND_API_KEY`, `EMAIL_FROM` (expeditor verificat) și `REMINDER_TEAM_EMAIL`. Verifică mai întâi lista în **Notificări**, inclusiv filtrele deja expirate, apoi setează `REMINDER_EMAIL_DELIVERY_ENABLED=true` și redeployează pentru a activa trimiterea în mediul ales.

**Acceptat** înseamnă că Resend a preluat mesajul, nu că a ajuns în căsuță. Pentru **De verificat**, verifică mesajul în Resend înainte de orice retrimitere. Aplicația nu retrimite automat mesaje cu rezultat incert.

## Abonamente și Oblio

În fișa clientului deschide **Abonament și facturi**. Salvează tariful total lunar, data primei facturi și codul unic al aceluiași client în Oblio. Ziua aleasă se repetă lunar. Dacă lipsește într-o lună, se folosește ultima zi a lunii. La termen, abonamentul activ apare la **De facturat** în Panou. Nu se emite nicio factură automat.

În mediul privat configurează `OBLIO_CLIENT_ID` (emailul contului), `OBLIO_CLIENT_SECRET` (cheia API din Oblio) și `OBLIO_COMPANY_CIF` (CIF-ul firmei emitente). Pentru emitere, configurează și `OBLIO_INVOICE_SERIES` și `OBLIO_SUBSCRIPTION_PRODUCT_CODE` cu seria de facturi și codul serviciului de abonament din Oblio. Cota de TVA vine din fișa serviciului din Oblio, iar tariful lunar din Makeon este totalul cu TVA, când se aplică. [Documentația API Oblio](https://www.oblio.eu/api/)

Alege scadența și apasă **Emite factura în Oblio**. Makeon păstrează o singură factură de abonament per client și lună. La factura emisă, **Marchează ca încasată** cere tipul, data, suma și referința plății sau seria chitanței. Acțiunea înregistrează soldul integral rămas și verifică încasarea în Oblio. Pentru o scriere cu rezultat incert, folosește **Verifică în Oblio**, fără să repeți operațiunea.

`BILLING_REMINDER_EMAIL` activează emailul intern prin Resend, dacă expeditorul și cheia Resend sunt configurate. Jobul Vercel este programat zilnic la 07:15 UTC și folosește `CRON_SECRET`. Fără email configurat, facturile de emis rămân vizibile în Panou.

Nu păstra activă și recurența în Oblio pentru același abonament dacă îl facturezi din Makeon. Alege ca dată de început o perioadă nefacturată anterior în SAGA. Facturile vechi importate în Oblio rămân vizibile cu **Vezi facturile** și nu se reemit.

## Better Auth Dashboard

Pentru a conecta proiectul la Better Auth Dashboard, adaugă `BETTER_AUTH_API_KEY` în mediul Vercel pe care vrei să îl administrezi și redeployează. În dashboard, completează domeniul aplicației fără slash la final și calea `/api/auth`, apoi apasă **Retry connection**. Cheia se copiază din proiectul Better Auth și se păstrează ca variabilă privată pe server.

Cheia activează accesul dashboardului la conturile și sesiunile din acel mediu. Login-ul Makeon folosește în continuare `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` și `DATABASE_URL`.
