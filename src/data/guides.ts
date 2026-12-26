// What the page of each dollar explains. The rules change often: whoever
// changes a text has to read the sources again and update REVIEWED.

import type { DollarType } from "./rates";

interface Source {
  /** With its article, to go after "en". */
  name: string;
  url: string;
}

export interface Guide {
  /** What it is in one sentence, for search results. */
  summary: string;
  what: string;
  /** Who can buy it, and how. */
  who: string;
  /** How it differs from the dollar it is most often confused with. */
  versus: { title: string; text: string };
  /** Where its rules are. */
  sources: readonly Source[];
}

/** The day the texts were last checked against their sources. */
export const REVIEWED = "2026-12-26";

const EXCHANGE_RULES: Source = {
  name: "las normas de Exterior y Cambios del Banco Central",
  url: "https://www.bcra.gob.ar/archivos/Pdfs/Texord/t-excbio.pdf",
};
const SECURITIES_RULES: Source = {
  name: "la resolución 1152/2026 de la CNV",
  url: "https://www.argentina.gob.ar/normativa/nacional/norma-426800/texto",
};
const CARD_RULES: Source = {
  name: "la resolución 5617/2024 de ARCA",
  url: "https://www.argentina.gob.ar/normativa/nacional/norma-407430/texto",
};
const SAVINGS_RULES: Source = {
  name: "la resolución 5672/2025 de ARCA",
  url: "https://www.argentina.gob.ar/normativa/nacional/norma-411671/texto",
};
const EXCHANGE_LAW: Source = {
  name: "la ley 19.359, de régimen penal cambiario",
  url: "https://www.argentina.gob.ar/normativa/nacional/ley-19359-28133/actualizacion",
};
const REFERENCE_RATE: Source = {
  name: "la comunicación A 8359 del Banco Central",
  url: "https://www.bcra.gob.ar/archivos/Pdfs/comytexord/A8359.pdf",
};
const CRYPTO_REGISTRY: Source = {
  name: "el registro de proveedores de activos virtuales de la CNV",
  url: "https://www.argentina.gob.ar/cnv/registro-de-proveedores-de-servicios-de-activos-virtuales",
};

