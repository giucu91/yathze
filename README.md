
# Yahtzee – Multiplayer (fără autentificare)

Un mic web app pentru Yahtzee în timp real, cu camere pe bază de cod (fără conturi). UI minimalist, modern (Tailwind).

## Funcționalități
- Camere cu cod (4-6 caractere) și lobby cu jucători (până la 6).
- Gazda poate porni jocul.
- Rânduri pe jucători, până la 3 aruncări / tur.
- 5 zaruri cu hold/unhold.
- Tabel de scor cu toate categoriile Yahtzee, previzualizare scor înainte de alegere.
- Sincronizare în timp real via WebSockets (Socket.IO).

> Notă: Regulile sunt cele standard, inclusiv bonusul de 35 de puncte la 63+ în zona de sus.

## Cum rulezi local
1. Instalează Node.js v18+.
2. Descarcă acest proiect și rulează:
   ```bash
   npm install
   npm start
   ```
3. Deschide `http://localhost:3000` în browser. Trimite codul camerei prietenilor tăi (trebuie să expui portul public dacă nu sunteți în aceeași rețea sau folosește un serviciu de hosting).

## Deploy (rapid)
### Varianta A: Railway / Render / Fly.io
- Creează o aplicație “Web Service” din acest repo/zip.
- Setări:
  - **Start Command**: `npm start`
  - **Port**: 3000
- Activează „auto deploy” dacă vrei.
- După deploy, partajează URL-ul aplicației, de ex. `https://yahtzee-app.onrender.com`.

### Varianta B: VPS / Docker
- Rulează direct `npm start` pe server (Node 18+).
- Sau creează un container:
  ```Dockerfile
  FROM node:18-alpine
  WORKDIR /app
  COPY package.json package-lock.json* ./
  RUN npm install --production
  COPY . .
  EXPOSE 3000
  CMD ["npm","start"]
  ```

## Personalizare
- Culori/UI: editează `public/styles.css` și Tailwind CDN.
- Limite jucători: `MAX_PLAYERS` în `server.js`.
- Logica scor: `scoreCategory` în `server.js` (validare) / `public/app.js` (preview).

## Limitări inițiale
- Fără chat și fără reconectare sofisticată.
- Persistență doar în memorie (dacă repornești, camerele se pierd).
- Nu gestionează scoruri multiple de Yahtzee bonus.

Poți desigur extinde cu: chat, timeouts pe tură, salvare în DB, theme switch, etc.
