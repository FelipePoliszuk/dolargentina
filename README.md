# Dolargentina

![CI](https://github.com/FelipePoliszuk/dolargentina/actions/workflows/ci.yml/badge.svg)

Cotizaciones del dólar en Argentina (oficial, blue, MEP, CCL, tarjeta, mayorista y cripto) y de otras monedas (euro, real, peso uruguayo, peso chileno, libra esterlina y zloty polaco). Tiene tres calculadoras: una pasa de una moneda a otra, otra pasa pesos de una fecha a los de hoy, y la tercera compara cuánto habría rendido un plazo fijo o el dólar. También tiene gráficos con el historial del dólar, la inflación, la que esperaba el mercado, el riesgo país, las reservas del Banco Central, el PBI y las cuentas del Estado, sombreados según quién gobernaba, y una página para cada dólar que explica qué es y quién lo puede comprar. Y puede avisar con una notificación cuando un dólar llega a un precio, aunque la página esté cerrada. Está publicada en https://dolargentina.vercel.app.

![Página principal de Dolargentina: el dólar blue a $ 1.705,00 con un gráfico del último año, y los precios de los otros seis dólares](docs/screenshot.png)

Está hecho con Astro, TypeScript y Tailwind CSS. Las páginas son estáticas, y solo las alertas usan un servidor. El navegador pide los datos a [DolarAPI](https://dolarapi.com), una API pública que no necesita clave, y los vuelve a pedir cada minuto mientras la pestaña está a la vista. Los precios del dólar se comparan con los de [MonedAPI](https://monedapi.ar), otra API pública y sin clave, para no mostrar uno equivocado. La libra y el zloty, que DolarAPI no tiene, se calculan con el cambio del Banco Central Europeo que publica [Frankfurter](https://frankfurter.dev), también sin clave. El historial del dólar, la tasa de los plazos fijos, la inflación y el riesgo país son de [ArgentinaDatos](https://argentinadatos.com). Las reservas, la inflación esperada y el historial del dólar mayorista salen de la [API del Banco Central](https://www.bcra.gob.ar/apis-banco-central/), que también es pública y sin clave, y el PBI y las cuentas del Estado, de la [API de series de tiempo](https://datosgobar.github.io/series-tiempo-ar-api/) de datos abiertos del gobierno.

## Cómo funciona

1. Astro genera las páginas con las tarjetas listas y un esqueleto de carga en lugar de cada precio.
2. Al abrirla, el navegador pide en paralelo `/v1/dolares` y `/v1/cotizaciones` a DolarAPI, los mismos dólares a MonedAPI y el cambio de la libra y el zloty a Frankfurter. Cada pedido tiene un límite de 10 segundos, pero los precios esperan a MonedAPI solo 3.
3. Las respuestas se validan y se convierten en cotizaciones. Si falla un pedido, lo que llegó de los otros se muestra igual. Si falla una actualización, quedan los últimos datos y aparece un aviso con un botón para reintentar.
4. Cada precio del dólar se compara con el de MonedAPI. Si difieren en más de un 8%, uno de los dos está mal, y se muestra el que esté más cerca del último cierre, que también da MonedAPI. Si una de las dos fuentes no responde, alcanza con la otra. La última respuesta de MonedAPI queda en el navegador y sirve para comparar durante una hora. Después, un MEP con la venta a más de un 8% de la compra dice "Sin datos": en la Bolsa son casi iguales, así que es un error.
5. El dólar blue va primero, con un gráfico del último año que termina en el precio de ese momento. Si el gráfico no carga, el precio se ve igual, y se vuelve a intentar con la próxima actualización.
6. Los precios se muestran con el formato de Argentina ("$ 1.645,00") y con la hora en que se actualizó cada cotización, en horario de Buenos Aires. En los días sin mercado, el blue, el MEP y el CCL llevan la del último cierre.

## Páginas de cada dólar

![Página del dólar CCL: su precio, un gráfico del último año, el formulario para crear una alerta, qué es y quién lo puede comprar](docs/dolar.png)

- Cada tarjeta del inicio lleva a la página de ese dólar, por ejemplo [/dolar-mep](https://dolargentina.vercel.app/dolar-mep). Las siete salen de una sola plantilla, `src/pages/[dollar].astro`.
- El gráfico muestra un año, cinco o todo el historial, que según el dólar empieza entre 2011 y 2023.
- Los textos están en `src/data/guides.ts`. Las reglas se verificaron en las normas del Banco Central, la CNV y ARCA, y cada página tiene los enlaces y la fecha de esa revisión. Como cambian seguido, hay que volver a leerlas antes de tocar un texto.
- Cada página tiene su título y su descripción para los buscadores, y todas están en `/sitemap.xml`.

## Alertas de precio

En la página de cada dólar se escribe un precio y llega una notificación cuando la venta sube o baja hasta ahí. No hace falta tener la página abierta.

1. Al crear la primera alerta, el navegador pide permiso y da una dirección para mandarle notificaciones (Web Push). La página se la manda al servidor junto con la alerta, y el servidor contesta con una notificación de prueba.
2. El servidor guarda la alerta en Postgres con esa dirección, y nada más: ni nombre, ni mail, ni cuenta.
3. Cada 15 minutos, una tarea programada de Vercel pide los precios y los compara igual que la página, busca las alertas que llegaron y manda cada aviso por el servicio del navegador, cifrado. La tarea puede arrancar hasta 15 minutos tarde, así que un aviso puede demorar media hora.
4. El navegador despierta a `public/sw.js`, que muestra la notificación. Al tocarla se abre la página de ese dólar.

Algunas decisiones:

- Cada alerta avisa una vez y se borra. Si el envío falla, queda para la próxima revisión. Si el navegador ya no existe, se borran todas las suyas.
- Un precio de venta a más de un 8% del de compra no dispara alertas. Es una segunda protección, para cuando MonedAPI no responde y no hay con qué comparar un precio equivocado.
- La dirección que da el navegador es un secreto que solo él conoce, así que también sirve para saber de quién es cada alerta. Viaja en el cuerpo de los pedidos y no en la URL, para que no quede en los registros.
- El servidor solo manda notificaciones a los servicios de los navegadores conocidos, y guarda hasta 10 alertas por navegador.
- En el iPhone y el iPad, Safari solo permite notificaciones si la página se agregó a la pantalla de inicio. La página lo explica.

Para probarlas en la computadora hacen falta las claves de las notificaciones. Con `npm run dev` las alertas se guardan en la carpeta `.data/`, sin instalar una base de datos:

```bash
cp .env.example .env
npx web-push generate-vapid-keys   # copiar las dos claves en .env
npm run dev
```

Después de crear una alerta, abrir `http://localhost:4321/api/check-alerts?oficial=1700` revisa los precios como si el dólar oficial estuviera a $ 1.700. Funciona solo con el servidor local.

## Calculadoras

De monedas:

- Al pasar una moneda a pesos se usa su precio de compra, y al pasar de pesos a otra moneda, su precio de venta. Entre dos monedas extranjeras la cuenta pasa por pesos.
- Para el dólar se elige el tipo: oficial, blue, MEP, CCL, tarjeta, mayorista o cripto.
- Con la libra y el zloty la cuenta pasa por el dólar: entre esas monedas y el dólar se usa el cambio del Banco Central Europeo, y entre el dólar y el peso, el tipo de dólar elegido. Sus tarjetas en "Otras monedas" usan el dólar oficial.
- Acepta montos como "1.500,50" o "1500.50", y debajo del resultado dice qué cotizaciones usó.

De inflación:

![Calculadora de inflación: $ 1.000 de enero de 2020 equivalen a $ 44.609 de noviembre de 2026](docs/calculadora.png)

- Pasa pesos de cualquier mes desde enero de 1992, cuando el peso reemplazó al austral, a pesos del último mes con inflación publicada. Una tabla muestra a cuánto equivalían año por año, o cada dos o cinco años si el período es largo.
- Encadena la inflación de cada mes, que se publica con un solo decimal, así que el resultado es aproximado.
- Si la cantidad era un sueldo, se puede escribir cuánto se gana ahora y dice si le ganó a los precios. Un sueldo de $ 500.000 de diciembre de 2023 tendría que ser de $ 1.835.620 en noviembre de 2026.

¿Qué convenía?:

![Comparador: $ 100.000 de enero de 2020 serían $ 2.340.250 en un plazo fijo, y harían falta $ 4.546.921 para comprar lo mismo](docs/comparador.png)

- Sigue un monto desde cualquier mes a partir de enero de 2011 hasta hoy, en un plazo fijo, en dólar blue y en dólar MEP, y lo compara con lo que hace falta para empatarle a la inflación. Un gráfico muestra cómo fue cada día.
- El plazo fijo es a 30 días, a la tasa promedio de los bancos, y se renueva con los intereses. Los dólares se compran el 15 del mes elegido al precio de venta y se venden hoy al de compra.
- Los días que pasaron desde el último mes con inflación publicada se estiman con la de ese mes, y en el gráfico esa parte de la línea es punteada.

Las tres guardan la cuenta en la dirección de la página, por ejemplo [100 euros en pesos](https://dolargentina.vercel.app/#calculadora?monto=100&de=EUR&a=ARS), [$ 1.000 de enero de 2020](https://dolargentina.vercel.app/#calculadora?monto=1000&desde=2020-01) o [$ 100.000 invertidos en enero de 2020](https://dolargentina.vercel.app/#calculadora?monto=100000&invertido=2020-01), y tienen un botón para copiar el enlace.

## Gráficos

![Historial de ocho tipos de dólar desde 2011, ajustado por inflación a pesos de noviembre de 2026](docs/graficos.png)

- Historial del dólar: el precio de venta de cada día de ocho tipos de dólar. El oficial, el blue y el mayorista empiezan en 2011, y los demás, cuando aparecen en la fuente. Cada uno se puede sacar del gráfico y volver a poner.
- Dólar ajustado por inflación: una opción del historial que pasa los precios viejos a pesos de hoy. El blue del 23 de octubre de 2020, que estaba a $ 195, equivale a unos $ 6.975 de noviembre de 2026.
- Inflación año por año: cuánto subieron los precios cada año desde 1944. El año en curso muestra los últimos 12 meses publicados.
- Riesgo país: el índice de J.P. Morgan desde 1999. Cada 100 puntos son un punto porcentual más de interés por año que los bonos de Estados Unidos.
- Reservas del Banco Central: las brutas de cada día hábil desde 1996, en millones de dólares, y cuánto cambiaron en un año.
- PBI: cuánto creció o cayó la economía cada año desde 1994, sin contar la suba de los precios, y desde 2004 también su tamaño en dólares, en total y por habitante. El año en curso compara los trimestres publicados con los mismos del año anterior.
- Superávit y déficit del Estado: si al Estado nacional le sobró o le faltó plata cada año desde 1993, después de pagar los intereses de la deuda y antes de pagarlos, en porcentaje del PBI. Un préstamo no cuenta como ingreso, así que acá no se ve como en las reservas.
- Inflación mes a mes: lo mismo para cada mes de los últimos 1, 2, 5 o 10 años.
- Inflación esperada y la que fue: lo que bancos y consultoras le contestaron cada mes al Banco Central sobre los 12 meses siguientes, desde 2016, al lado de lo que después pasó. De los 114 pronósticos que se podían comparar en diciembre de 2026, 88 se quedaron cortos. La línea de lo esperado sigue un año más que la otra.
- Presidentes: el fondo de cada gráfico cambia de color según quién gobernaba, con los nombres arriba y en una lista. Se puede sacar.
- Todos tienen períodos para elegir y una tabla con los mismos datos, y se recorren con el mouse, con el dedo o con las flechas del teclado. Los que comparan épocas con valores muy distintos tienen una escala logarítmica.
- Están dibujados en SVG, sin librería de gráficos. Los cálculos (escalas, marcas de los ejes y líneas) están en `src/lib/chart.ts`, con sus tests.
- Los datos, unos 350 KB, se piden recién al abrir la pestaña. Para el gráfico del inicio alcanza con el historial del blue, que son 25 KB. El navegador guarda una copia y la usa hasta que haya un día o un mes nuevo, porque [ArgentinaDatos pide](https://argentinadatos.com/docs/uso) no repetir el mismo pedido más que cada unas horas. El Banco Central entrega hasta 3.000 valores por pedido, así que las reservas y el dólar mayorista se piden de a diez años: los tramos cerrados quedan en el navegador y solo se actualiza el último.

![Inflación esperada y la que fue desde 2017: la real llegó a 289,4% en abril de 2024, cuando un año antes se esperaba 146,5%](docs/esperada.png)

## Requisitos

- Node.js 24. La versión está en `.nvmrc`, así que con nvm alcanza con `nvm use`.

## Puesta en marcha

```bash
npm install
npm run dev       # http://localhost:4321
```

## Comandos

```bash
npm run dev       # servidor local que se recarga con cada cambio
npm test          # tests de las cuentas con Vitest
npm run test:e2e  # tests de la página en Chromium, Firefox y WebKit con Playwright
npm run check     # chequeo de tipos con astro check
npm run build     # chequeo de tipos y build en dist/
npm run preview   # servir dist/ para revisar el build
```

Los tests de la página necesitan los navegadores de Playwright, que se bajan una sola vez con `npx playwright install`. Para usar uno solo: `npm run test:e2e -- --project chromium`.

## Tests

- Los de `src/lib` prueban las cuentas y la lectura de los datos, sin navegador.
- Los de `src/server` prueban las alertas con un Postgres de verdad que corre en memoria, y con envíos inventados.
- Los de `e2e/` abren el sitio compilado en Chromium, Firefox y WebKit, el motor de Safari, y lo usan como una persona: escriben montos, eligen fechas, recorren los gráficos con el teclado y el mouse, recargan y reintentan cuando falla una fuente.
- Usan respuestas inventadas y un reloj fijo, así que no dependen de las fuentes ni del día. Si la página tiene un error o hace un pedido que no se espera, el test falla.

## Estructura

```
e2e/                   tests de la página con Playwright y las respuestas que usan
public/                favicon, íconos, imagen de vista previa para redes, robots.txt
                       y sw.js, que muestra las notificaciones
src/
  components/          Header (con las pestañas), Main, Footer, PriceAlert (el
                       formulario de las alertas), las cotizaciones
                       (FeaturedRate, el dólar en grande con su gráfico, RateCard y
                       DollarNav, la lista para pasar de un dólar a otro), las tres
                       calculadoras (CurrencyCalculator, InflationCalculator e
                       InvestmentCalculator), los ocho gráficos (DollarChart,
                       InflationChart, RiskChart, ReservesChart, GdpChart,
                       BudgetChart, MonthlyInflationChart y
                       ExpectedInflationChart) y las piezas que comparten, como
                       ChartPlot, Segmented y CopyLink
  data/rates.ts        lista única de dólares y monedas: de ahí salen las tarjetas,
                       la calculadora, su tabla y las líneas del gráfico
  data/guides.ts       qué es cada dólar y quién lo puede comprar, con sus fuentes
  data/ranges.ts       períodos de los gráficos con un valor por día o por año
  data/terms.ts        quién gobernó desde 1943, con el color de cada uno
  data/investments.ts  lo que se compara en "¿Qué convenía?"
  layouts/Layout.astro head con las etiquetas para buscadores y redes, y el script
                       que aplica el tema antes de pintar
  lib/                 lógica sin DOM y sus tests: pedidos a DolarAPI, MonedAPI,
                       Frankfurter, ArgentinaDatos, el Banco Central y el Ministerio
                       de Economía, control de los precios, conversión, ajuste por
                       inflación, inversiones, enlaces de las calculadoras, reglas de
                       las alertas, formato y geometría de los gráficos
  pages/               página principal, la de cada dólar, 404, mapa del sitio y, en
                       api/, lo que contesta el servidor
  scripts/             código del navegador: actualización, pestañas, calculadoras y
                       gráficos
  server/              alertas: base de datos, revisión de los precios y envío
  styles/global.css    colores del sitio y de los gráficos, en claro y en oscuro
```

## Publicación

Vercel publica el sitio en cada push a `master`: las páginas como archivos estáticos y `src/pages/api` como una función. La tarea que revisa los precios está en `vercel.json`. Las alertas necesitan una base de datos de Neon y los valores de `.env.example` como variables de entorno del proyecto; sin `PUBLIC_VAPID_KEY`, el sitio se publica sin ellas.

GitHub Actions corre los tests, el chequeo de tipos y el build en cada push a `master` y en cada pull request, y prueba la página en los tres navegadores.

## Notas

- Las cotizaciones cambian en días hábiles. Los fines de semana y feriados se ven las del último día hábil, con su fecha. El dólar cripto es la excepción, porque opera todos los días. Las otras monedas pueden moverse un poco en un feriado argentino, porque también dependen de los mercados de otros países.
- El Banco Central Europeo publica un cambio por día hábil. Frankfurter deja guardarlo un día en la caché del navegador, así que casi todas las actualizaciones lo leen de ahí.
- El tema claro u oscuro sigue al del sistema hasta que se elige uno con el botón, y queda guardado en el navegador.
- Los precios se comparan por un caso real: desde el 24 de diciembre de 2026, DolarAPI mostró varios días el MEP a $ 1.928,80, cuando había cerrado a $ 1.664,79. La regla se probó con 3.648 precios de enero de 2024 a abril de 2026: cambió ocho, y los ocho estaban mal.
- ArgentinaDatos guarda el precio de cada día de DolarAPI, también los equivocados. Por eso, al historial del MEP le faltan los días en que la venta está a más de un 8% de la compra.
- El historial del mayorista es el de referencia del Banco Central. El de ArgentinaDatos repite a veces un precio viejo durante semanas: en diciembre de 2023 escondía una devaluación de 118%.
- La inflación es la serie del Banco Central, con datos del INDEC. El INDEC [pide tomar con reservas](https://www.indec.gob.ar/uploads/informesdeprensa/EPH_cont_4trim16.pdf) las series que publicó entre 2007 y 2015. Si la inflación de esos años fue mayor, los precios ajustados de antes de 2016 tendrían que ser más altos.
- Para ajustar un precio se lo multiplica por lo que subieron los precios desde ese día hasta el último mes con inflación publicada. La inflación compara el promedio de un mes con el del anterior, así que el nivel de cada mes se ubica en su mitad y entre uno y otro sube a ritmo parejo. Con un solo nivel para todo el mes, el gráfico tendría un salto cada día 1.
- El riesgo país tiene dos caídas que no son del mercado: el 13 de junio de 2005, de 6.606 a 794 puntos, y el 10 de septiembre de 2020, de 2.120 a 1.101. En esas fechas el índice dejó de medir los bonos viejos y pasó a medir los del canje de deuda.
- La inflación esperada es la mediana del [Relevamiento de Expectativas de Mercado](https://www.bcra.gob.ar/relevamiento-expectativas-mercado-rem/). Según [su metodología](https://www.bcra.gob.ar/archivos/Pdfs/PublicacionesEstadisticas/consideraciones-relevamiento-expectativas-mercado.pdf), la encuesta de un mes pregunta por los 12 meses que empiezan en el siguiente, así que cada pronóstico se compara con la inflación interanual del mismo mes del año próximo. Hubo otra encuesta entre 2004 y 2012, que no se usa.
- Las reservas son las brutas, que el Banco Central publica cada día hábil: incluyen los yuanes del acuerdo con China y los encajes de los depósitos en dólares. Las netas descuentan esos fondos, y no hay una sola manera de calcularlas. La caída del 3 de enero de 2006, de 28.078 a 18.580 millones, es el pago de toda la deuda con el FMI.
- El superávit y el déficit son el resultado financiero del sector público nacional en base caja: cuenta la plata cuando entra o sale, sin las provincias. El método cambió en 2007 y en 2015, y hasta 2014 contaba como ingresos las rentas del Estado, sobre todo las ganancias del Banco Central y de la ANSES: entre 2009 y 2014 fueron de 1,1% a 2,6% del PBI por año. El PBI es el de base 2004 desde ese año, y antes el de base 1993, que en 2004 daba 8% menos. No están los intereses de los bonos que los suman a la deuda en vez de pagarlos, que en 2025 fueron cerca de 2% del PBI [según estimaciones privadas](https://economicas.uba.ar/iiep/wp-content/uploads/Reporte-Fiscal-Enero-2026.pdf). El año en curso no aparece hasta que la fuente lo publica completo.
- El crecimiento del PBI compara cada año con el anterior a los mismos precios: los de 1993 hasta 2004, y los de 2004 desde 2005. Los datos son del INDEC y llegan a la API unas semanas o meses después de publicarse. El tamaño en dólares usa el cambio oficial, así que también se mueve cuando el dólar se atrasa o salta.
- El comparador llega hasta 2011 porque ahí empieza el historial del dólar. En esos años el blue figura redondeado a pesos enteros, así que su resultado puede variar: con un precio de $ 4, hasta un 13%. La página lo avisa.
- El celeste y el amarillo son los de la bandera, y los grises tienen algo de ese celeste.
- El color de cada gobierno sirve para distinguirlo de los vecinos. Los de facto comparten el gris y el nombre "Dictadura", y los gobiernos que duraron días van juntos.
- La pestaña elegida y la cuenta de la calculadora quedan en la URL (`#monedas`, `#calculadora?monto=100&de=EUR&a=ARS`, `#graficos`), así que se puede compartir un link a cualquiera.
- La tipografía Onest se sirve desde el propio sitio con `@fontsource-variable/onest`, sin pedidos a Google Fonts.
- Las etiquetas Open Graph usan la URL de producción, que está en `site` dentro de `astro.config.mjs`. Si cambia el dominio, hay que actualizarla ahí.

## Autor

Felipe Poliszuk. Más proyectos en https://felipepoliszuk.vercel.app.

## Licencia

MIT. El texto completo está en [LICENSE](LICENSE).
