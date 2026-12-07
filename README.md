# Dolargentina

![CI](https://github.com/FelipePoliszuk/dolargentina/actions/workflows/ci.yml/badge.svg)

Cotizaciones del dólar en Argentina (oficial, blue, MEP, CCL, tarjeta, mayorista y cripto) y de otras monedas (euro, real, peso uruguayo, peso chileno y zloty polaco), con una calculadora para pasar de una a otra. Está publicada en https://dolargentina.vercel.app.

![Página principal de Dolargentina con las cotizaciones del dólar](docs/screenshot.png)

Es un sitio estático hecho con Astro, TypeScript y Tailwind CSS. El navegador pide los datos a [DolarAPI](https://dolarapi.com), una API pública que no necesita clave, y los vuelve a pedir cada minuto mientras la pestaña está a la vista. El zloty, que DolarAPI no tiene, se calcula con el cambio del Banco Central Europeo que publica [Frankfurter](https://frankfurter.dev), también sin clave.

## Cómo funciona

1. Astro genera la página con las tarjetas listas y un esqueleto de carga en lugar de cada precio.
2. Al abrirla, el navegador pide en paralelo `/v1/dolares` y `/v1/cotizaciones` a DolarAPI y el cambio del zloty a Frankfurter, con un límite de 10 segundos por pedido.
3. Las respuestas se validan y se convierten en cotizaciones. Si falla un pedido, lo que llegó de los otros se muestra igual. Si falla una actualización, quedan los últimos datos y aparece un aviso con un botón para reintentar.
4. Los precios se muestran con el formato de Argentina ("$ 1.645,00") y con la hora en que DolarAPI actualizó cada cotización, en horario de Buenos Aires.

## Calculadora

- Al pasar una moneda a pesos se usa su precio de compra, y al pasar de pesos a otra moneda, su precio de venta. Entre dos monedas extranjeras la cuenta pasa por pesos.
- Para el dólar se elige el tipo: oficial, blue, MEP, CCL, tarjeta, mayorista o cripto.
- El zloty polaco no se cotiza en Argentina, así que la cuenta pasa por el dólar: entre zlotys y dólares se usa el cambio del Banco Central Europeo, y entre dólares y pesos, el tipo de dólar elegido. Su tarjeta en "Otras monedas" usa el dólar oficial.
- Acepta montos como "1.500,50" o "1500.50", y debajo del resultado dice qué cotizaciones usó.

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
npm test          # tests con Vitest
npm run check     # chequeo de tipos con astro check
npm run build     # chequeo de tipos y build en dist/
npm run preview   # servir dist/ para revisar el build
```

## Estructura

```
public/                favicon, ícono para iOS e imagen de vista previa para redes
src/
  components/          Header, Main (pestañas), RateCard, Calculator, RateRow,
                       ValueSkeleton y Footer
  data/rates.ts        lista única de dólares y monedas: de ahí salen las tarjetas,
                       la calculadora y su tabla
  layouts/Layout.astro head con las etiquetas para buscadores y redes, y el script
                       que aplica el tema antes de pintar
  lib/                 lógica sin DOM y sus tests: pedidos a DolarAPI y Frankfurter,
                       conversión y formato
  pages/               página principal y 404
  scripts/             código del navegador: actualización, pestañas y calculadora
```

## Publicación

Vercel publica `dist/` como sitio estático en cada push a `master`. GitHub Actions corre los tests, el chequeo de tipos y el build en cada push a `master` y en cada pull request.

## Notas

- Las cotizaciones cambian en días hábiles. Los fines de semana y feriados se ven las del último día hábil, con su fecha.
- El Banco Central Europeo publica un cambio por día hábil. Frankfurter deja guardarlo un día en la caché del navegador, así que casi todas las actualizaciones lo leen de ahí.
- El tema claro u oscuro sigue al del sistema hasta que se elige uno con el botón, y queda guardado en el navegador.
- La pestaña elegida queda en la URL (`#monedas`, `#calculadora`), así que se puede compartir un link a la calculadora.
- La tipografía Onest se sirve desde el propio sitio con `@fontsource-variable/onest`, sin pedidos a Google Fonts.
- Las etiquetas Open Graph usan la URL de producción, que está en `site` dentro de `astro.config.mjs`. Si cambia el dominio, hay que actualizarla ahí.

## Autor

Felipe Poliszuk. Más proyectos en https://felipepoliszuk.vercel.app.

## Licencia

MIT. El texto completo está en [LICENSE](LICENSE).
