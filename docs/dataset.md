# Catálogo de demostración

[El catálogo](../backend/prisma/products.json) contiene 100 productos ficticios en 25 grupos. Cada grupo reúne cuatro marcas con el mismo tipo de producto, uso y contenido por unidad de venta. Por ejemplo, el grupo de leche solo incluye leche entera UHT de 1 L y el de detergente líquido incluye 3 L con un rendimiento supuesto de 40 lavados por unidad. El optimizador puede sustituir una unidad por otra dentro del mismo grupo sin cambiar la cantidad solicitada.

En cada formato se asignaron cuatro series semanales dentro de un mismo segmento de precios. El orden de las marcas varía por producto. La huella y las condiciones de fabricación se asignan por separado. En el escenario de leche entera de 1 L, pasar de Grano Puente a Valle Lumbre reduce el costo de $1.160 a $990 y la huella estimada de 1.850 a 1.660 g de CO2e. Para el arroz de 1 kg, cambiar de Valle Lumbre a Grano Puente reduce el precio de $1.590 a $1.290, pero la huella sube de 3.800 a 4.500 g de CO2e.

## Precios y formatos

Los precios se expresan en pesos chilenos y varían según la marca y el formato. Solo se comparan alternativas equivalentes.

| Campo | Significado |
| --- | --- |
| `price` | Precio inicial por unidad de venta, en pesos chilenos enteros. |
| `referencePrice` | Precio de comparación del escenario. Es común a las cuatro alternativas del grupo y sirve al componente económico del puntaje. |
| `weeklyPrices` | Cuatro precios fijos del escenario, en orden de semana 1 a 4. La primera semana coincide con `price`. Los cambios simulan precios temporales y permiten reproducir la misma planificación con las mismas entradas. |
| `co2Grams` | Gramos estimados de CO2 equivalente por unidad de venta. El escenario abarca insumos, elaboración, empaque y transporte a tienda. El uso doméstico y el fin de vida quedan fuera de ese límite. |
| `packagingGrams` | Gramos del empaque por unidad de venta, incluidos sus componentes. |
| `recycledPercent` | Porcentaje en masa del empaque que se supone fabricado con material reciclado. |
| `localPercent` | Porcentaje supuesto del valor de producción aportado por insumos y procesos realizados en Chile. |
| `fairTrade` | Indicador ficticio de comercio justo para demostrar su efecto en el puntaje. |

## Alcance de las estimaciones

Las huellas, el peso y composición del empaque, y los indicadores sociales son supuestos independientes por alternativa. Los valores de cada producto, incluidos los de higiene y limpieza, se definieron para el escenario y carecen de una evaluación de ciclo de vida o auditoría de proveedores. La API devuelve la huella original y la de la lista elegida con los mismos supuestos.

## Probar el catálogo

Busca `arroz` o ingresa el código `9520000000011` para encontrar el arroz de Grano Puente. El código `9520000000417` identifica el detergente líquido de Casa Trigal. Los códigos tienen 13 dígitos, un dígito de control válido y el prefijo GS1 `952` de demostración. Su unicidad se limita a este catálogo.
