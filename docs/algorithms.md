# Cómo se calcula la sugerencia

El [ejemplo del README](../README.md#configuración-y-api) usa dos bolsas de arroz de 1 kg y un paquete de tallarines de 400 g. La compra original cuesta 4.670 CLP. Con ese límite, la prioridad que elijas cambia el resultado.

| Prioridad | Total | Ahorro | Puntaje por unidad | Huella de la compra |
| --- | ---: | ---: | ---: | ---: |
| Ahorro | 3.270 CLP | 1.400 CLP | 35/100 | 9,74 kg de CO₂e |
| Equilibrio | 4.270 CLP | 400 CLP | 42/100 | 8,10 kg de CO₂e |
| Sostenibilidad | 4.570 CLP | 100 CLP | 43/100 | 8,02 kg de CO₂e |

La lista original suma 7,50 kg de CO₂e. La propuesta equilibrada ahorra 400 CLP y emite 600 g más. El puntaje también considera el empaque, el origen y el precio.

## Productos equivalentes

Cada grupo del [catálogo](dataset.md) reúne cuatro marcas del mismo producto y formato. El algoritmo elige una marca para todas las unidades de cada línea. Por ejemplo, si agregas dos bolsas de arroz, la sugerencia mantiene los dos kilos.

## Costo, ahorro y huella

Para cada producto, $q_i$ es la cantidad, $p_i$ el precio en pesos y $g_i$ la huella por unidad en gramos de CO₂e.

$$
C = \sum_i q_i p_i
\qquad
H = \sum_i q_i g_i
$$

El ahorro es la diferencia entre el costo original y el sugerido. En la opción equilibrada, cada bolsa de arroz baja de 1.790 CLP a 1.590 CLP y los tallarines mantienen su precio.

$$
A = 4670 - (2 \times 1590 + 1090) = 400
$$

## Puntaje de sostenibilidad

La [puntuación](../backend/src/optimization/scoring.ts) suma tres componentes y redondea el resultado una vez.

| Componente | Puntos | Qué se considera |
| --- | ---: | --- |
| Precio | 15 | El precio frente a la referencia del grupo. Recibe los 15 puntos hasta el 50 % de la referencia y baja de forma lineal a cero al llegar al 130 %. |
| Ambiental | 55 | Hasta 30 por menores emisiones, 10 por menor peso del empaque y 15 por material reciclado. |
| Social | 30 | Hasta 20 por producción local y 10 por comercio justo. |

La tienda muestra el promedio por unidad. Así, el arroz cuenta dos veces y los tallarines una. Para indicar cuántos puntos sube o baja, se comparan los promedios antes de redondearlos.

$$
\bar{s}=\frac{\sum_i q_i s_i}{\sum_i q_i}
=\frac{2\times 36+54}{3}=42
$$

## Elección de marcas

El [algoritmo de mochila](../backend/src/optimization/engine.ts) combina las alternativas de cada línea mediante programación dinámica. Si dos combinaciones parciales alcanzan el mismo puntaje, conserva la de menor costo. También descarta las que ya no permiten completar la compra dentro del presupuesto.

- **Ahorro** elige el menor costo. En caso de empate, prefiere el puntaje más alto.
- **Sostenibilidad** elige el puntaje más alto. En caso de empate, prefiere el menor costo.
- **Equilibrio** da el mismo peso al precio y al puntaje. Convierte ambos a una escala de 0 a 1 antes de sumarlos.

Para el equilibrio, $C$ es el costo y $S$ la suma de puntos de todas las unidades. Los mínimos y máximos se calculan entre las listas completas posibles.

$$
U = \frac{1}{2}\left(
\frac{C_{\max}-C}{C_{\max}-C_{\min}}
+
\frac{S-S_{\min}}{S_{\max}-S_{\min}}
\right)
$$

Se elige la lista con mayor valor de $U$ dentro del límite. Si un criterio es constante, decide el otro. Si el costo y el puntaje empatan, se prefiere la menor huella y luego la menor cantidad de cambios.

Si el presupuesto fuera de 3.000 CLP, faltarían 270 CLP para comprar todo. La API devuelve la lista completa más económica e indica que supera el presupuesto.

## Cómo leer los colores

El color del puntaje corresponde al valor que se muestra sobre 100. La huella se compara con las alternativas del mismo producto y formato. Así, una botella de 500 ml se evalúa junto a otras de 500 ml.

| Color | Puntaje de sostenibilidad | Huella de carbono |
| --- | --- | --- |
| Verde | Más de 60 | Tercio inferior |
| Naranja | De 40 a 60, incluidos | Tercio intermedio |
| Rojo | Menos de 40 | Tercio superior |

Para saber en qué tercio cae una huella $H$, se calcula su posición entre la menor y la mayor huella posibles.

$$
r = \frac{H-H_{\min}}{H_{\max}-H_{\min}}
$$

Hasta $1/3$ corresponde al verde y hasta $2/3$ al naranja. Por encima de $2/3$ corresponde al rojo. Si todas las alternativas emiten lo mismo, se usa un tono neutro.

En una lista completa, los extremos se obtienen sumando la huella mínima y máxima de cada producto, multiplicadas por su cantidad. El color se calcula en gramos antes de mostrar el valor en gramos o kilogramos.

## Orden por cuidado ambiental

El orden da el mismo peso al puntaje de sostenibilidad $S$ y a las emisiones. La marca con menor huella entre alternativas equivalentes obtiene 100 puntos por emisiones y la de mayor huella obtiene 0. Si todas empatan, reciben 50.

$$
E = 100(1-r), \qquad C = 0{,}5 S + 0{,}5 E
$$

Por ejemplo, un producto con 64 puntos de sostenibilidad y la menor huella de su grupo obtiene 82 puntos. Los productos se ordenan de mayor a menor $C$. Filtrar por marca o precio conserva los puntajes.
