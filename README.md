# STOP Live

Aplicación web del juego “Stop”, también conocido como “Basta” o “Tutti Frutti”.
Permite jugar localmente o crear una sala online, compartir un código y jugar en
tiempo real.

## Funciones

- Partidas locales sin backend.
- Salas online de 2 a 12 jugadores con código aleatorio de 6 dígitos.
- Anfitrión participante o en modo juez.
- Banco editable de categorías y rotación sin repeticiones.
- Letra aleatoria del abecedario español.
- Puntuación manual, marcador acumulado e historial de rondas.
- Estado local persistido en `localStorage`.
- Salas online temporales almacenadas en Netlify Blobs.
- Interfaz responsiva para desktop y móvil.

## Desarrollo local

```bash
npm install
npm run dev:online
```

Netlify Dev sirve la interfaz de Vite y las rutas `/api/*` de Netlify Functions.
Las Functions viven en `netlify/functions/` y las salas online usan el store
`stop-online-rooms`. La limpieza de salas vencidas se ejecuta cada hora.

## Pruebas y build

```bash
npm test
npm run build
npm run netlify:build
```

`npm run build` valida TypeScript y genera la aplicación en `dist/`.
`npm run netlify:build` reproduce el build completo que ejecuta Netlify,
incluyendo el empaquetado de las Functions. `dist/` y `.netlify/` son salidas
generadas y no deben editarse a mano.

## Publicación en Netlify

```bash
npm run deploy:preview
npm run deploy:prod
```

El primer comando crea un deploy de vista previa y el segundo publica en
producción. El proyecto existente está vinculado localmente mediante
`.netlify/state.json`.

Guía vigente: [docs/NETLIFY_DEPLOYMENT.md](docs/NETLIFY_DEPLOYMENT.md)
