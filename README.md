# Makeon Service

Aplicație internă pentru evidența clienților și mentenanța filtrelor de apă. Next.js, TypeScript, Tailwind CSS, Drizzle ORM, Better Auth și PostgreSQL, pregătită pentru Neon și Vercel.

Un client poate avea mai multe aparate, fiecare cu propria dată de instalare. Adaugi filtrele din catalog și introduci data instalării sau a ultimului schimb pentru fiecare. Aplicația calculează termenul din valabilitatea tipului ales.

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
- Client cu date de contact, locație și mai multe aparate.
- Configurație editabilă per aparat, cu număr liber de filtre și dată opțională de igienizare.
- Căutare clienți, fișă client și liste paginate de filtre.
- Înregistrarea schimbului pe fiecare filtru, cu termen nou și istoric.
- Pregătirea notificărilor și previzualizarea emailurilor pentru client și echipă.
- Schemă PostgreSQL, migrări și teste automate.

Tipurile și intervalele inițiale sunt exemple. Expedierea automată, programarea reviziilor și facturarea prin Oblio sunt în lucru.

## Testare pe Vercel

1. Creează o ramură Neon de test. Copiază `.env.example` în `.env.local`, apoi setează `DATABASE_URL` cu adresa pooled și `DATABASE_URL_UNPOOLED` cu adresa directă a ramurii.
2. Aplică migrările cu `npm run db:migrate`. Pentru cele șase tipuri demonstrative rulează `npm run db:init-catalog`.
3. Completează variabilele `BOOTSTRAP_ADMIN_*` în `.env.local` și rulează `npm run admin:create` pentru contul de test. Șterge aceste variabile după ce ai creat contul.
4. Importă repo-ul în Vercel cu presetul Next.js. În setările proiectului adaugă `DATABASE_URL` pentru ramura de test, `BETTER_AUTH_SECRET` cu o valoare aleatorie de minimum 32 de caractere și `BETTER_AUTH_URL` cu originea HTTPS a aplicației.

Păstrează credențialele în `.env.local` și în setările Vercel. Comenzile de administrare se rulează local, pe ramura Neon de test.

## Better Auth Dashboard

Pentru a conecta proiectul la Better Auth Dashboard, adaugă `BETTER_AUTH_API_KEY` în mediul Vercel pe care vrei să îl administrezi și redeployează. În dashboard, completează domeniul aplicației fără slash la final și calea `/api/auth`, apoi apasă **Retry connection**. Cheia se copiază din proiectul Better Auth și se păstrează ca variabilă privată pe server.

Cheia activează accesul dashboardului la conturile și sesiunile din acel mediu. Login-ul Makeon folosește în continuare `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` și `DATABASE_URL`.
