# LiquiVerde

LiquiVerde compara alternativas para una lista de compras en Chile. Permite elegir entre pagar menos, equilibrar precio y sostenibilidad o priorizar el puntaje de sostenibilidad dentro de un presupuesto. Cada sustitución mantiene el tipo de producto, el formato y la cantidad.

## Ejecutar LiquiVerde localmente

Instala Docker Desktop o Docker Engine con Compose v2 y abre una terminal en la raíz del proyecto. Con Docker en ejecución, corre este comando en Windows, macOS o Linux.

```sh
docker compose --env-file .env.example up --build -d --wait
```

Abre [LiquiVerde](http://127.0.0.1:8180). Busca un producto, agrégalo a tu lista y abre **Mi lista**. La sugerencia equilibra el precio y la sostenibilidad sin superar el total de los productos elegidos. Revisa el ahorro total y el plan por semana. En **Preferencias** puedes fijar un límite menor o cambiar la prioridad. Usa **Editar mi lista** para ajustar cantidades.

El comando descarga las imágenes de Docker, crea una base PostgreSQL local, aplica las migraciones y carga 100 productos.

### Buscar una tienda

Abre **Tiendas**, busca una comuna o ciudad y elige un local en la lista o en el mapa. **Cerca de mí** solicita permiso para ordenar las tiendas por distancia en línea recta. La ubicación se mantiene en memoria mientras el panel está abierto. **Cómo llegar** abre Google Maps con el destino elegido para consultar el trayecto.

El directorio contiene 27 puntos ficticios en Chile. Las coordenadas solo indican sectores aproximados. La lista se puede consultar sin conexión. El mapa usa Leaflet y descarga los mosaicos de [OpenStreetMap](https://www.openstreetmap.org/copyright) solo al abrirlo con conexión. Las rutas requieren internet.

### Instalar y comprar sin conexión

Abre la tienda con conexión y espera a que cargue el catálogo. En Chrome o Edge, elige **Instalar LiquiVerde** en el menú del navegador si está disponible. En Safari para iPhone, abre **Compartir** y elige **Añadir a pantalla de inicio**. Usa la dirección local de Docker o HTTPS.

Después de la primera descarga puedes abrir la tienda sin conexión, buscar productos y armar la lista. La franja superior indica cuándo se descargaron los precios. La lista y las preferencias duran mientras mantengas la página abierta. Al recuperar la conexión podrás volver a consultar las sugerencias.

### Probar la API

Abre [Swagger](http://127.0.0.1:8180/api/docs) para probar la API desde el navegador.

1. Busca [arroz](http://127.0.0.1:8180/api/v1/products?search=arroz) o usa el [código de ejemplo 9520000000011](http://127.0.0.1:8180/api/v1/products?search=9520000000011).
2. En Swagger abre `POST /api/v1/optimize`, selecciona **Try it out** y pega este ejemplo.
3. Pulsa **Execute**. Compara el total original de $4.670 con los $3.270 de la combinación más económica. Cambia `priority` a `balanced` o `sustainability` para ver las diferencias.

```json
{
  "items": [
    { "productId": "rice-raiz-cordillera", "quantity": 2 },
    { "productId": "pasta-raiz-cordillera", "quantity": 1 }
  ],
  "budget": 5500,
  "priority": "savings"
}
```

Para detener los servicios sin borrar el volumen usa este comando.

```sh
docker compose --env-file .env.example down
```

## Cómo se calcula el ahorro

La comparación siempre se hace entre listas completas. El costo y el ahorro se expresan en pesos enteros. Un ahorro negativo significa que la alternativa cuesta más.

$$
A = \sum_i q_i (p_{i,\mathrm{original}} - p_{i,\mathrm{elegido}})
$$

El motor de mochila multiobjetivo elige una opción equivalente por línea. Si ninguna combinación cabe en el presupuesto, devuelve `feasible: false` y el costo mínimo para comprar todo. Un plan adicional indica la semana de menor precio para cada alternativa elegida, entre cuatro semanas de ejemplo.

La [guía de algoritmos](docs/algorithms.md) explica la puntuación económica, ambiental y social, el desempate y el plan semanal. El [catálogo de ejemplo](docs/dataset.md) documenta los precios, los formatos y los supuestos. Las marcas y las métricas de impacto son ficticias.

## Configuración

El comando anterior usa `.env.example` directamente para pruebas locales. Para personalizarlo, copia ese archivo como `.env` y sustituye `--env-file .env.example` por `--env-file .env`. Mantén el archivo privado.

| Variable | Uso |
| --- | --- |
| `POSTGRES_PASSWORD` | Contraseña de la base en su primera inicialización. El valor de ejemplo solo sirve en un entorno local aislado. Usa un secreto único en otros entornos. |
| `WEB_PORT` | Puerto de la interfaz web, 8180 por defecto. El perfil de desarrollo de la API utiliza el puerto local 3186. |

Compose configura `DATABASE_URL` y el puerto interno de la API. La base de datos solo recibe conexiones en la red privada de datos. El volumen guarda únicamente el catálogo de ejemplo. Cada carga reemplaza el catálogo completo en una transacción. Usa una base dedicada. Las búsquedas, las listas y las respuestas de terceros no se guardan. Los registros de cada servicio rotan en tres archivos de 10 MB.

### Contrato de la API

El [catálogo paginado](http://127.0.0.1:8180/api/v1/catalog?page=1&pageSize=10) reúne las 100 presentaciones en 25 grupos comparables. La tienda muestra una tarjeta por grupo. Al abrirla puedes elegir entre cuatro marcas. La [guía de integración](docs/api.md) detalla la paginación, los errores, los límites y los reintentos para otros clientes.

### Consulta opcional de códigos de barras

[Open Food Facts](https://world.openfoodfacts.org/) identifica alimentos fuera del catálogo mediante `GET /api/v1/barcodes/{code}`. Prueba el [código 3017620422003](http://127.0.0.1:8180/api/v1/barcodes/3017620422003). La respuesta incluye el enlace de origen para atribuir el producto. Los precios y el cálculo de impacto se basan únicamente en el catálogo local.

La consulta requiere salida HTTPS y funciona sin clave. El [cliente](backend/src/barcodes/open-food-facts.config.ts) espera hasta tres segundos y limita cada proceso a diez consultas por minuto. Si varias réplicas comparten una IP, coordina el límite entre ellas. La búsqueda local y la optimización funcionan sin este servicio. Consulta las [condiciones de atribución de Open Food Facts](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/) para los datos sujetos a ODbL y DbCL.

## Desarrollo y pruebas

El monorepo separa la API NestJS sobre Express en `backend`, la aplicación React en `frontend` y los contratos de TypeScript en `packages/shared`. El catálogo de 100 registros se consulta en PostgreSQL. El motor usa una copia coherente de los productos de cada solicitud.

Con Node.js 22.23.2 y pnpm 11.25.0, ejecuta los comandos desde la raíz.

```sh
pnpm install --frozen-lockfile
pnpm prisma:generate
pnpm lint
pnpm typecheck
pnpm test:coverage
pnpm build
pnpm --dir backend benchmark
```

Con los contenedores en ejecución y Chrome instalado, usa `pnpm exec playwright test` para probar las compras en el navegador. Para trabajar con recarga automática, ejecuta `docker compose --env-file .env.example -f compose.yaml -f compose.api.yaml up -d --build --wait api` y después `pnpm --dir frontend dev`. Vite envía las solicitudes a la API local del puerto 3186.

GitHub Actions ejecuta el linter, comprueba los tipos, compila el proyecto y corre las pruebas del backend y del navegador. También verifica el arranque de los contenedores y los límites de la API. Los informes de cobertura y los mapas de código fuente se conservan durante siete días.

## Uso de IA

Definí el alcance de la aplicación, las prioridades de compra, los algoritmos a utilizar, los criterios de diseño y la arquitectura subyacente. Además, realicé los prototipos de la interfaz y ajusté los flujos de búsqueda y compra.

Utilicé IA generativa para investigar precios, preparar el catálogo, generar imágenes, crear prototipos, apoyarme en la implementación del frontend y backend, automatizar pruebas y realizar ciertas revisiones de completitud.

## Licencia

El código se proporciona exclusivamente para [evaluación técnica](LICENSE). Se excluye el uso comercial.

