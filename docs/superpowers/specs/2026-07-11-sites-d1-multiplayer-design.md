# Migración de STOP Live a Sites con D1

## Objetivo

Publicar el juego STOP como un sitio privado en Sites y migrar el multijugador completo desde Netlify Functions y Netlify Blobs a la infraestructura de Sites. La experiencia visual, las reglas y el contrato del cliente se conservarán.

## Alcance

La migración incluye crear salas, unirse mediante código, sincronizar participantes, iniciar y detener rondas, guardar respuestas, revisar y asignar puntuaciones, avanzar a la siguiente ronda, abandonar, terminar partidas y eliminar salas vencidas. No se añadirán nuevas reglas, autenticación de usuarios, archivos subidos ni funciones sociales.

## Arquitectura

La aplicación conservará su interfaz React y las rutas públicas `/api/game/:action`. La implementación del servidor se adaptará al runtime compatible con Sites. D1 será la fuente de verdad para salas y partidas.

El esquema separará responsabilidades en tablas para salas, jugadores, rondas, respuestas, puntuaciones e historial cuando esa separación permita actualizaciones atómicas. Los datos de configuración pequeños que siempre cambian como una unidad podrán mantenerse serializados en la fila de la sala. Todas las mutaciones que afecten varias filas se ejecutarán en una transacción.

La configuración lógica de D1 se declarará en `.openai/hosting.json`, y las migraciones versionadas formarán parte del proyecto y del paquete de publicación.

## Flujo multijugador

El anfitrión crea una sala de seis dígitos, elige participantes, categorías, cantidad de categorías por ronda, letras difíciles y si participa. Recibe un token secreto y comparte únicamente el código.

Los jugadores entran con código y nombre mientras la sala está en espera. Cada jugador recibe su propio token. Durante una ronda de 60 segundos, el cliente guarda respuestas y consulta el estado aproximadamente cada 1.5 segundos. Un jugador puede pulsar STOP; el vencimiento del reloj también detiene la ronda.

En revisión, el anfitrión ve las respuestas y asigna 0, 50 o 100 puntos. Después guarda la ronda, muestra el marcador y decide iniciar otra ronda o finalizar la partida.

## Consistencia y concurrencia

Las operaciones sensibles leerán, validarán y escribirán dentro de una transacción. La API comprobará el estado esperado de la sala antes de cada acción para impedir, por ejemplo, empezar dos rondas o guardar puntuaciones después de avanzar. Las respuestas del cliente seguirán usando el estado confirmado por el servidor.

## Seguridad y validación

Los tokens de anfitrión y jugadores se generarán con entropía criptográfica y se almacenarán únicamente como hashes. La API mantendrá los límites actuales de tamaño de solicitud, nombres, respuestas, categorías y participantes. Las respuestas durante una ronda solo serán visibles para su dueño; el anfitrión y los demás jugadores podrán verlas cuando la ronda termine según el comportamiento actual.

Todas las respuestas de la API usarán `Cache-Control: no-store`. Los errores diferenciarán solicitudes inválidas, falta de autorización, sala inexistente o vencida y conflictos de estado sin revelar tokens ni detalles internos.

## Expiración y limpieza

Una sala vencerá después de 30 minutos sin actividad o dos horas de vida. Cada lectura comprobará la expiración y eliminará la sala cuando corresponda. También se añadirá limpieza programada si el runtime de Sites ofrece esa capacidad; la corrección no dependerá de esa tarea programada.

## Compatibilidad del cliente

`src/onlineApi.ts` conservará el mismo contrato público para minimizar cambios en `OnlineGame`. Las sesiones seguirán guardándose localmente en el navegador. Si una sesión ya no es válida después de la migración o una sala venció, el cliente borrará su sesión y mostrará un mensaje comprensible.

## Pruebas y validación

Se cubrirán las reglas del servidor con pruebas centradas en creación, ingreso, autorización, respuestas privadas, STOP, expiración automática, puntuación, guardado, siguiente ronda, abandono, cierre y vencimiento. También se validarán conflictos concurrentes representativos.

La entrega requerirá que las pruebas existentes y nuevas pasen, que el build de producción termine correctamente y que el paquete incluya la configuración y migraciones de D1. Después se publicará una versión privada en Sites y se comprobará que el despliegue finalice correctamente.

## Resultado esperado

El usuario recibirá una URL privada de Sites desde la que varios dispositivos podrán crear o unirse a la misma sala y completar una partida compartida sin depender de Netlify.
