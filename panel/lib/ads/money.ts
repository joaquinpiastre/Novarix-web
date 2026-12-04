/**
 * Meta recibe los presupuestos en la unidad minima de la moneda: centavos
 * (x100) para casi todas, x1 para las que no usan decimales.
 * https://developers.facebook.com/docs/marketing-api/currencies
 */
const NO_OFFSET_CURRENCIES = new Set(["CLP", "COP", "CRC", "HUF", "ISK", "IDR", "JPY", "KRW", "PYG", "TWD", "VND"]);

export function currencyOffset(currency: string): number {
  return NO_OFFSET_CURRENCIES.has(currency.toUpperCase()) ? 1 : 100;
}

export function toMinorUnits(amount: number, currency: string): number {
  return Math.round(amount * currencyOffset(currency));
}
