/**
 * Money Value Object
 *
 * USD amount held as an exact Decimal at cent scale (2 places), rounded half-even.
 * Serialises to a decimal string ("1250000.00"), never to a JS number, so amounts
 * survive persistence and the BFF wire without float rounding.
 */

import { Decimal, DecimalString, readDecimal } from './Decimal';

export const USD_SCALE = 2;

/** Scale used when a float factor (rate, ratio) meets an exact amount. */
const FACTOR_SCALE = 12;

function toFactor(value: number | Decimal): Decimal {
  return value instanceof Decimal ? value : Decimal.fromNumber(value, FACTOR_SCALE);
}

export class Money {
  readonly amount: Decimal;

  constructor(amount: Decimal | DecimalString | number) {
    if (typeof amount === 'number' && !Number.isFinite(amount)) {
      throw new Error('Money amount must be a finite number');
    }
    const decimal = amount instanceof Decimal ? amount : readDecimal(amount, USD_SCALE);
    this.amount = decimal.rescale(USD_SCALE);
  }

  /** Approximate amount for float-based analytics only. */
  get amountUSD(): number {
    return this.amount.toNumber();
  }

  add(other: Money): Money {
    return new Money(this.amount.add(other.amount));
  }

  subtract(other: Money): Money {
    return new Money(this.amount.subtract(other.amount));
  }

  multiply(factor: number | Decimal): Money {
    return new Money(this.amount.multiply(toFactor(factor)));
  }

  divide(divisor: number | Decimal): Money {
    const d = toFactor(divisor);
    if (d.isZero()) {
      throw new Error('Cannot divide by zero');
    }
    return new Money(this.amount.divide(d, USD_SCALE));
  }

  isGreaterThan(other: Money): boolean {
    return this.amount.compare(other.amount) > 0;
  }

  isLessThan(other: Money): boolean {
    return this.amount.compare(other.amount) < 0;
  }

  equals(other: Money): boolean {
    return this.amount.equals(other.amount);
  }

  toFixed(decimals: number = USD_SCALE): string {
    return this.amount.rescale(decimals).toString();
  }

  /** Decimal string at cent scale, the wire and persistence form. */
  toDecimalString(): DecimalString {
    return this.amount.toString();
  }

  format(): string {
    // Intl accepts a decimal string as an exact value in modern engines.
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(this.toDecimalString() as unknown as number);
  }

  static fromUSD(amountUSD: number | DecimalString): Money {
    return new Money(amountUSD);
  }

  static fromJSON(data: { amountUSD: DecimalString | number }): Money {
    return new Money(data.amountUSD);
  }

  toJSON(): { amountUSD: DecimalString } {
    return {
      amountUSD: this.toDecimalString(),
    };
  }

  static ZERO = new Money(Decimal.zero(USD_SCALE));
}
