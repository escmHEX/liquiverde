# LiquiVerde

LiquiVerde calcula cuánto puedes ahorrar al cambiar de marca y cómo varía la huella de carbono de tu compra. Conserva la cantidad, el formato y el tipo de cada producto.

## Ejecutar la tienda

Necesitas Docker Desktop o Docker Engine con Compose v2. En Windows, macOS o Linux, abre una terminal en la carpeta del proyecto y ejecuta

```sh
docker compose --env-file .env.example up --build -d --wait
```

El comando inicia la tienda y la API, prepara PostgreSQL y carga los 180 productos. Abre [LiquiVerde](http://127.0.0.1:8180/).

1. Busca un producto, código o categoría. Dentro de una categoría puedes filtrar por marca, precio y formato.
2. Pulsa **Elegir** o abre la foto. En **Elegir producto**, las marcas aparecen de menor a mayor precio. Elige una y pulsa **Agregar a mi lista**.
3. Abre **Mi lista** y ajusta las cantidades. Pulsa **Optimizar compra** si hay cambios disponibles. Si la lista ya coincide con la propuesta o la consulta falla, pulsa **Ir a pagar**.
4. Si hay una propuesta, revisa los cambios de marca, el ahorro y el impacto ambiental. Elige **Usar propuesta** o **Seguir con mi lista**. También puedes abrir **Optimizar compra** desde el catálogo y ajustar el presupuesto o la prioridad en **Preferencias**.
5. Revisa el total y pulsa **Confirmar pedido**. La API simula la confirmación contra entrega. Devuelve un número de pedido sin guardar datos personales, generar cobros ni enviar productos.

Para detener la aplicación y conservar la base de datos, ejecuta

```sh
docker compose --env-file .env.example down
```

## Cómo se elige la compra

- **Equivalencias.** Cada producto se compara con otras tres marcas del mismo grupo. Una bolsa de arroz de 1 kg solo se puede sustituir por otra del mismo tipo y peso.
- **Sostenibilidad.** Cada producto recibe hasta 100 puntos según el precio, el impacto ambiental y los factores sociales. La huella de carbono se muestra por separado.
- **Optimización.** El algoritmo de mochila compara combinaciones de marcas para toda la lista. Si el presupuesto es insuficiente, muestra la compra completa más económica.


Por ejemplo, dos bolsas de arroz y un paquete de tallarines de Raíz Cordillera cuestan **4.670 CLP**. Con la prioridad equilibrada la sugerencia cuesta **4.270 CLP** y ahorras **400 CLP**.

Consulta las [fórmulas y el ejemplo completo](docs/algorithms.md) y los [datos del catálogo](docs/dataset.md).

## Tiendas y uso sin conexión

En **Tiendas** puedes buscar por comuna, ordenar por cercanía y abrir la ruta en Google Maps. Los 27 puntos en Chile son ficticios. La ubicación se solicita al pulsar **Cerca de mí** y se descarta al cerrar el panel.

Para instalar la aplicación, abre la tienda en la dirección local o por HTTPS y elige la opción de instalación del navegador. En iPhone, usa **Compartir** y **Añadir a pantalla de inicio** en Safari.

Tras la primera descarga puedes consultar el catálogo, filtrar, armar tu lista y buscar tiendas sin conexión. Verás la fecha de los precios guardados. La lista y las preferencias se conservan mientras la página siga abierta. La confirmación de pedidos, las sugerencias, el mapa y las rutas necesitan conexión.

## Configuración y API

Para usar otros valores, copia `.env.example` como `.env` y cambia `--env-file .env.example` por `--env-file .env` en los comandos de Docker. Mantén el archivo privado.

| Variable | Uso |
| --- | --- |
| `WEB_PORT` | Puerto de la tienda y la API. El valor inicial es `8180`. |
| `POSTGRES_PASSWORD` | Contraseña inicial de PostgreSQL. Usa una contraseña propia fuera del entorno local. |

Compose configura la conexión interna a PostgreSQL. Usa una base dedicada porque cada carga reemplaza el catálogo.

Abre [Swagger](http://127.0.0.1:8180/api/docs) para probar la API. En `POST /api/v1/optimize`, pulsa **Try it out**, pega este ejemplo y pulsa **Execute**.

```json
{
  "items": [
    { "productId": "rice-raiz-cordillera", "quantity": 2 },
    { "productId": "pasta-raiz-cordillera", "quantity": 1 }
  ],
  "budget": 4670,
  "priority": "balanced"
}
```

La [guía de la API](docs/api.md) cubre los filtros, la paginación y los errores. Para identificar alimentos fuera del catálogo, la tienda puede consultar [Open Food Facts](https://world.openfoodfacts.org/) por código de barras. El mapa usa [OpenStreetMap](https://www.openstreetmap.org/copyright). Ambos servicios requieren internet y funcionan sin clave.

## Desarrollo y pruebas

El frontend usa React y Vite. La API usa NestJS con Express, Prisma y PostgreSQL. Los tipos compartidos están en `packages/shared`.

Con Node.js 22.23.2 y pnpm 11.25.0, ejecuta desde la raíz

```sh
pnpm install --frozen-lockfile
pnpm prisma:generate
pnpm lint
pnpm typecheck
pnpm test:coverage
pnpm build
```

Con la tienda en ejecución y Chrome instalado, corre `pnpm exec playwright test`. GitHub Actions también comprueba el arranque de Docker y los límites de la API.

## Uso de IA

Definí el alcance de la aplicación, las prioridades de compra, los algoritmos a utilizar, los criterios de diseño y la arquitectura subyacente. Además, realicé los prototipos de la interfaz y ajusté los flujos de búsqueda y compra.

Utilicé IA generativa para investigar precios, preparar el catálogo, generar imágenes, crear prototipos, apoyarme en la implementación del frontend y backend, automatizar pruebas y realizar ciertas revisiones de completitud.

## Licencia

El proyecto se ofrece exclusivamente para [evaluación técnica](LICENSE). Se excluye el uso comercial.
