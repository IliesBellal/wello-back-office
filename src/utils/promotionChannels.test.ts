import { describe, expect, it } from 'vitest';

import { channelsLabel, effectiveChannels, isChannelRestricted, toggleChannel } from './promotionChannels';

describe('promotionChannels', () => {
  it('absent ou vide = tous les canaux', () => {
    expect(effectiveChannels(undefined)).toEqual(['POS', 'KIOSK', 'SNO']);
    expect(effectiveChannels(null)).toEqual(['POS', 'KIOSK', 'SNO']);
    expect(effectiveChannels([])).toEqual(['POS', 'KIOSK', 'SNO']);
    expect(isChannelRestricted(undefined)).toBe(false);
    expect(isChannelRestricted(['POS', 'KIOSK', 'SNO'])).toBe(false);
    expect(isChannelRestricted(['KIOSK'])).toBe(true);
  });

  it('couper un canal depuis « tous » garde les deux autres', () => {
    expect(toggleChannel(undefined, 'KIOSK', false)).toEqual(['POS', 'SNO']);
    expect(toggleChannel([], 'POS', false)).toEqual(['KIOSK', 'SNO']);
  });

  it('rallumer un canal respecte l’ordre canonique et sans doublon', () => {
    expect(toggleChannel(['SNO'], 'POS', true)).toEqual(['POS', 'SNO']);
    expect(toggleChannel(['POS', 'SNO'], 'POS', true)).toEqual(['POS', 'SNO']);
    expect(toggleChannel(['POS', 'SNO'], 'KIOSK', true)).toEqual(['POS', 'KIOSK', 'SNO']);
  });

  it('le dernier canal ne peut pas être coupé', () => {
    expect(toggleChannel(['KIOSK'], 'KIOSK', false)).toEqual(['KIOSK']);
  });

  it('libellé : vide si la promotion s’applique partout', () => {
    expect(channelsLabel(undefined)).toBe('');
    expect(channelsLabel(['POS', 'KIOSK', 'SNO'])).toBe('');
    expect(channelsLabel(['POS', 'KIOSK'])).toBe('Caisse · Borne');
    expect(channelsLabel(['SNO'])).toBe('ScanNOrder');
  });
});
