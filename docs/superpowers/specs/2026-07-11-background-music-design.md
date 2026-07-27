# Musica de fondo continua

## Objetivo

Reproducir `musica.mp3` de forma continua durante toda la sesion y ofrecer un control global para silenciar o reactivar el audio sin interferir con el juego.

## Comportamiento

- El volumen inicial es 50%.
- El reproductor intenta comenzar al cargar la app.
- Si el navegador bloquea la reproduccion automatica, vuelve a intentarlo con la primera interaccion de teclado o puntero.
- La pista se reproduce en loop y no se reinicia al cambiar de pantalla.
- El estado de silencio se guarda en `localStorage`; la posicion de reproduccion no se guarda.
- El boton global muestra un icono de volumen o silencio, tiene nombre accesible y permanece visible en todas las pantallas.

## Diseno

El control es un boton circular compacto, fijo en la esquina inferior derecha y separado de los bordes mediante areas seguras. Usa los colores morado y naranja existentes, un z-index superior a la interfaz y no contiene texto visible.

## Verificacion

Se comprobara el volumen configurado y la preferencia guardada con una prueba ejecutable, el build de Vite, la carga real del MP3, el atributo loop, la continuidad al cambiar de pantalla, el cambio de icono y estado al silenciar, y el layout en movil y escritorio.
