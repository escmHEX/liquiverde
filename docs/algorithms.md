# Cómo se calcula la propuesta de compra

La tienda responde dos preguntas distintas. Al elegir un producto, compara marcas equivalentes. Al optimizar, busca la mejor combinación para la lista completa según el presupuesto y la prioridad que elegiste.

## Un ejemplo de compra

Imagina que compras dos paquetes de tallarines y un frasco de salsa. Para simplificar, usaremos dos marcas por producto y cifras ilustrativas. Los precios están en pesos chilenos (CLP).

| Producto            | Marca       | Precio por unidad | Puntaje sobre 100 | Huella por unidad |
| ------------------- | ----------- | ----------------: | ----------------: | ----------------: |
| Tallarines de 400 g | Elegida     |         1.000 CLP |                60 |     300 g de CO₂e |
| Tallarines de 400 g | Alternativa |           800 CLP |                50 |     400 g de CO₂e |
| Salsa de 200 g      | Elegida     |         2.000 CLP |                80 |     600 g de CO₂e |
| Salsa de 200 g      | Alternativa |         1.500 CLP |                75 |     450 g de CO₂e |

La compra original cuesta **4.000 CLP**. Con ese presupuesto, cada prioridad da un resultado distinto.

| Prioridad            | Qué cambia                |     Total |  Ahorro | Puntaje medio | Huella total |
| -------------------- | ------------------------- | --------: | ------: | ------------: | -----------: |
| Menor precio         | Ambas marcas              | 3.100 CLP | 900 CLP |            58 |      1.250 g |
| Equilibrio           | Solo la salsa             | 3.500 CLP | 500 CLP |            65 |      1.050 g |
| Mayor sostenibilidad | Se mantienen ambas marcas | 4.000 CLP |   0 CLP |            67 |      1.200 g |

**¿Por qué el equilibrio cambia solo la salsa?** La otra salsa cuesta 500 CLP menos y resta 5 puntos a la suma de la lista. Cambiar también los tallarines ahorraría otros 400 CLP, pero restaría 20 puntos porque llevas dos paquetes.

## Totales de la lista

Para cada producto $i$, usamos la cantidad $q_i$, el precio unitario $p_i$, el puntaje $s_i$ y la huella por unidad $h_i$. La huella se mide en gramos de dióxido de carbono equivalente (CO₂e).

$$
C = \sum_i q_i p_i
\qquad
H = \sum_i q_i h_i
$$

El ahorro es el costo original menos el costo propuesto. Con la opción equilibrada, los dos paquetes conservan su precio y solo cambia la salsa.

$$
A = C_{\text{original}} - C_{\text{propuesta}}
= 4000 - (2 \times 1000 + 1500) = 500
$$

La huella pasa de 1.200 a 1.050 g de CO₂e. El puntaje de la lista es el promedio por unidad, así que el puntaje de los tallarines se cuenta dos veces y el de la salsa una vez.

$$
\bar{s} = \frac{\sum_i q_i s_i}{\sum_i q_i}
= \frac{2 \times 60 + 75}{3} = 65
$$

Para mostrar cuánto varió el puntaje se calcula la diferencia entre los promedios antes de redondearlos.

## Cómo se elige la combinación

El [algoritmo de mochila multiobjetivo](../backend/src/optimization/engine.ts) considera todas las marcas del [grupo de equivalentes](dataset.md), incluida la original. Elige una marca para todas las unidades de cada producto de la lista.

Combina los productos uno a uno mediante programación dinámica. Si una combinación parcial cuesta más y aporta los mismos puntos o menos que otra, puede descartarla. También reserva el dinero mínimo necesario para completar la compra.

| Prioridad            | Criterio de elección                                                      |
| -------------------- | ------------------------------------------------------------------------- |
| Menor precio         | El menor total. Si hay empate, el mayor puntaje.                          |
| Mayor sostenibilidad | El mayor puntaje dentro del presupuesto. Si hay empate, el menor total.   |
| Equilibrio           | El mismo peso para el precio y el puntaje. Si hay empate, el menor total. |

Si coinciden el costo y el puntaje, se prefiere la menor huella y luego la menor cantidad de cambios de marca.

