# Favicon con S

## Diseño

El favicon usa un fondo morado `#46178F`, esquinas redondeadas y una letra `S` naranja `#FFA602`, centrada, gruesa y sin elementos adicionales. El archivo es SVG para conservar nitidez en todos los tamaños.

## Integración

El recurso vive en `public/favicon.svg` y `index.html` lo declara con `rel="icon"` y `type="image/svg+xml"`. Vite lo copiará sin transformación al directorio de producción.

## Verificación

El SVG debe ser XML válido, el build debe terminar correctamente y `dist/favicon.svg` debe conservar ambos colores.
