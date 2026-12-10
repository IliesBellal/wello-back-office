import { describe, expect, it } from 'vitest';

import { numberInputText } from './numberInputText';

describe('numberInputText', () => {
  it('affiche le brouillon tant qu’on saisit, même vide', () => {
    expect(numberInputText(1, '')).toBe('');
    expect(numberInputText(1, '12')).toBe('12');
  });

  it('retombe sur la valeur du formulaire hors saisie', () => {
    expect(numberInputText(1, null)).toBe('1');
    expect(numberInputText(0, null)).toBe('0');
    expect(numberInputText('2.5', null)).toBe('2.5');
  });

  it('valeur absente ou NaN : champ vide', () => {
    expect(numberInputText(undefined, null)).toBe('');
    expect(numberInputText(null, null)).toBe('');
    expect(numberInputText(Number.NaN, null)).toBe('');
  });
});
