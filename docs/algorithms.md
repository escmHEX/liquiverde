# Cómo se optimiza la compra

El [motor](../backend/src/optimization/engine.ts) compara canastas completas al precio de hoy. Cada línea conserva su cantidad. El plan de cuatro semanas se calcula después, para los productos elegidos.

## Ejemplo con el catálogo de muestra

Con un presupuesto de **5.500 CLP**, la lista original cuesta **4.670 CLP** y suma **7.500 g de CO2e**. Para repetir el ejemplo, envía este cuerpo a `POST /api/v1/optimize` y cambia `priority` para comparar las tres opciones.

```json
{
  "items": [
    { "productId": "rice-raiz-cordillera", "quantity": 2 },
    { "productId": "pasta-raiz-cordillera", "quantity": 1 }
  ],
  "budget": 5500,
  "priority": "balanced"
}
```

| Prioridad        | Arroz (2 unidades) | Pasta (1 unidad) | Costo (CLP) | Ahorro (CLP) | Puntos totales | CO2e (g) |
| ---------------- | ------------------ | ---------------- | ----------: | -----------: | -------------: | -------: |
| `savings`        | Grano Puente       | Grano Puente     |       3.270 |        1.400 |            104 |    9.740 |
| `balanced`       | Valle Lumbre       | Raíz Cordillera  |       4.270 |          400 |            126 |    8.100 |
| `sustainability` | Sur Albor          | Valle Lumbre     |       5.470 |         -800 |            129 |    6.390 |

La primera opción ahorra 1.400 CLP y aumenta las emisiones en 2.240 g. La tercera reduce las emisiones en 1.110 g y cuesta 800 CLP más que la lista original. El ahorro conserva su signo. Se calcula respecto de la compra original, incluso si el presupuesto es mayor.

## 1. Sustitución por equivalencia

Para cada línea $i$, el conjunto $A_i$ contiene el producto original y todos los productos de su mismo `groupId`. El catálogo agrupa productos por uso, contenido, unidad y tamaño. Compartir categoría o palabras en el nombre es insuficiente. Si solo existe el original, queda como única opción.

Se elige una alternativa para todas las unidades de cada línea. Dos líneas del mismo grupo pueden terminar con el mismo producto. La respuesta conserva el orden y el `originalId` de cada una. Una referencia desconocida se rechaza con HTTP 400. La calidad de las equivalencias depende de la revisión del catálogo, que no contempla alergias o restricciones individuales.

## 2. Puntuación de sostenibilidad

La [función de puntuación](../backend/src/optimization/scoring.ts) asigna entre 0 y 100 puntos por unidad de venta. Los pesos y valores de referencia son supuestos del ejercicio. Las cifras ambientales y sociales del [catálogo de muestra](dataset.md) son ilustrativas.

| Dimensión | Máximo | Variables                                                                            |
| --------- | -----: | ------------------------------------------------------------------------------------ |
| Económica |     15 | Precio actual $p$ y de referencia $r$ en CLP, con $r>0$                              |
| Ambiental |     55 | Emisiones $g$ en gramos de CO2e, empaque $m$ en gramos y porcentaje reciclado $a$    |
| Social    |     30 | Porcentaje local $l$ y señal de comercio justo $f$ (1 si se declara, 0 en otro caso) |

$$
E = 15 \cdot \min\left(1,\max\left(0,\frac{13r-10p}{8r}\right)\right)
$$

$$
A = 30 \cdot \frac{1000}{1000+g}
  + 10 \cdot \frac{30}{30+m}
  + 15 \cdot \frac{a}{100}
$$

$$
L = 20 \cdot \frac{l}{100} + 10f
$$

$$
s = \left\lfloor E + A + L + \frac{1}{2} \right\rfloor
$$

El precio recibe el máximo hasta el 50 % de la referencia y cero desde el 130 %. Entre ambos puntos la contribución decrece linealmente. Las curvas de emisiones y empaque otorgan la mitad de sus respectivos puntos a los 1.000 g de CO2e y 30 g de empaque. Así, reducir esos impactos siempre mejora su contribución antes del redondeo.

La suma se calcula con fracciones de enteros `BigInt` y se redondea una sola vez, con los medios puntos hacia arriba. El entero publicado es la unidad que se optimiza. Una puntuación alta puede reflejar ventajas sociales o económicas aunque las emisiones sean mayores.

En **Mi lista**, el puntaje de la compra sugerida es el promedio por unidad. Para cada producto elegido, $s_i$ representa su puntaje y $q_i$ su cantidad.

$$
\bar{s} = \frac{\sum_i q_i s_i}{\sum_i q_i}
$$

Solo se redondea el valor que se muestra en pantalla. La huella de la compra suma los gramos de CO2e de todas las unidades. La tienda usa el total original como límite y aplica el menor de los dos valores si se indica un presupuesto. El ejemplo de la API permite explorar también límites superiores.

## 3. Mochila multiobjetivo de elección múltiple

Sean $q_i$ la cantidad solicitada, $B$ el presupuesto y $x_{ij}$ la elección del producto $j$ para la línea $i$. La restricción de una elección por línea impide ahorrar eliminando artículos.

