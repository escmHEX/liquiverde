# Cómo se organiza el catálogo

Una ficha representa un producto de una marca y un formato concretos. El campo `groupId` reúne las fichas que se pueden sustituir entre sí. Para pertenecer al mismo grupo deben coincidir el tipo de producto, la presentación, la cantidad y, cuando corresponda, la talla.

Por ejemplo, dos marcas de tallarines del mismo tipo en paquetes de 400 g pueden compartir grupo. Un paquete de 500 g pertenece a otro grupo, aunque tenga un precio por kilo menor.

## Productos y grupos

El [catálogo incluido](../backend/prisma/products.json) contiene 180 productos en 45 grupos. En estos datos hay cuatro marcas por grupo. **El optimizador consulta el grupo completo**. Si se incorpora otra marca equivalente con el mismo `groupId`, también se considera al optimizar.

| Categoría        | Productos | Grupos |
| ---------------- | --------: | -----: |
| Despensa         |        40 |     10 |
| Bebidas          |        36 |      9 |
| Cuidado personal |        36 |      9 |
| Lácteos          |        36 |      9 |
| Aseo del hogar   |        32 |      8 |

## Cómo leer una ficha

| Campo                                | Significado                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `id`                                 | Identificador del producto que se envía a la API al optimizar o confirmar un pedido.             |
| `barcode`                            | Código de barras de 13 dígitos para buscar el producto en este catálogo.                         |
| `size`                               | Contenido o número de unidades que incluye una presentación.                                     |
| `price`                              | Precio de una presentación en pesos chilenos. Se usa para calcular el total y el ahorro.         |
| `referencePrice`                     | Precio de referencia compartido por el grupo. Se usa para calcular el puntaje de sostenibilidad. |
| `co2Grams`                           | Huella estimada de una presentación, en gramos de CO₂e.                                          |
| `packagingGrams` y `recycledPercent` | Peso del envase en gramos y porcentaje de material reciclado.                                    |
| `localPercent` y `fairTrade`         | Porcentaje de producción local e indicador de comercio justo.                                    |

Las marcas son ficticias. Los precios se basan en rangos observados en Chile en diciembre de 2026. Los valores ambientales y sociales son estimaciones para ilustrar el [cálculo de sostenibilidad](algorithms.md). Para evaluar productos reales se necesitarían mediciones y antecedentes de sus proveedores.
