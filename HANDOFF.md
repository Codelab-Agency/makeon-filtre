# Makeon Service · Handoff

Actualizat pe 4 decembrie 2026. Proiectul este o aplicație internă pentru o singură firmă de service. Interfața este în română, cu texte scurte. Vercel preia automat ramura `main`. [GitHub](https://github.com/Codelab-Agency/makeon-filtre) · [Aplicație](https://filtre.code-lab.ro)

## Pornire pe alt laptop

Urmează pașii din [README](README.md) pentru instalare și contul fictiv local. Folosește Node.js 22+ și `npm ci`. Pentru lucru local, lasă `DATABASE_URL` gol, rulează `npm run db:seed`, apoi `npm run dev`. Aplicația pornește la `http://127.0.0.1:3000`, iar datele locale rămân în `.dev/data`. Pe Windows folosește `npm.cmd` dacă politica PowerShell blochează `npm`.

Pentru o ramură Neon de test, pornește de la [.env.example](.env.example) și pune valorile în `.env.local`. `DATABASE_URL` este conexiunea aplicației, iar `DATABASE_URL_UNPOOLED` este pentru migrări. Pentru autentificare, configurează `BETTER_AUTH_URL` și `BETTER_AUTH_SECRET`. Setările de producție sunt în proiectul Vercel `makeon-filtre`. Păstrează valorile și datele clienților în mediile private.

`npm run db:migrate` aplică migrările pe baza selectată. `npm run db:init-catalog` adaugă catalogul inițial. `npm run admin:create` creează un cont intern cu variabilele private `BOOTSTRAP_ADMIN_*`. Producția are deja schema, un cont intern și cele șase tipuri de filtre. Valabilitățile inițiale sunt de test și trebuie confirmate înainte de utilizarea lor operațională.

## Ce funcționează

- Un client poate avea mai multe locații și aparate. Aparatele folosesc implicit prima locație, iar selectorul se poate schimba și ulterior. CUI-ul, țara, județul, localitatea și adresa de facturare se editează din fișa clientului. Pentru județul București, localitatea trebuie să fie unul dintre cele șase sectoare. Un aparat poate avea orice număr de filtre și o dată opțională de igienizare. Termenul fiecărui filtru se calculează în luni calendaristice, cu ziua de lucru din `Europe/Bucharest`.
- **Abonament și facturi** salvează data de facturare lunară și tariful. Panoul arată abonamentele de facturat, iar jobul poate trimite un email intern. Echipa confirmă emiterea și încasarea în Makeon, cu scriere în Oblio. Fluxul nu emite automat și nu modifică recurența din Oblio. Vezi configurarea în [README](README.md).
- Din **Filtre** și din **fișa clientului**, acțiunea **Schimb filtru** se află la capătul rândului și deschide alegerea datei. Propune azi și acceptă o dată anterioară validă. Recalculează termenul după valabilitatea curentă din catalog, salvează istoricul și anulează notificările pregătite pentru ciclul vechi. Un catalog modificat nu schimbă retroactiv termenele filtrelor montate.
- Fișa clientului permite ștergerea clientului și a aparatelor, cu confirmare. Pe mobil, editarea datelor și ștergerea clientului se află în meniul de acțiuni. Filtrele se elimină din editorul aparatului, apoi se salvează aparatul. Ștergerea scoate înregistrările din lucru prin dezactivare, păstrează istoricul și facturile și anulează notificările de mentenanță pregătite. Ștergerea clientului oprește facturarea nouă din Makeon și nu modifică documentele din Oblio.
- **Notificări → Actualizează lista** pregătește notificări pentru filtre expirate sau care expiră în cel mult șapte zile. **Vezi emailurile** afișează șabloanele pentru client și echipă, în HTML. Șabloanele au și versiune text. Clientul află că Makeon îl va contacta pentru programare. Echipa primește datele de contact și linkul către fișă.
- Autentificarea este internă, cu înscriere publică dezactivată. Better Auth Dashboard este opțional, prin `BETTER_AUTH_API_KEY`. Setări afișează configurarea Neon și Resend, precum și starea Oblio.

## Următorul pas

**Înainte de publicare**, aplică migrările până la `0009_appliance_archive` pe baza vizată prin `npm run db:migrate`. Migrarea lasă aparatele existente active. Pentru abonamentele existente se păstrează prima lună, cu ziua 1 ca dată implicită. Testele folosesc date fictive locale, fără migrare pe Neon și fără emitere, încasare sau email real.

Pentru viitoarea integrare Oblio, câmpurile de facturare `billingAddress`, `billingCity`, `billingCounty` și `billingCountry` corespund proprietăților `address`, `city`, `state` și `country` din client. [Documentația API Oblio](https://www.oblio.eu/api) · [Regula pentru București](https://www.oblio.eu/integrari/e-factura)

**Verifică trimiterea Resend pe un mediu de test înainte de activare.** Codul folosește coada existentă și nu cere migrare. Clientul nu mai primește al doilea email la expirare. Echipa primește o notificare separată pe ciclu chiar dacă clientul nu are email. Jobul zilnic este definit în `vercel.json`. Trimiterea rămâne oprită până când sunt completate setările din [README](README.md) și este activată explicit.

Înainte de activarea în producție, verifică lista de mesaje pregătite și că adresa echipei poate primi email (testul anterior a raportat o căsuță plină). Confirmarea Resend din aplicație nu este dovada livrării. Programarea reviziilor rămâne o funcționalitate ulterioară.

## Unde este codul

| Zonă                          | Fișiere                                                                                                                                                                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clienți, aparate și schimburi | [Acțiuni](src/modules/customers/actions.ts), [persistență](src/modules/customers/repository.ts), [acțiune pe rând](src/components/filter-replacement.tsx)                                                                              |
| Date și catalog               | [Calcul termene](src/modules/maintenance/dates.ts), [schema Drizzle](src/db/schema.ts), [migrări](drizzle/), [catalog inițial](src/db/demo-filter-types.ts)                                                                            |
| Notificări                    | [Pregătire și previzualizare](src/modules/notifications/service.ts), [expediere](src/modules/notifications/delivery.ts), [șabloane](src/modules/notifications/email-templates.ts), [endpoint job](src/app/api/jobs/reminders/route.ts) |
| Autentificare                 | [Better Auth](src/lib/auth.ts), [sesiune](src/lib/session.ts)                                                                                                                                                                          |
| Testare                       | [Persistență](tests/persistence.test.ts), [șabloane email](tests/notification-emails.test.ts), [browser](tests/e2e/workspace.spec.ts)                                                                                                  |

## Verificare

Rulează `npm run typecheck`, `npm run format:check`, `npm run test` și `npm run build`. Pentru Chromium, rulează `npx playwright install chromium` și `npm run test:e2e`. Testele browser pornesc serverul local pe portul 3100 și folosesc o bază PGlite izolată. Când schimbi schema, generează migrările cu `npm run db:generate` și păstrează intacte migrările aplicate.
