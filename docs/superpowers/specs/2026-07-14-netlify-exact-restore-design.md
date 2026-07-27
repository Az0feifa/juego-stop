# Restauración exacta del despliegue de Netlify

## Objetivo

Restaurar el proyecto local a la versión antigua que está publicada en el
proyecto Netlify `stopjuego` (`ee617d77-11b1-468a-9b01-20af6b8701dc`). La
restauración debe permitir que futuras publicaciones desde esta carpeta usen
Netlify Functions y Netlify Blobs sin mezclar archivos, dependencias o procesos
de Sites, Worker o D1.

La fuente autoritativa es el despliegue de producción de Netlify con ID
`6a527041516e21db2f5a3abb`, publicado el 11 de julio de 2026. Sus artefactos
locales están conservados en `.netlify/functions/*.zip`,
`.netlify/functions-serve/` y `.netlify/netlify.toml`.

## Alcance

La restauración incluye:

- La aplicación Vite + React que corresponde al despliegue antiguo.
- La Function `game` expuesta en `/api/game/:action` para `POST` y `OPTIONS`.
- La Function programada `cleanup-games`, ejecutada cada hora.
- El Blob Store global `stop-online-rooms` con consistencia fuerte.
- Los scripts de desarrollo, build, preview y despliegue usados por Netlify.
- La configuración de seguridad, caché y fallback de SPA de `netlify.toml`.
- Documentación y verificaciones locales coherentes con Netlify.

Quedan fuera de alcance las mejoras internas posteriores a la migración a
Sites/D1. No se portarán el repositorio con control de versión, el Worker de
Sites, D1 ni sus migraciones.

## Arquitectura restaurada

El navegador seguirá usando rutas relativas bajo `/api/game`. Netlify enviará
`/api/game/:action` a `netlify/functions/game.ts`. La Function validará el
método, el tamaño y el JSON de la solicitud, ejecutará una de las once acciones
del juego y devolverá JSON con `Cache-Control: no-store`.

Las salas se almacenarán como objetos JSON con claves `room-<codigo>` en el
store global `stop-online-rooms`. El store usará consistencia fuerte para que
una lectura posterior a una escritura observe el estado más reciente. La
Function `cleanup-games.ts` listará las claves `room-` cada hora y eliminará las
salas con más de treinta minutos de inactividad o cuya expiración total haya
vencido.

El frontend se construirá con Vite en `dist/`. Netlify servirá los archivos
estáticos, aplicará caché inmutable a `/assets/*`, aplicará las cabeceras de
seguridad históricas y reescribirá las demás rutas a `/index.html`.

## Fuente de restauración

No se copiará a mano una aproximación de la lógica antigua. El TypeScript
original de ambas Functions se recuperará de `sourcesContent` en los mapas de
fuente incluidos en los ZIP publicados. El `package.json` histórico se
recuperará del ZIP de `game`, que declara:

- `@netlify/blobs` `^10.1.0`.
- `@netlify/functions` `^5.3.0`.
- React, TypeScript y Vite en las versiones/rangos publicados.
- `dev:online`, `netlify:build`, `deploy:preview` y `deploy:prod`.

La configuración fuente de `netlify.toml` se reconstruirá desde la
configuración efectiva conservada en `.netlify/netlify.toml`, eliminando las
rutas absolutas generadas localmente.

## Limpieza de Sites y D1

Se eliminarán los componentes exclusivos de la plataforma abandonada:

- `.openai/hosting.json`.
- `build/sites-vite-plugin.ts`.
- `db/schema.ts`.
- `drizzle/0001_rooms.sql`.
- `src/server/`.
- Las dependencias `@cloudflare/vite-plugin` y `@cloudflare/workers-types`.
- La configuración Cloudflare/D1 de `vite.config.ts`.
- Las pruebas de API, servicio, repositorio y empaquetado que describen Sites o
  D1 en lugar de la versión publicada.
- La documentación que afirma que Netlify es únicamente histórico.

`dist/` y `.netlify/` seguirán siendo directorios generados e ignorados. No se
usarán como ubicación de código mantenible después de recuperar las fuentes.

## Compatibilidad de datos

Se conservarán exactamente el nombre `stop-online-rooms` y el esquema JSON de
la Function antigua. Esto permite que el código restaurado sea compatible con
el almacenamiento del proyecto Netlify existente. Las salas expiran en un
máximo de dos horas, por lo que no se requiere migración desde D1 ni conversión
de datos históricos.

## Manejo de errores y seguridad

La restauración conservará el comportamiento publicado:

- Límite de 32.000 caracteres por solicitud.
- Tokens de sesión de 64 caracteres hexadecimales almacenados como hash
  SHA-256.
- Respuestas `401`, `404`, `405` y `400` según la lógica histórica.
- Respuestas de juego no almacenables en caché.
- Respuestas `OPTIONS` con estado `204`.
- Cabeceras CSP, `X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy` y `Permissions-Policy` en contenido estático.

No se añadirán CORS ni secretos en el repositorio.

## Verificación

La restauración se validará en cuatro niveles:

1. Pruebas locales de las utilidades del frontend que pertenecen a la versión
   restaurada.
2. `npm run build` para validar TypeScript y generar el frontend.
3. `npm run netlify:build` para comprobar que Netlify empaqueta exactamente las
   Functions `game` y `cleanup-games`, reconoce la ruta y conserva el schedule.
4. Un deploy preview en el proyecto enlazado, seguido de pruebas manuales de
   carga, creación de sala, unión, lectura de estado y partida compartida.

El deploy de producción solo se realizará después de que el preview funcione.
Se verificará el despliegue final mediante su estado `ready`, la presencia de
las dos Functions, la programación horaria y una prueba funcional en
`https://stopjuego.netlify.app`.

## Criterios de aceptación

- El proyecto local no contiene infraestructura ejecutable de Sites, Worker o
  D1.
- Las fuentes mantenibles de las dos Functions coinciden con `sourcesContent`
  del despliegue de producción indicado.
- El build de Netlify detecta dos Functions: `game` y `cleanup-games`.
- `/api/game/:action` conserva las once acciones de la versión publicada.
- Las salas usan `stop-online-rooms` y la limpieza se ejecuta `@hourly`.
- El frontend abre y el modo multijugador funciona en un deploy preview.
- Una futura actualización puede realizarse con los scripts de Netlify sin
  depender de Sites/D1.
