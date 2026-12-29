# Integrar un cliente con LiquiVerde

La web y los demás clientes usan las mismas rutas bajo `/api/v1`. [Swagger](http://127.0.0.1:8180/api/docs) muestra las solicitudes y respuestas. El [documento OpenAPI](http://127.0.0.1:8180/api/docs-json) permite generar clientes. Las aplicaciones TypeScript del monorepo comparten tipos en `packages/shared`. Los cambios compatibles se publican en v1. Cambiar nombres o tipos obligatorios requiere una versión nueva.

## Elegir una operación

| Método y recurso | Respuesta |
| --- | --- |
| `GET /catalog` | Grupos de marcas con el mismo uso y formato. Cada grupo incluye el identificador de una opción que coincide con la búsqueda y las marcas que se pueden elegir. |
| `GET /products` | Lista plana de fichas individuales. Mantiene la respuesta de tipo arreglo de v1. |
| `GET /products/{id}` | Ficha completa, precios semanales, indicadores y puntuación de un producto. |
| `GET /barcodes/{code}` | Identificación externa de un alimento. El cliente debe ofrecer esta consulta explícitamente y enlazar la página indicada en `sourceUrl`. |
| `POST /optimize` | Cálculo para una lista de hasta 20 productos distintos, con 1 a 20 unidades por producto. Los importes son pesos chilenos enteros y las emisiones están en gramos de CO2 equivalente. |
| `GET /health` | Estado del proceso de la API. |

El cliente web descarga una copia de hasta 100 productos públicos desde `GET /api/v1/products?page=1&pageSize=100` al cargar el catálogo con conexión. Conserva una sola copia validada de hasta 256 KiB con la fecha de lectura. Se reemplaza al actualizarse correctamente y se mantiene hasta entonces o hasta borrar los datos del sitio para poder consultar los últimos precios sin conexión. Un fallo de red permite usar la copia, mientras que las respuestas HTTP de error se muestran al cliente. El service worker limita los archivos de la aplicación a 4,5 MB por versión y elimina versiones anteriores al activarse. Las respuestas de la API, la ubicación y la lista quedan fuera de esa caché.

Las búsquedas admiten `search` y `category`. Los códigos de barras se envían como texto para conservar ceros iniciales. Se rechazan parámetros desconocidos, repetidos o fuera de rango. El servidor calcula los precios y puntajes desde PostgreSQL. Un presupuesto insuficiente devuelve HTTP 200 con `feasible: false` y conserva toda la lista.

## Paginación

La primera página es 1. Tanto `page` como `pageSize` son enteros positivos. Se admite hasta la página 10.000.

- [Catálogo por grupos](http://127.0.0.1:8180/api/v1/catalog?page=1&pageSize=10) devuelve `groups`, `categories`, `total`, `page` y `pageSize`. El tamaño predeterminado es 10 y el máximo es 20. El total cuenta grupos que coinciden con los filtros. Las categorías corresponden a toda la tienda. El orden es nombre e identificador de grupo.
- [Fichas individuales](http://127.0.0.1:8180/api/v1/products?page=1&pageSize=20) devuelve hasta 100 productos por defecto. Puedes reducir el tamaño con `pageSize`. El orden es nombre, marca e identificador. Avanza hasta recibir menos elementos que el tamaño solicitado.
- Conserva los filtros entre páginas. Si los cambias, vuelve a la primera. Las páginas sin coincidencias devuelven una colección vacía.

## Errores y reintentos

El estado HTTP informa el resultado. Usa `code` para decidir cómo responder. El campo `message` es un texto o una lista breve de campos inválidos. Evita mostrarlo directamente a quien compra.

```json
{ "statusCode": 400, "code": "VALIDATION_FAILED", "message": ["Invalid field: budget"] }
```

| HTTP | Código | Acción del cliente |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED`, `BAD_REQUEST`, `UNKNOWN_PRODUCT` | Corrige la entrada o revisa el identificador. |
| 404 | `NOT_FOUND`, `PRODUCT_NOT_FOUND` | Comprueba la ruta o el producto. |
| 413 o 415 | `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE` | Envía JSON de hasta 16 KiB con `Content-Type: application/json`. |
| 429 | `RATE_LIMITED` | Espera los segundos indicados por `Retry-After`. |
| 500 | `INTERNAL_SERVER_ERROR` | Conserva la lista y permite reintentar. |
| 502, 503 o 504 | `BAD_GATEWAY`, `SERVICE_UNAVAILABLE`, `GATEWAY_TIMEOUT` | Evita reintentos en bucle. Si el usuario lo solicita, reintenta con la misma entrada. |

Las lecturas y el cálculo de la lista no crean compras, cargos ni reservas. Repetir `POST /optimize` con la misma entrada y la misma versión del catálogo devuelve el mismo resultado. No se guardan claves de idempotencia ni datos del comprador. Una actualización del catálogo puede cambiar el resultado.

## Límites y operación

El punto de entrada público es Nginx. Cada instancia comparte entre sus procesos una zona de memoria de 1 MiB por regla. Limita la API a 15 solicitudes por segundo por IP y la optimización a 4 por segundo, con ráfagas adicionales de 48 y 20 respectivamente. Se aplican ambas reglas a la optimización. La comprobación de salud queda fuera. Se usa la IP de la conexión. Si se añade otro proxy por delante, configura únicamente sus direcciones como proxies de confianza antes de repartir cuotas por IP. El puerto 3186 de desarrollo es local y omite el gateway.

El proveedor de códigos admite en esta integración 10 consultas por minuto por proceso. Cuando varios clientes piden el mismo código simultáneamente comparten la solicitud en curso, que se libera al finalizar. Cada consulta externa dispone de 3 segundos. La API responde con un límite de 6 segundos para el procesamiento y la tienda cancela las solicitudes a los 8 segundos o al cambiar la búsqueda. La aplicación consulta al recibir una acción y descarta respuestas desactualizadas.

El catálogo y sus índices se actualizan en una misma transacción de carga. Cada consulta paginada lee una instantánea coherente. La optimización solo solicita los grupos de los productos de la lista. Los índices de texto usan las reglas de `unaccent` y `pg_trgm` de PostgreSQL. Si se cambian las reglas de normalización, reconstruye los índices afectados. La instalación de las extensiones se realiza en la migración de la base dedicada.
