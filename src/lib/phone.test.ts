import { describe, expect, it } from 'vitest';
import { isPhoneValidOrEmpty, resolvePhoneCountry, toE164 } from './phone';

describe('toE164', () => {
  it('pose l\'indicatif et retire les espaces d\'un numéro national', () => {
    expect(toE164('06 12 34 56 78')).toBe('+33612345678');
    expect(toE164('06.12.34.56.78')).toBe('+33612345678');
  });
  it('garde un numéro international, quel que soit son espacement', () => {
    expect(toE164('+33 6 12 34 56 78')).toBe('+33612345678');
    expect(toE164('0033612345678')).toBe('+33612345678');
    expect(toE164('+32 470 12 34 56')).toBe('+32470123456');
  });
  it('utilise le pays par défaut fourni', () => {
    expect(toE164('0470 12 34 56', 'BE')).toBe('+32470123456');
  });
  it('rend vide pour vide et ne perd pas une saisie illisible', () => {
    expect(toE164('')).toBe('');
    expect(toE164(null)).toBe('');
    expect(toE164('abc')).toBe('abc');
  });
});

describe('isPhoneValidOrEmpty / resolvePhoneCountry', () => {
  it('accepte vide et numéro complet, refuse un numéro tronqué', () => {
    expect(isPhoneValidOrEmpty('')).toBe(true);
    expect(isPhoneValidOrEmpty('06 12 34 56 78')).toBe(true);
    expect(isPhoneValidOrEmpty('06 12')).toBe(false);
  });
  it('retombe sur FR sans code pays ISO-2', () => {
    expect(resolvePhoneCountry('be')).toBe('BE');
    expect(resolvePhoneCountry('France')).toBe('FR');
    expect(resolvePhoneCountry(undefined)).toBe('FR');
  });
});
