/** Price in pesos with two decimals, or an empty string when missing. */
export const formatPrice = (value: number | null): string =>
  value === null ? "" : `$ ${value.toFixed(2)}`;
