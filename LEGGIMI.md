# DEMK house

Il sito dei turni di pulizia per Marco, Davide, Kiril ed Enrico (Leryn).
È separato dal Fanta-Accademia: ne riprende solo lo stile.

## File
- `index.html`, `style.css`, `app.js`, `icons.js`: il sito
- `config.js`: Firebase ed eventi con countdown
- `img/`: immagini degli eventi
- `database.rules.json`: regole da incollare in Firebase
- `.nojekyll`: serve a GitHub Pages, non toccarlo

## Cosa si fa nel sito
Niente punti e niente classifica: è un piccolo social della casa.
- Turni: si segnano "Fatto", si chiede un cambio, gli altri rispondono "Lo faccio io".
- Spesa: "Manca qualcosa", poi chi la compra preme "Preso" (si può annullare).
- Eventi: dal "+" → "Organizza un evento" (cena, cinema, festa). Compare in Oggi e in Bacheca,
  ognuno preme "Ci sto". Sparisce da Oggi a fine giornata.
- Eventi speciali con countdown (tipo Avengers): si aggiungono a mano in `config.js`.
- Profilo e password si chiedono solo al primo accesso; dopo, il logo e poi subito la home.

---

## Metterlo online (GitHub Pages + Firebase)

GitHub Pages pubblica solo file fissi: i dati condivisi (turni fatti, spesa, bacheca)
stanno su Firebase, come per il Fanta, ma in un progetto **nuovo e separato**.

### 1. Firebase (una volta sola, ~10 minuti)
1. https://console.firebase.google.com → **Aggiungi progetto** → nome `demk-house` (Analytics non serve).
2. **Build → Realtime Database → Crea database** → posizione **Europa (europe-west1)** → modalità bloccata.
3. Scheda **Regole** del database: incolla il contenuto di `database.rules.json` → **Pubblica**.
4. **Build → Authentication → Inizia → Email/password → Attiva**.
5. Scheda **Users → Aggiungi utente**, quattro volte (password: quella scelta da ognuno):
   - `marco@demk.house`
   - `davide@demk.house`
   - `kiril@demk.house`
   - `enrico@demk.house`
6. **Impostazioni progetto (ingranaggio) → Le tue app → Web `</>`** → registra l'app (niente Hosting)
   → copia `apiKey`, `authDomain`, `databaseURL`, `projectId`, `appId` dentro `config.js`.

Da quel momento la password la controlla Firebase: ognuno può avere la sua
(la cambi da Authentication → Users → ⋮ → Reimposta password).
Le regole lasciano leggere e scrivere solo quei quattro account.

### 2. GitHub Pages
1. Su github.com → **New repository** → nome `demk-house` → **Public** → Create.
2. **Add file → Upload files** → trascina **tutto il contenuto** di questa cartella
   (anche `img/` e `.nojekyll`; su Mac i file con il punto si vedono con Cmd+Shift+.) → Commit.
3. **Settings → Pages → Source: Deploy from a branch → main / (root) → Save**.
4. Dopo un minuto il sito è su `https://TUONOME.github.io/demk-house/`.

### 3. Ultimo passaggio
In Firebase: **Authentication → Settings → Authorized domains → Add domain** → `TUONOME.github.io`.

### Aggiornare il sito
Ricarica su GitHub solo i file cambiati. Se il telefono mostra la versione vecchia,
in `index.html` aumenta il numero dopo `?v=` nei quattro collegamenti a css/js.
