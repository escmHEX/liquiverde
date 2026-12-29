# Catálogo de productos

El [archivo de productos](../backend/prisma/products.json) reúne 180 productos en 45 grupos de cuatro marcas. Cada grupo comparte el tipo de producto, el formato y, cuando corresponde, la talla.

| Categoría | Productos | Grupos |
| --- | ---: | ---: |
| Despensa | 40 | 10 |
| Bebidas | 36 | 9 |
| Cuidado personal | 36 | 9 |
| Lácteos | 36 | 9 |
| Aseo del hogar | 32 | 8 |

Los precios se expresan en pesos chilenos por unidad de venta. Se basan en rangos observados en Chile en diciembre de 2026. Las marcas y las series de cuatro semanas son ficticias.

## Ejemplo de equivalencia

Una bolsa de arroz de grano largo de 1 kg tiene cuatro alternativas. Los precios van de 1.290 CLP a 2.290 CLP. La alternativa más barata tiene la mayor huella estimada del grupo.

| Marca | Precio actual | Huella estimada |
| --- | ---: | ---: |
| Grano Puente | 1.290 CLP | 4.500 g de CO₂e |
| Valle Lumbre | 1.590 CLP | 3.800 g de CO₂e |
| Raíz Cordillera | 1.790 CLP | 3.500 g de CO₂e |
| Sur Albor | 2.290 CLP | 2.900 g de CO₂e |

Prueba la búsqueda con `arroz` o con el código `9520000000011`. Los códigos de 13 dígitos son propios de este catálogo.

## Datos de cada producto

- `groupId` identifica el grupo de equivalentes. `size` describe el contenido del envase o la cantidad de unidades.
- `price` es el precio actual y coincide con la primera semana de `weeklyPrices`. Las tres semanas siguientes permiten planificar la compra. `referencePrice` es común al grupo y se usa para calcular el puntaje.
- `co2Grams` estima la huella de una unidad de venta en gramos de CO₂e. `packagingGrams` indica el peso del envase y `recycledPercent` su porcentaje de material reciclado.
- `localPercent` representa la participación local en la producción y `fairTrade` indica comercio justo.

Los datos ambientales y sociales son supuestos para comparar alternativas. Para evaluar productos reales se necesitarían mediciones y antecedentes de los proveedores.