**Si el presupuesto no alcanza**, la API devuelve la lista completa más económica e indica que supera el límite. En el ejemplo, con 3.000 CLP faltarían 100 CLP. Se mantienen las cantidades.

### Cómo se equilibran pesos y puntos

Para comparar el costo $C$ y la suma de puntos $S = \sum_i q_i s_i$, se llevan ambos a una escala de 0 a 1. El menor costo recibe 1 en precio y el mayor puntaje recibe 1 en sostenibilidad. Los extremos se calculan sobre todas las combinaciones completas antes de aplicar el presupuesto.

$$
U = \frac{1}{2}\left(
\frac{C_{\max}-C}{C_{\max}-C_{\min}}
+
\frac{S-S_{\min}}{S_{\max}-S_{\min}}
\right)
$$

Se elige la combinación con mayor $U$ que cabe en el presupuesto. Cuando un criterio es constante se omite su fracción. Si ambos son constantes, deciden la huella y los cambios de marca.

En el ejemplo, los costos van de 3.100 CLP a 4.000 CLP y la suma de puntos va de 175 a 200. La mejor combinación es cambiar solo la salsa ($U \approx 0{,}68$). Tanto la compra original como la más barata obtienen $0{,}50$. Si solo cambias los tallarines, el resultado baja a $0{,}32$.

## Puntaje de sostenibilidad de un producto

El [cálculo del puntaje](../backend/src/optimization/scoring.ts) suma hasta 100 puntos. Solo se redondea la suma final al entero más cercano. Si termina en medio punto, se redondea hacia arriba.

| Componente         | Máximo | Cómo se asignan los puntos                                                                                                                                            |
| ------------------ | -----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Precio             |     15 | Si el precio es la mitad de la referencia del grupo o menos, recibe 15. Los puntos disminuyen de forma lineal hasta llegar a 0 al alcanzar el 130 % de la referencia. |
| Emisiones          |     30 | Una huella menor aporta más puntos. Con 1.000 g de CO₂e aporta 15.                                                                                                    |
| Peso del envase    |     10 | Un envase más liviano aporta más puntos. Con 30 g aporta 5.                                                                                                           |
| Material reciclado |     15 | El 100 % aporta 15 puntos y el 50 % aporta 7,5.                                                                                                                       |
| Producción local   |     20 | El 100 % aporta 20 puntos y el 50 % aporta 10.                                                                                                                        |
| Comercio justo     |     10 | Aporta 10 si el producto cumple el criterio y 0 en caso contrario.                                                                                                    |

Las emisiones y el envase se calculan con la huella $h$ y el peso del envase $m$, ambos en gramos.

$$
P_{\text{emisiones}} = 30 \frac{1000}{1000+h}
\qquad
P_{\text{envase}} = 10 \frac{30}{30+m}
$$

Así, una salsa puede tener menor huella y obtener menos puntos en total si, por ejemplo, su envase es más pesado o contiene menos material reciclado.

## Colores y orden del catálogo

El color de la sostenibilidad depende del puntaje. Para la huella, $r$ indica qué tan cerca está el valor de los dos extremos del grupo. El mínimo corresponde a 0 y el máximo a 1.

$$
r = \frac{H-H_{\min}}{H_{\max}-H_{\min}}
$$

| Color   | Puntaje de sostenibilidad | Huella de carbono  |
| ------- | ------------------------- | ------------------ |
| Verde   | Más de 60                 | $r \leq 1/3$       |
| Naranja | De 40 a 60, incluidos     | $1/3 < r \leq 2/3$ |
| Rojo    | Menos de 40               | $r > 2/3$          |

Para la lista completa, cada extremo es la suma de las huellas mínimas o máximas multiplicadas por las cantidades correspondientes. Si ambos extremos coinciden, la huella se muestra en un color neutro.

**Cuidado ambiental** ordena los productos del catálogo. Combina el puntaje de sostenibilidad $s$ con un puntaje de emisiones $E$. La menor huella del grupo recibe 100 puntos y la mayor recibe 0. Si todas son iguales, reciben 50.

$$
E = 100(1-r)
\qquad
P_{\text{cuidado}} = \frac{s+E}{2}
$$

El [orden del catálogo](../packages/shared/src/environment.ts) va de mayor a menor puntaje de cuidado ambiental. Los filtros cambian los productos visibles y mantienen la comparación con el grupo completo.
