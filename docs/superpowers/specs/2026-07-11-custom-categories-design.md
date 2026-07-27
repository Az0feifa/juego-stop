# Categorias personalizadas del anfitrion

## Objetivo

Permitir que el anfitrion combine las categorias existentes con categorias propias antes de crear una sala, y cambiar la llamada principal de la portada de "Crear partida" a "Empezar".

## Experiencia

- La portada muestra el boton `Empezar` y conserva su comportamiento actual.
- El formulario `Crear sala` mantiene el selector de categorias existentes.
- Debajo del selector se muestra un campo de texto multilínea para categorias personalizadas.
- Se aceptan nombres separados por comas o saltos de linea.
- Una vista previa muestra las categorias validas y permite eliminarlas individualmente.
- Las categorias personalizadas se seleccionan automaticamente y se suman al total de categorias de la partida.

## Validacion

- Cada nombre se normaliza eliminando espacios repetidos y espacios exteriores.
- Los duplicados se comparan sin distinguir mayusculas ni acentos, tanto entre categorias personalizadas como contra el banco existente.
- Cada nombre puede contener hasta 40 caracteres.
- Se permiten como maximo 20 categorias personalizadas y 40 categorias totales.
- El servidor vuelve a validar todos los datos y genera identificadores propios para las categorias aceptadas.
- La sala siempre debe conservar al menos una categoria seleccionada.

## Datos y servidor

El cliente enviara `customCategoryNames: string[]` junto con `categoryIds`. La funcion de Netlify combinara las categorias predefinidas seleccionadas con las personalizadas validadas y almacenara el resultado en `room.categories`, por lo que el flujo existente de rondas, respuestas, puntuacion e historial continuara usando el mismo tipo `Category`.

## Verificacion

- Comprobar la normalizacion y eliminacion de duplicados con una prueba ejecutable de TypeScript.
- Ejecutar la compilacion de produccion.
- Probar localmente la portada, la vista previa, la eliminacion de una categoria y la creacion de una sala con una categoria personalizada.
- Desplegar a produccion en el sitio Netlify enlazado y verificar el contenido publicado.
