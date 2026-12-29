# API de LiquiVerde

Todas las rutas usan el prefijo `/api/v1`. Puedes probarlas en [Swagger](http://127.0.0.1:8180/api/docs) o descargar el [contrato OpenAPI](http://127.0.0.1:8180/api/docs-json).

| Ruta | Uso |
| --- | --- |
| `GET /catalog` | Consultar grupos de productos equivalentes. Con `view=products` se obtiene una ficha por producto. |
| `GET /products` | Obtener una página de productos sin agrupar. |
| `GET /products/{id}` | Consultar el detalle y la puntuación. |
| `GET /barcodes/{code}` | Identificar un alimento externo. Muestra el enlace de atribución que devuelve `sourceUrl`. |
| `POST /optimize` | Calcular el ahorro y el impacto de una lista. |
| `POST /orders` | Confirmar el total de un pedido contra entrega. |
| `GET /health` | Comprobar que la API responde. |

## Buscar y filtrar

[Este ejemplo](http://127.0.0.1:8180/api/v1/catalog?view=products&search=arroz&format=1%20kg&sort=price-asc&page=1&pageSize=12) muestra el arroz de 1 kg ordenado por precio.

```http
GET /api/v1/catalog?view=products&search=arroz&format=1%20kg&sort=price-asc&page=1&pageSize=12
```

Usa `search` para buscar texto o un código completo y `category` para limitar la categoría. Envía los códigos como texto para conservar los ceros iniciales.

Con `view=products`, la respuesta incluye en `facets` las opciones disponibles para la búsqueda y la categoría. Cada ficha identifica el producto mediante `representativeId` e incluye las cuatro alternativas en `products`.

| Parámetro | Valores |
| --- | --- |
| `brand`, `type`, `format`, `size` | Marca, tipo, presentación y talla. Usa las etiquetas exactas de `facets`. Separa varias opciones con `%7C`. |
| `minPrice`, `maxPrice` | Límites de precio incluidos, en pesos chilenos enteros. |
| `sort` | `relevance`, `environmental-care`, `name-asc`, `name-desc`, `price-asc` o `price-desc`. |

Si eliges dos marcas y una talla, se muestran los productos de cualquiera de esas marcas que tengan esa talla. El orden por relevancia prioriza las coincidencias exactas y alterna grupos para mostrar variedad.

El orden `environmental-care` muestra primero los productos con mejor combinación de sostenibilidad y bajas emisiones. Los empates se resuelven por nombre, marca e identificador.

La paginación empieza en `page=1`. El máximo es 10.000 páginas. En `/catalog`, `pageSize` vale 10 por defecto y admite hasta 20. En `/products`, el valor inicial y el máximo son 100. Vuelve a la primera página al cambiar los filtros.

## Optimizar una lista

Envía entre 1 y 20 productos distintos y de 1 a 20 unidades por producto. El presupuesto admite hasta 10.000.000 CLP. La tienda usa `balanced`. Si omites la prioridad en la API se aplica `savings`.

Si el presupuesto es insuficiente, la respuesta incluye `feasible: false`, el costo mínimo en `minimumCost` y la lista completa más económica. Repetir la solicitud con el mismo catálogo produce el mismo resultado.

## Confirmar un pedido

Envía un UUID nuevo en `Idempotency-Key` y las marcas elegidas con sus cantidades agrupadas. El pedido admite 20 productos distintos y 400 unidades en total.

```json
{
  "items": [{ "productId": "rice-grano-puente", "quantity": 2 }],
  "expectedTotal": 2580,
  "paymentMethod": "cash-on-delivery"
}
```

La API comprueba los precios y devuelve `201` con `orderNumber`, `total` y `paymentMethod`. Si se pierde la respuesta, reintenta con el mismo UUID y pedido. Obtendrás el mismo número mientras coincida el total. Esta confirmación simula el pago contra entrega sin registrar pedidos, cobrar ni coordinar despachos.

## Errores

Usa `code` para reconocer el error. Por ejemplo, una solicitud con un presupuesto inválido devuelve

```json
{ "statusCode": 400, "code": "VALIDATION_FAILED", "message": ["Invalid field: budget"] }
```

| HTTP | Código | Qué hacer |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED`, `BAD_REQUEST`, `UNKNOWN_PRODUCT` | Corregir la entrada o el identificador. |
| 404 | `NOT_FOUND`, `PRODUCT_NOT_FOUND` | Comprobar la ruta o el producto. |
| 409 | `PRICE_CHANGED` | Consultar los precios y revisar el nuevo total antes de confirmar. |
| 413 o 415 | `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE` | Enviar JSON de hasta 16 KiB con `Content-Type: application/json`. |
| 429 | `RATE_LIMITED` | Esperar los segundos de `Retry-After`. |
| 500 | `INTERNAL_SERVER_ERROR` | Conservar la lista y ofrecer un reintento. |
| 502, 503 o 504 | `BAD_GATEWAY`, `SERVICE_UNAVAILABLE`, `GATEWAY_TIMEOUT` | Reintentar más tarde. |

## Límites y almacenamiento

Nginx admite 15 solicitudes por segundo por IP y hasta 4 de optimización, con ráfagas de 48 y 20 respectivamente. La consulta externa de códigos admite 10 solicitudes por minuto por proceso y espera hasta 3 segundos. El puerto local 3186 permite probar la API directamente durante el desarrollo.

La aplicación conserva una versión de sus archivos de hasta 4,5 MB. Al activarse una nueva versión elimina la anterior. Guarda una sola copia del catálogo público de hasta 200 productos y 256 KiB. La reemplaza cuando se descargan correctamente ambas páginas de 100 productos. Si falla la red, muestra la última copia con su fecha.

La lista y la ubicación solo se mantienen en memoria. Cada servicio de Docker conserva hasta tres archivos de registro de 10 MB.
