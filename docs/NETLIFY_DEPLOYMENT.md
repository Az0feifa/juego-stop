# Deploy en Netlify

STOP Live publica la aplicación Vite y sus rutas online en un único proyecto de
Netlify. Las Netlify Functions están en `netlify/functions/`; `game.ts` atiende
la API de salas y `cleanup-games.ts` elimina salas vencidas cada hora. Ambas
usan el store de Netlify Blobs `stop-online-rooms` con consistencia fuerte.

## Desarrollo local

Instalar dependencias y arrancar el entorno online:

```bash
npm install
npm run dev:online
```

Netlify Dev inicia Vite y expone las rutas `/api/*` de las Functions en el mismo
entorno local. `.netlify/state.json` vincula este directorio con el proyecto
existente; no se debe ejecutar una inicialización que cree o vincule otro
proyecto.

## Validación y build

Antes de publicar:

```bash
npm test
npm run build
npm run netlify:build
```

`npm run build` ejecuta la comprobación de TypeScript y genera la aplicación en
`dist/`. `npm run netlify:build` reproduce el build completo de Netlify y
empaqueta `game` y `cleanup-games`. Tanto `dist/` como `.netlify/` son
directorios generados: no deben editarse ni versionarse.

## Deploy de vista previa

Con la validación y el build completos:

```bash
npm run deploy:preview
```

Este comando publica `dist/` en una URL de vista previa sin reemplazar la
versión de producción. Verificar allí la carga de la aplicación y el flujo de
crear, unirse y finalizar una sala.

## Deploy de producción

Después de validar el deploy de vista previa:

```bash
npm run deploy:prod
```

Este comando publica `dist/` en producción dentro del proyecto ya vinculado.
Tras el deploy, verificar la aplicación y confirmar que están incluidas las
Functions `game` y `cleanup-games`, que la ruta de juego responde y que la
limpieza conserva su programación horaria.
