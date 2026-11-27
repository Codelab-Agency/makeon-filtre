# Makeon Service · Handoff

Actualizat pe 27 noiembrie 2026. Proiectul este o aplicație internă pentru o singură firmă de service. Interfața este în română, cu texte scurte. Codul este pe `main`. Vercel preia automat această ramură. [GitHub](https://github.com/Codelab-Agency/makeon-filtre) · [Aplicație](https://filtre.code-lab.ro)

## Pornire pe alt laptop

Urmează pașii din [README](README.md) pentru instalare și contul fictiv local. Folosește Node.js 22+ și `npm ci`. Pentru lucru local, lasă `DATABASE_URL` gol, rulează `npm run db:seed`, apoi `npm run dev`. Aplicația pornește la `http://127.0.0.1:3000`, iar datele locale rămân în `.dev/data`. Pe Windows folosește `npm.cmd` dacă politica PowerShell blochează `npm`.

Pentru o ramură Neon de test, pornește de la [.env.example](.env.example) și pune valorile în `.env.local`. `DATABASE_URL` este conexiunea aplicației, iar `DATABASE_URL_UNPOOLED` este pentru migrări. Pentru autentificare, configurează `BETTER_AUTH_URL` și `BETTER_AUTH_SECRET`. Setările de producție sunt în proiectul Vercel `makeon-filtre`. Păstrează valorile și datele clienților în mediile private.

`npm run db:migrate` aplică migrările pe baza selectată. `npm run db:init-catalog` adaugă catalogul inițial. `npm run admin:create` creează un cont intern cu variabilele private `BOOTSTRAP_ADMIN_*`. Producția are deja schema, un cont intern și cele șase tipuri de filtre. Valabilitățile inițiale sunt de test și trebuie confirmate înainte de utilizarea lor operațională.

## Ce funcționează

- Un client poate avea mai multe aparate, cu orice număr de filtre per aparat și o dată opțională de igienizare. Fiecare filtru are tipul și data lui. Termenul se calculează în luni calendaristice, cu ziua de lucru din `Europe/Bucharest`.
- Din **Filtre** și din **fișa clientului**, acțiunea **Înregistrează schimbul** propune data de azi și acceptă o dată anterioară validă. Recalculează termenul după valabilitatea curentă din catalog, salvează istoricul și anulează notificările pregătite pentru ciclul vechi. Un catalog modificat nu schimbă retroactiv termenele filtrelor montate.
- **Notificări → Actualizează lista** pregătește notificări pentru filtre expirate sau care expiră în cel mult șapte zile. **Vezi emailurile** afișează șabloanele pentru client și echipă, în HTML. Șabloanele au și versiune text. Clientul află că Makeon îl va contacta pentru programare. Echipa primește datele de contact și linkul către fișă.
- Autentificarea este internă, cu înscriere publică dezactivată. Better Auth Dashboard este opțional, prin `BETTER_AUTH_API_KEY`. Setări afișează configurarea Neon și Resend, precum și starea Oblio.

## Următorul pas

**Conectează trimiterea notificărilor din aplicație la Resend.** Cheia și expeditorul se configurează prin `RESEND_API_KEY` și `EMAIL_FROM`. Un test punctual prin API a confirmat livrarea. Aplicația pregătește și previzualizează mesajele, iar expedierea automată este inactivă.

1. Confirmă adresa internă de producție și politica de notificare. Decide când se trimite primul mesaj, dacă se repetă și ce primește echipa când clientul nu are email.
2. Refolosește șabloanele și coada existentă. Urmărește rezultatul separat pentru client și echipă, cu idempotency per mesaj, ca o reîncercare să nu dubleze o livrare deja acceptată. Verifică din nou ciclul filtrului și destinatarul înainte de expediere.
3. Testează cu adrese controlate, apoi stabilește orarul jobului Vercel și momentul activării în producție. `/api/jobs/reminders` este protejat de `CRON_SECRET` și pregătește momentan coada. Programarea reviziilor și facturarea prin Oblio sunt funcționalități ulterioare.

## Unde este codul

| Zonă                          | Fișiere                                                                                                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clienți, aparate și schimburi | [Acțiuni](src/modules/customers/actions.ts), [persistență](src/modules/customers/repository.ts), [acțiune pe rând](src/components/filter-replacement.tsx)                          |
| Date și catalog               | [Calcul termene](src/modules/maintenance/dates.ts), [schema Drizzle](src/db/schema.ts), [migrări](drizzle/), [catalog inițial](src/db/demo-filter-types.ts)                        |
| Notificări                    | [Pregătire și previzualizare](src/modules/notifications/service.ts), [șabloane](src/modules/notifications/email-templates.ts), [endpoint job](src/app/api/jobs/reminders/route.ts) |
| Autentificare                 | [Better Auth](src/lib/auth.ts), [sesiune](src/lib/session.ts)                                                                                                                      |
| Testare                       | [Persistență](tests/persistence.test.ts), [șabloane email](tests/notification-emails.test.ts), [browser](tests/e2e/workspace.spec.ts)                                              |

## Verificare

La acest handoff au trecut TypeScript, Prettier, buildul Next.js, 29 de teste Vitest și 12 scenarii Playwright pe desktop și mobil.

Rulează `npm run typecheck`, `npm run format:check`, `npm run test` și `npm run build`. Pentru Chromium, rulează `npx playwright install chromium` și `npm run test:e2e`. Testele browser pornesc serverul local pe portul 3100 și folosesc o bază PGlite izolată. Când schimbi schema, generează migrările cu `npm run db:generate` și păstrează intacte migrările aplicate.
