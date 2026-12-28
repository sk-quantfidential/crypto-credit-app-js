/** Safe readers for BFF JSON: a missing or wrongly typed field becomes an empty value, never a guess. */

export type Json = Record<string, unknown>;

export function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

export function strOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function strs(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

export function obj(v: unknown): Json {
  return v !== null && typeof v === 'object' ? (v as Json) : {};
}

export function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export function numOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function list(v: unknown): Json[] {
  return Array.isArray(v) ? v.map(obj) : [];
}
