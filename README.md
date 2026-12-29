# LiquiVerde

LiquiVerde te ayuda a elegir marcas según el precio y la sostenibilidad. Al revisar tu lista, puedes ver qué productos cambiarían, cuánto ahorrarías y cómo variaría la huella de carbono. Tú decides qué cambios aceptar.

## Ejecutar la tienda

Necesitas Docker Desktop o Docker Engine con Compose v2. Con Docker en ejecución, abre una terminal en la carpeta del proyecto y ejecuta este comando en Windows, macOS o Linux.

```sh
docker compose --env-file .env.example up --build -d --wait
```

Cuando termine, abre [LiquiVerde](http://127.0.0.1:8180/). El comando inicia la tienda y la API, prepara PostgreSQL y carga el catálogo.

Para detener los servicios y conservar la base de datos, ejecuta lo siguiente.

```sh
docker compose --env-file .env.example down
```

## Probar una compra

1. Busca por nombre, categoría o código de barras. Pulsa **Elegir** para ver las marcas ordenadas por precio.
2. Selecciona una marca, pulsa **Agregar a mi lista** y abre **Mi lista**. Puedes cambiar las cantidades o quitar productos.
3. Continúa según el botón que aparezca en **Mi lista**.
   - **Optimizar compra** muestra las alternativas. Puedes mantener tu marca en productos concretos y elegir **Usar propuesta** o **Seguir con mi lista**.
   - **Ir a pagar** te lleva directamente al resumen si tu lista ya coincide con la propuesta o la consulta falla.
4. Revisa el total y pulsa **Confirmar pedido**. La API simula el pago contra entrega y devuelve un número de pedido. No guarda datos personales ni genera cobros o despachos.

## Cómo se eligen las marcas

La tienda compara **todas las marcas disponibles del mismo tipo de producto y formato**, incluida la que elegiste. Si pides dos paquetes de tallarines de 400 g, la propuesta conserva los dos paquetes, el tipo de pasta y el peso de cada uno.

Cada producto recibe un **puntaje de sostenibilidad de 0 a 100** según su precio, sus emisiones, el envase y factores sociales. La huella de carbono se muestra por separado porque un puntaje más alto puede coincidir con mayores emisiones.

El **algoritmo de mochila multiobjetivo** elige las marcas para la lista completa. Por defecto, busca un equilibrio entre precio y sostenibilidad sin superar el total original. El ahorro es la diferencia entre ese total y el de la propuesta.

Para buscar el menor precio, priorizar la sostenibilidad o fijar un límite más bajo, abre **Optimizar compra** desde el catálogo y entra en **Preferencias**. Si el presupuesto resulta insuficiente, puedes consultar cuánto cuesta la lista completa más barata.

Consulta el [ejemplo paso a paso con las fórmulas](docs/algorithms.md) y la [guía del catálogo](docs/dataset.md).

## Tiendas y uso sin conexión

En **Tiendas** puedes buscar por comuna y abrir una ruta en Google Maps. Los 27 puntos del mapa son ficticios. **Cerca de mí** solicita tu ubicación para ordenar las tiendas por distancia. Al cerrar el panel se descarta la ubicación.

Puedes instalar la aplicación desde el navegador en la dirección local o por HTTPS. En Safari para iPhone, usa **Compartir** y **Añadir a pantalla de inicio**.

Tras la primera descarga completa, puedes consultar el catálogo y su fecha de actualización, filtrar productos, armar tu lista y buscar tiendas sin conexión. La lista y las preferencias se conservan mientras la página siga abierta. Para optimizar, confirmar pedidos, consultar el mapa o abrir rutas necesitas conexión.

## Configuración y API

Los valores de `.env.example` permiten ejecutar la tienda en local. Para personalizarlos, copia ese archivo como `.env`, edítalo y usa `--env-file .env` en ambos comandos de Docker. Mantén `.env` fuera de Git.

| Variable            | Uso                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| `WEB_PORT`          | Puerto de la tienda y la API. Si cambias `8180`, usa el nuevo puerto en los enlaces locales.                    |
| `POSTGRES_PASSWORD` | Contraseña que PostgreSQL utiliza al crear la base de datos. Usa una contraseña propia fuera del entorno local. |

Compose configura la conexión interna a PostgreSQL. Usa una base dedicada porque cada carga reemplaza el catálogo.

Abre [Swagger](http://127.0.0.1:8180/api/docs) para probar los endpoints. La [guía de la API](docs/api.md) explica cómo consultar productos, optimizar una lista y confirmar un pedido con los datos que devuelve tu catálogo.

La consulta de alimentos por código de barras usa [Open Food Facts](https://world.openfoodfacts.org/) cuando el producto no está en la tienda. El mapa usa [OpenStreetMap](https://www.openstreetmap.org/copyright). Ambos servicios requieren internet y funcionan sin clave.

## Desarrollo y pruebas

La tienda usa React y Vite. La API usa NestJS con Express, Prisma y PostgreSQL. Los tipos compartidos están en `packages/shared`.

Para ejecutar las mismas comprobaciones que GitHub Actions, usa Node.js 22.23.2 y pnpm 11.25.0 desde la raíz del proyecto.

```sh
pnpm install --frozen-lockfile
pnpm prisma:generate
pnpm lint
pnpm typecheck
pnpm test:coverage
pnpm build
```

Con la tienda en ejecución y Chrome instalado, ejecuta `pnpm exec playwright test`. GitHub Actions también comprueba el arranque de Docker y los límites de la API.

## Uso de IA

Definí el alcance de la aplicación, las prioridades de compra, los algoritmos a utilizar, los criterios de diseño y la arquitectura subyacente. Además, realicé los prototipos de la interfaz y ajusté los flujos de búsqueda y compra.

Utilicé IA generativa para investigar precios, preparar el catálogo, generar imágenes, crear prototipos, apoyarme en la implementación del frontend y backend, automatizar pruebas y realizar ciertas revisiones de completitud.

## Licencia

El proyecto se ofrece exclusivamente para [evaluación técnica](LICENSE). Se excluye el uso comercial.