$$
x_{ij} \in \{0,1\}, \qquad \sum_{j \in A_i} x_{ij} = 1
$$

$$
C = \sum_i q_i \sum_{j \in A_i} p_j x_{ij} \le B,
\qquad
S = \sum_i q_i \sum_{j \in A_i} s_j x_{ij}
$$

El mínimo posible es $C_{\min} = \sum_i q_i \min_{j \in A_i} p_j$. Si supera el presupuesto, la API devuelve `feasible: false`, `minimumCost` y la lista completa de menor costo. En el ejemplo, con 3.000 CLP faltarían 270 CLP. Un presupuesto igual al mínimo sí es factible.

### Criterio de elección

- **Ahorro** (`savings`, predeterminado) minimiza $C$ y después maximiza $S$.
- **Sostenibilidad** (`sustainability`) maximiza $S$ y después minimiza $C$.
- **Equilibrio** (`balanced`) da igual peso al ahorro y a la puntuación, cada uno normalizado por su rango. En caso de empate aplica el criterio de ahorro.

Los extremos de cada magnitud se calculan sobre todas las canastas completas antes de limitar por presupuesto, sumando los extremos de cada línea. Así, subir el presupuesto amplía las opciones sin cambiar el valor relativo de las canastas ya disponibles.

$$
\Delta C = C_{\max} - C_{\min}, \qquad \Delta S = S_{\max} - S_{\min}
$$

$$
U = \frac{1}{2} \left(
\frac{C_{\max}-C}{\Delta C} +
\frac{S-S_{\min}}{\Delta S}
\right)
$$

Con ambos rangos positivos, maximizar $U$ equivale a maximizar $S \cdot \Delta C - C \cdot \Delta S$. El motor compara esta expresión con `BigInt`, sin divisiones ni errores de aproximación. Si algún rango es cero, la expresión da empate y el criterio de ahorro optimiza la magnitud que aún puede variar.

Si persiste un empate en costo y puntos, se prefieren menores emisiones totales, luego menos líneas sustituidas y por último la menor secuencia lexicográfica de identificadores en el orden de entrada.

### Por qué se obtiene el óptimo

La programación dinámica recorre las líneas desde la última hacia la primera. Parte de una lista vacía con costo y puntos cero. En cada paso añade todas las alternativas de la línea a las soluciones parciales conservadas.

1. Reserva el costo mínimo de las líneas pendientes y descarta los estados que ya no pueden completarse. Para ahorro o presupuesto insuficiente usa como límite el mínimo de la canasta completa.
2. Para cada puntuación conserva el menor costo y aplica los desempates. Al construir desde el final, si coinciden el primer producto y los puntos totales, el resto procede del mismo estado.
3. Recorre los puntos de mayor a menor y retiene solo las mejoras estrictas de costo. Esta frontera de Pareto excluye toda opción para la que existe otra igual o mejor en ambos criterios y estrictamente mejor en al menos uno.

Cualquier continuación válida de un estado descartado por dominancia también cabe con el estado que lo domina. Añadir las mismas líneas mantiene la ventaja en costo o puntos. Por tanto, la poda conserva un óptimo para las tres prioridades. Los enlaces entre estados permiten reconstruir la lista elegida.

### Límites y precisión

La API admite de 1 a 20 productos distintos, de 1 a 20 unidades por línea y un presupuesto de hasta 10.000.000 CLP. El cliente solo elige productos, cantidades, presupuesto y prioridad. Los precios y atributos provienen del catálogo del servidor.

Para $n$ líneas, hasta $k$ alternativas por grupo y $T = 100 \sum_i q_i$, hay como máximo $T+1$ posiciones por etapa, hasta 40.001. El tiempo de la mochila es $O(nk(T+1))$ y la memoria, incluidos los enlaces de reconstrucción, $O(n(T+1))$. Indexar el catálogo requiere tiempo y espacio lineales en su tamaño. El tamaño de la tabla es independiente del monto en pesos.

Los precios y las emisiones unitarias son enteros del catálogo. Con hasta 400 unidades, incluso el máximo entero positivo de 32 bits por unidad produce totales menores que $2^{53}$ y se suma de forma exacta en JavaScript.

## 4. Plan de cuatro semanas

Para cada producto ya elegido se toma la primera semana con el menor precio de `weeklyPrices`. El índice cero corresponde a la semana 1 y contiene el precio actual. El costo de cada línea es la cantidad completa multiplicada por el precio de esa semana.

En la opción equilibrada del ejemplo, comprar el arroz en la semana 3 cuesta 2.580 CLP y la pasta en la semana 2 cuesta 990 CLP. El plan suma 3.570 CLP. El costo de hoy sigue siendo 4.270 CLP.

La elección independiente minimiza la suma de costos para esa selección fija. Supone que se puede esperar y que no hay restricciones de inventario, gastos por visita ni presupuestos semanales. Son precios de escenario. La comparación de hoy y su factibilidad se mantienen separadas de cualquier ahorro futuro.
