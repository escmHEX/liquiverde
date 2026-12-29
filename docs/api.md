# API de LiquiVerde

Con la tienda en ejecución, abre [Swagger](http://127.0.0.1:8180/api/docs) para enviar solicitudes o descarga el [contrato OpenAPI](http://127.0.0.1:8180/api/docs-json). Todas las rutas de esta guía llevan el prefijo `/api/v1`.

| Ruta                   | Uso                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `GET /catalog`         | Navegar por grupos de productos equivalentes o ver una ficha por producto con `view=products`.                                    |
| `GET /products`        | Obtener una página de productos sin agrupar.                                                                                      |
| `GET /products/{id}`   | Consultar un producto y su puntaje de sostenibilidad.                                                                             |
| `GET /barcodes/{code}` | Identificar un alimento externo por su código de barras. Al mostrar el resultado, incluye el enlace de atribución de `sourceUrl`. |
| `POST /optimize`       | Calcular una propuesta de compra sin modificar la lista.                                                                          |
| `POST /orders`         | Confirmar el total y obtener un número de pedido.                                                                                 |
| `GET /health`          | Comprobar que la API responde.                                                                                                    |

## Probar una compra en Swagger

Para cada operación, pulsa **Try it out**, completa los datos y pulsa **Execute**. Usa los valores de tu catálogo para que el ejemplo funcione aunque cambien las marcas o los precios.

### 1. Elegir un producto

Consulta [`GET /products?pageSize=1`](http://127.0.0.1:8180/api/v1/products?pageSize=1). Copia el `id` del primer producto y anota su `price`. El identificador distingue una marca y presentación concretas. El `groupId` sirve para reunir las alternativas equivalentes.

### 2. Optimizar la lista

En `POST /optimize`, sustituye `id-del-producto` por el `id` que copiaste. Para probar con dos unidades y mantener el costo original como límite, escribe el doble de `price` en `budget`.

```json
{
  "items": [{ "productId": "id-del-producto", "quantity": 2 }],
  "budget": 4000,
  "priority": "balanced"
}
```

En la respuesta, compara `originalId` y `productId` de cada elemento de `items` para ver si cambió la marca. `originalCost` es el total inicial, `totalCost` el propuesto y `savings` la diferencia. `originalCo2Grams` y `totalCo2Grams` expresan la huella de cada lista en gramos de CO₂e.

- **Prioridad.** `savings` busca el menor precio, `sustainability` el mayor puntaje y `balanced` equilibra ambos. La tienda empieza con `balanced`. Si omites `priority` en la API, se aplica `savings`.
- **Presupuesto.** `budget` admite de 0 a 10.000.000 de pesos enteros. La tienda limita la propuesta al costo original. Si llamas directamente a la API con un límite superior, la propuesta puede costar más y `savings` puede ser negativo.
- **Si el presupuesto no alcanza**, `feasible` vale `false` y `minimumCost` indica cuánto cuesta la lista completa más económica. La respuesta incluye esa lista con todas sus unidades.

Puedes enviar entre 1 y 20 productos distintos y de 1 a 20 unidades por producto. Repetir la solicitud con el mismo catálogo da el mismo resultado. Consulta los [criterios de elección y las fórmulas](algorithms.md).

### 3. Confirmar el pedido

En `POST /orders`, usa un UUID nuevo en la cabecera `Idempotency-Key`. Para aceptar la propuesta del ejemplo, usa el `productId` que recibiste y reemplaza `4000` por el valor de `totalCost`.

```json
{
  "items": [{ "productId": "id-del-producto", "quantity": 2 }],
  "expectedTotal": 4000,
  "paymentMethod": "cash-on-delivery"
}
```

Agrupa las cantidades de un mismo `productId` antes de enviar el pedido. Se admiten hasta 20 productos distintos y 400 unidades en total.

La API comprueba los precios. Si el total coincide, devuelve `201` con `orderNumber`, `total` y `paymentMethod`. Si pierdes la respuesta, reenvía el mismo pedido con el mismo UUID para recuperar el mismo número mientras el total siga vigente. La confirmación simula el pago contra entrega sin guardar el pedido, cobrar ni coordinar un despacho.

## Búsqueda, filtros y paginación

Abre [la primera página del catálogo ordenada por precio](http://127.0.0.1:8180/api/v1/catalog?view=products&sort=price-asc&page=1&pageSize=12) para ver la estructura de la respuesta.

Usa `search` para buscar por texto o código completo y `category` para limitar la categoría. Envía los códigos como texto para conservar los ceros iniciales.

Por defecto, `GET /catalog` cuenta grupos. Con `view=products` cuenta productos individuales. En ambos casos, cada entrada de `groups` incluye un `representativeId` que identifica el producto mostrado y una lista `products` con el grupo completo, incluido ese producto.

Con `view=products`, `facets` contiene las opciones disponibles para la búsqueda y la categoría antes de aplicar los demás filtros.

| Parámetro                         | Valores                                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `brand`, `type`, `format`, `size` | Marca, tipo, presentación y talla. Usa las etiquetas exactas de `facets`. Separa varias opciones con `%7C`. |
| `minPrice`, `maxPrice`            | Límites de precio incluidos, en pesos enteros.                                                              |
| `sort`                            | `relevance`, `environmental-care`, `name-asc`, `name-desc`, `price-asc` o `price-desc`.                     |

Si eliges dos marcas y una talla, verás los productos de cualquiera de esas marcas que tengan esa talla. Cada ficha conserva todas las alternativas equivalentes, incluso las de otras marcas.

El orden por relevancia prioriza las coincidencias exactas y alterna grupos. `environmental-care` da el mismo peso al puntaje de sostenibilidad y a las emisiones relativas del producto. En caso de empate ordena por nombre, marca e identificador.

La primera página es `page=1` y la última admitida es `page=10000`. Vuelve a la primera al cambiar los filtros. En `/catalog`, `pageSize` vale 10 por defecto y admite hasta 20. En `/products`, el valor inicial y el máximo son 100.

## Errores

Usa `code` para identificar el problema. Por ejemplo, un presupuesto negativo produce esta respuesta.

```json
{ "statusCode": 400, "code": "VALIDATION_FAILED", "message": ["Invalid field: budget"] }
```

| HTTP           | Código                                                  | Qué hacer                                                          |
| -------------- | ------------------------------------------------------- | ------------------------------------------------------------------ |
| 400            | `VALIDATION_FAILED`, `BAD_REQUEST`, `UNKNOWN_PRODUCT`   | Revisar los datos y los identificadores enviados.                  |
| 404            | `NOT_FOUND`, `PRODUCT_NOT_FOUND`                        | Comprobar la ruta o el producto.                                   |
| 409            | `PRICE_CHANGED`                                         | Consultar los precios y revisar el nuevo total antes de confirmar. |
| 413 o 415      | `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`           | Enviar JSON de hasta 16 KiB con `Content-Type: application/json`.  |
| 429            | `RATE_LIMITED`                                          | Esperar los segundos que indica `Retry-After`.                     |
| 500            | `INTERNAL_SERVER_ERROR`                                 | Conservar la lista y ofrecer un reintento.                         |
| 502, 503 o 504 | `BAD_GATEWAY`, `SERVICE_UNAVAILABLE`, `GATEWAY_TIMEOUT` | Reintentar más tarde.                                              |

## Límites y almacenamiento

Nginx admite 15 solicitudes por segundo por IP y hasta 4 de optimización, con ráfagas de 48 y 20 respectivamente. La consulta externa de códigos admite 10 solicitudes por minuto por proceso y espera hasta 3 segundos. El puerto local `3186` solo se publica si incluyes `compose.api.yaml` al iniciar los servicios.

La aplicación guarda una versión de sus archivos de hasta 4,5 MB. Al activar una nueva versión elimina la anterior. También guarda una copia del catálogo público de hasta 200 productos y 256 KiB. Solo la reemplaza tras descargar y validar las dos páginas de hasta 100 productos. Si falla la actualización, conserva la copia anterior con su fecha.

La lista y la ubicación solo se mantienen en memoria. Cada servicio de Docker conserva hasta tres archivos de registro de 10 MB.
