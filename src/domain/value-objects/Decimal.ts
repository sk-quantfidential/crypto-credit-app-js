/**
 * Decimal Value Object
 *
 * Exact base-10 decimal backed by a BigInt and a scale, so that money and price
 * amounts are never rounded through IEEE 754 floats on the way in or out of the app.
 *
 * Wire form (BFF JSON, persistence): a plain decimal string such as "1250000.00".
 * Protobuf form: `common.v1.Decimal { string value; int32 scale }`.
 *
 * In-browser analytics (Monte Carlo, VaR, PD curves) still run on `number`; they
 * read amounts through `toNumber()`, which is explicitly approximate. Exact values
 * are kept for anything that is stored, sent or displayed as an amount.
 */

const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/;

/** A string holding a plain decimal number, e.g. "-12.50". No exponent, no grouping. */
export type DecimalString = string;

export type RoundingMode = 'half-even' | 'half-up' | 'down';

/** Shape of `common.v1.Decimal` from financial-data-protobuf-schemas. */
export interface DecimalProto {
  value: string;
  scale: number;
}

export function isDecimalString(value: unknown): value is DecimalString {
  return typeof value === 'string' && DECIMAL_PATTERN.test(value);
}

function pow10(n: number): bigint {
  return BigInt(10) ** BigInt(n);
}

function divRound(numerator: bigint, denominator: bigint, mode: RoundingMode): bigint {
  const zero = BigInt(0);
  const one = BigInt(1);
  const two = BigInt(2);
  const negative = (numerator < zero) !== (denominator < zero);
  const n = numerator < zero ? -numerator : numerator;
  const d = denominator < zero ? -denominator : denominator;
  let q = n / d;
  const r = n % d;
  if (r !== zero && mode !== 'down') {
    const twice = r * two;
    if (twice > d || (twice === d && (mode === 'half-up' || q % two === one))) {
      q += one;
    }
  }
  return negative ? -q : q;
}

export class Decimal {
  private constructor(
    /** Unscaled integer value: the amount is `units / 10^scale`. */
    readonly units: bigint,
    readonly scale: number
  ) {}

  /** Parse a plain decimal string. Rejects exponents, grouping and empty strings. */
  static parse(value: string): Decimal {
    if (!isDecimalString(value)) {
      throw new Error(`Invalid decimal string: "${value}"`);
    }
    const negative = value.startsWith('-');
    const body = negative ? value.slice(1) : value;
    const [whole, fraction = ''] = body.split('.');
    const units = BigInt(whole + fraction);
    return new Decimal(negative ? -units : units, fraction.length);
  }

  /**
   * Convert a JS number at a fixed scale. Use only at the edge of float-based
   * analytics or for literals; the number is rounded to `scale` places first.
   */
  static fromNumber(value: number, scale: number): Decimal {
    if (!Number.isFinite(value)) {
      throw new Error('Decimal amount must be a finite number');
    }
    if (!Number.isInteger(scale) || scale < 0 || scale > 20) {
      throw new Error('Decimal scale must be an integer between 0 and 20');
    }
    return Decimal.parse(value.toFixed(scale));
  }

  static fromProto(proto: DecimalProto): Decimal {
    const parsed = Decimal.parse(proto.value);
    return parsed.scale === proto.scale ? parsed : parsed.rescale(proto.scale);
  }

  static zero(scale = 0): Decimal {
    return new Decimal(BigInt(0), scale);
  }

  /** Change the scale, rounding when scale goes down. */
  rescale(scale: number, mode: RoundingMode = 'half-even'): Decimal {
    if (scale === this.scale) return this;
    if (scale > this.scale) {
      return new Decimal(this.units * pow10(scale - this.scale), scale);
    }
    return new Decimal(divRound(this.units, pow10(this.scale - scale), mode), scale);
  }

  private align(other: Decimal): [bigint, bigint, number] {
    const scale = Math.max(this.scale, other.scale);
    return [this.rescale(scale).units, other.rescale(scale).units, scale];
  }

  add(other: Decimal): Decimal {
    const [a, b, scale] = this.align(other);
    return new Decimal(a + b, scale);
  }

  subtract(other: Decimal): Decimal {
    const [a, b, scale] = this.align(other);
    return new Decimal(a - b, scale);
  }

  /** Exact product; the result scale is the sum of both scales. */
  multiply(other: Decimal): Decimal {
    return new Decimal(this.units * other.units, this.scale + other.scale);
  }

  /** Quotient rounded to `scale` places. */
  divide(other: Decimal, scale: number, mode: RoundingMode = 'half-even'): Decimal {
    if (other.units === BigInt(0)) {
      throw new Error('Cannot divide by zero');
    }
    // (a / 10^sa) / (b / 10^sb) = a * 10^(sb + scale - sa) / b, in units of 10^-scale
    const shift = other.scale + scale - this.scale;
    const numerator = shift >= 0 ? this.units * pow10(shift) : this.units;
    const denominator = shift >= 0 ? other.units : other.units * pow10(-shift);
    return new Decimal(divRound(numerator, denominator, mode), scale);
  }

  compare(other: Decimal): -1 | 0 | 1 {
    const [a, b] = this.align(other);
    return a === b ? 0 : a < b ? -1 : 1;
  }

  equals(other: Decimal): boolean {
    return this.compare(other) === 0;
  }

  isZero(): boolean {
    return this.units === BigInt(0);
  }

  isNegative(): boolean {
    return this.units < BigInt(0);
  }

  /** Approximate value for float-based analytics only. Never store or send it. */
  toNumber(): number {
    return Number(this.toString());
  }

  /** Plain decimal string with exactly `scale` fraction digits, e.g. "1250000.00". */
  toString(): DecimalString {
    const negative = this.units < BigInt(0);
    const digits = (negative ? -this.units : this.units).toString().padStart(this.scale + 1, '0');
    const whole = this.scale === 0 ? digits : digits.slice(0, -this.scale);
    const fraction = this.scale === 0 ? '' : `.${digits.slice(-this.scale)}`;
    return `${negative ? '-' : ''}${whole}${fraction}`;
  }

  toProto(): DecimalProto {
    return { value: this.toString(), scale: this.scale };
  }

  toJSON(): DecimalString {
    return this.toString();
  }
}

/**
 * Read an amount that may be a decimal string (current wire/persistence form) or a
 * legacy JS number (data saved by the proof of concept before decimal strings).
 */
export function readDecimal(value: DecimalString | number, scale: number): Decimal {
  if (typeof value === 'number') {
    return Decimal.fromNumber(value, scale);
  }
  return Decimal.parse(value);
}
