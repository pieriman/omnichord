# Omnichord Studio (Standalone App)

Sintetizzatore polifonico **autonomo** estratto da MVCCA Land: accordi (36 voci Major / Minor / 7th), Strumplate 14 corde, tastiera melodica 2 ottave, Theremin XY, **Piano Roll bloccato sugli accordi**, **Drum Machine 16 step** (7 preset tra cui *Psytrance*, *Elettronica Lenta*, *Ballabile / Gasante* + `ROLL Custom`), Mixer, salvataggi locali, registrazione audio live, **Export WAV offline** e import/export **JSON & MIDI (`.mid`)**.

Pronto per essere pubblicato su **GitHub Pages**, **Vercel** o **Netlify**, e installabile offline come **PWA** su desktop e smartphone.

---

## Comandi locali

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Esegue i unit test di sequencer, Piano Roll, MIDI/JSON e WAV
npm run lint     # Controllo TypeScript (tsc --noEmit)
npm run build    # Genera la build statica pronta in dist/
```

---

## Come spostarlo in un nuovo repository GitHub

1. **Crea un nuovo repository vuoto** su GitHub (es. `omnichord-studio`), pubblico se vuoi usare GitHub Pages gratis.
2. Copia **solo il contenuto** della cartella `standalone-omnichord/` nella cartella del nuovo repository (inclusa la cartella nascosta `.github/`!).
3. Esegui commit e push sul branch `main`:
   ```bash
   git init -b main
   git add .
   git commit -m "Prima versione Omnichord Studio standalone"
   git remote add origin https://github.com/TUO-UTENTE/omnichord-studio.git
   git push -u origin main
   ```
4. Su GitHub vai in **Settings → Pages → Build and deployment → Source** e seleziona **GitHub Actions**.
5. Il workflow `.github/workflows/deploy-pages.yml` farà automaticamente build e deploy su:
   `https://TUO-UTENTE.github.io/omnichord-studio/`

---

## Come collegarlo a MVCCA Land

- **Porta sul Retro**: nel pannello WordPress dei contenuti Backdoor (`apps_list`), aggiungi una nuova app con titolo `"Omnichord Studio"`, descrizione e l’URL pubblicato `https://TUO-UTENTE.github.io/omnichord-studio/`.
- **Pulsante Omnichord su MVCCA Land**: una volta pubblicato l’URL definitivo, basterà puntare quel pulsante esterno al nuovo indirizzo.