export const GUIDES: Record<DollarType, Guide> = {
  oficial: {
    summary: "El dólar que venden los bancos y las casas de cambio autorizadas.",
    what: "Es el dólar que venden los bancos y las casas de cambio autorizadas. Cada entidad pone su precio, así que puede cambiar un poco de una a otra.",
    who: "Cualquier persona que viva en el país, desde la cuenta de su banco y sin un máximo por mes. En efectivo se pueden comprar hasta US$\u00a0100 por mes. El banco tiene que comprobar que tus ingresos o ahorros alcancen, y te comprometés a no comprar dólar MEP ni CCL en los 90 días siguientes.",
    versus: {
      title: "Oficial o tarjeta",
      text: "Parten del mismo precio. Al dólar tarjeta se le suma un 30% que se cobra en los gastos del exterior. Comprar dólares para ahorrar no paga ese recargo.",
    },
    sources: [EXCHANGE_RULES, SAVINGS_RULES],
  },
  blue: {
    summary: "El dólar en billetes que se compra y se vende fuera de los bancos, sin autorización.",
    what: "Es el dólar en billetes que se compra y se vende fuera de los bancos y de las casas de cambio autorizadas, en las llamadas cuevas. No tiene un precio oficial: el que se publica es una referencia de lo que se paga en la calle.",
    who: "Nadie lo puede comprar legalmente. La ley castiga las operaciones de cambio sin una entidad autorizada con multas de hasta diez veces el monto. Tampoco hay comprobante, ni a quién reclamarle si un billete es falso.",
    versus: {
      title: "Blue o MEP",
      text: "Los dos sirven para pasar pesos a dólares sin comprar el oficial. El MEP es legal y los dólares quedan en una cuenta a tu nombre. El blue son billetes, y no queda ningún registro.",
    },
    sources: [EXCHANGE_LAW],
  },
  bolsa: {
    summary: "El dólar que se consigue en la Bolsa, comprando un bono en pesos y vendiéndolo en dólares.",
    what: "Es el dólar que se consigue en la Bolsa: comprás un bono con pesos y lo vendés en dólares. Su precio sale de comparar cuánto cuesta el mismo bono en cada moneda. Es legal, y los dólares quedan en tu cuenta en Argentina.",
    who: "Cualquier persona con una cuenta en una sociedad de Bolsa, o en un banco que ofrezca la operación. No hay que esperar entre la compra del bono y su venta. Si compraste dólar oficial, tenés que dejar pasar 90 días. Al revés no hace falta: después del MEP podés comprar oficial.",
    versus: {
      title: "MEP o CCL",
      text: "Se hacen igual, con un bono. Cambia dónde terminan los dólares: con el MEP, en una cuenta en Argentina; con el CCL, en una cuenta en el exterior. El CCL suele costar un poco más.",
    },
    sources: [SECURITIES_RULES, EXCHANGE_RULES],
  },
  contadoconliqui: {
    summary: "El dólar que se consigue en la Bolsa y termina en una cuenta en el exterior.",
    what: "Es el contado con liquidación: se compra un bono o una acción con pesos en Argentina y se vende en dólares en el exterior. Lo usan sobre todo empresas e inversores que quieren tener los dólares fuera del país.",
    who: "Cualquier persona o empresa con una cuenta en una sociedad de Bolsa y otra en el exterior, donde recibir los dólares. Las personas no tienen que esperar entre la compra y la venta. Si compraste dólar oficial, tenés que dejar pasar 90 días.",
    versus: {
      title: "CCL o MEP",
      text: "Se hacen igual, con un bono. Cambia dónde terminan los dólares: con el CCL, en una cuenta en el exterior; con el MEP, en una cuenta en Argentina. El MEP suele costar un poco menos.",
    },
    sources: [SECURITIES_RULES, EXCHANGE_RULES],
  },
  tarjeta: {
    summary: "Lo que cuesta un dólar al pagar en pesos un gasto del exterior con tarjeta.",
    what: "Es lo que cuesta cada dólar cuando pagás en pesos un gasto del exterior: una suscripción, una compra en otro país, un pasaje. Es el dólar oficial más un 30%, que es un adelanto de los impuestos a las Ganancias o sobre los Bienes Personales.",
    who: "No se compra: se paga en el resumen de la tarjeta. El 30% va solo sobre lo que pagás en pesos, así que no se cobra si cancelás esos gastos con dólares propios. Si no pagás Ganancias ni Bienes Personales, desde enero del año siguiente podés pedirle a ARCA que te lo devuelva.",
    versus: {
      title: "Tarjeta u oficial",
      text: "El oficial es para comprar dólares y tenerlos, y no lleva el 30%. El tarjeta es el precio de gastar en el exterior y pagar en pesos.",
    },
    sources: [CARD_RULES, SAVINGS_RULES],
  },
  mayorista: {
    summary: "El dólar de las operaciones grandes entre bancos y empresas que importan y exportan.",
    what: "Es el precio de las operaciones grandes entre bancos, y el que usan las empresas que importan y exportan. El Banco Central publica cada día una referencia: el promedio de las operaciones de US$\u00a0500.000 o más.",
    who: "Las personas no lo pueden comprar. Igual conviene mirarlo, porque es la base del dólar oficial: cuando se mueve el mayorista, los bancos mueven el suyo.",
    versus: {
      title: "Mayorista u oficial",
      text: "El oficial es el precio para el público. Los bancos lo ponen a partir del mayorista, y casi siempre es un poco más alto.",
    },
    sources: [REFERENCE_RATE],
  },
  cripto: {
    summary: "El precio en pesos de las criptomonedas que valen un dólar, como USDT.",
    what: "Es el precio en pesos de las criptomonedas atadas al dólar, como USDT o USDC, que valen más o menos un dólar cada una. Se compran y se venden a toda hora, también los fines de semana y los feriados.",
    who: "Cualquier persona con una cuenta en una plataforma de criptomonedas. Las que operan en Argentina tienen que estar en el registro de la CNV. Estar en el registro no es una garantía: si la plataforma o la criptomoneda tienen problemas, nadie te asegura la plata.",
    versus: {
      title: "Cripto o MEP",
      text: "Con el MEP tenés dólares en una cuenta. Con el cripto tenés una criptomoneda que sigue el precio del dólar, y hay que venderla para tener dólares o pesos. A cambio, se puede operar cualquier día y a cualquier hora.",
    },
    sources: [CRYPTO_REGISTRY],
  },
};
