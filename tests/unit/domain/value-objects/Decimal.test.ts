/**
 * Decimal Value Object Tests (domain layer, no mocks)
 */

import { describe, it, expect } from '@jest/globals';
import { Decimal, isDecimalString, readDecimal } from '@/domain/value-objects/Decimal';

describe('Decimal', () => {
  describe('parse and toString', () => {
    it.each(['0', '1', '-1', '0.10', '-0.05', '1250000.00', '123456789012345678901234.123456789'])(
      'round-trips %s exactly',
      (value) => {
        expect(Decimal.parse(value).toString()).toBe(value);
      }
    );

    it.each(['', '1e5', '1,000', '.5', '5.', '+1', 'abc', ' 1'])('rejects %p', (value) => {
      expect(() => Decimal.parse(value)).toThrow('Invalid decimal string');
    });

    it('keeps the scale given by the string', () => {
      expect(Decimal.parse('1.500').scale).toBe(3);
    });
  });

  describe('arithmetic', () => {
    it('adds and subtracts at the larger scale', () => {
      expect(Decimal.parse('0.1').add(Decimal.parse('0.2')).toString()).toBe('0.3');
      expect(Decimal.parse('1').subtract(Decimal.parse('0.01')).toString()).toBe('0.99');
    });

    it('multiplies exactly', () => {
      expect(Decimal.parse('1.1').multiply(Decimal.parse('1.1')).toString()).toBe('1.21');
    });

    it('divides with rounding to the requested scale', () => {
      expect(Decimal.parse('1').divide(Decimal.parse('3'), 4).toString()).toBe('0.3333');
      expect(Decimal.parse('-2').divide(Decimal.parse('3'), 2).toString()).toBe('-0.67');
      expect(Decimal.parse('10').divide(Decimal.parse('0.4'), 0).toString()).toBe('25');
    });

    it('throws on division by zero', () => {
      expect(() => Decimal.parse('1').divide(Decimal.parse('0.00'), 2)).toThrow('Cannot divide by zero');
    });
  });

  describe('rescale rounding', () => {
    it('rounds half-even by default', () => {
      expect(Decimal.parse('2.345').rescale(2).toString()).toBe('2.34');
      expect(Decimal.parse('2.355').rescale(2).toString()).toBe('2.36');
      expect(Decimal.parse('-2.345').rescale(2).toString()).toBe('-2.34');
    });

    it('supports half-up and down', () => {
      expect(Decimal.parse('2.345').rescale(2, 'half-up').toString()).toBe('2.35');
      expect(Decimal.parse('2.349').rescale(2, 'down').toString()).toBe('2.34');
    });

    it('pads when scaling up', () => {
      expect(Decimal.parse('7').rescale(2).toString()).toBe('7.00');
    });
  });

  describe('comparison', () => {
    it('compares across scales', () => {
      expect(Decimal.parse('1.0').equals(Decimal.parse('1.00'))).toBe(true);
      expect(Decimal.parse('1.01').compare(Decimal.parse('1.1'))).toBe(-1);
      expect(Decimal.parse('-0.5').isNegative()).toBe(true);
    });
  });

  describe('protobuf common.v1.Decimal', () => {
    it('maps to and from { value, scale }', () => {
      const d = Decimal.parse('95000.12345678');
      expect(d.toProto()).toEqual({ value: '95000.12345678', scale: 8 });
      expect(Decimal.fromProto({ value: '1.5', scale: 2 }).toString()).toBe('1.50');
    });
  });

  describe('JSON and legacy numbers', () => {
    it('serialises to a decimal string', () => {
      expect(JSON.stringify({ x: Decimal.parse('1.20') })).toBe('{"x":"1.20"}');
    });

    it('reads a legacy number at a fixed scale', () => {
      expect(readDecimal(0.1 + 0.2, 2).toString()).toBe('0.30');
      expect(readDecimal('0.30', 2).toString()).toBe('0.30');
    });

    it('rejects non-finite numbers', () => {
      expect(() => Decimal.fromNumber(NaN, 2)).toThrow('finite');
    });

    it('recognises decimal strings', () => {
      expect(isDecimalString('1.00')).toBe(true);
      expect(isDecimalString(1)).toBe(false);
    });
  });
});
