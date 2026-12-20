import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { DayTimeSlotsCard } from './DayTimeSlotsCard';

const noop = () => {};
const render = (slots: { day: 'monday'; start_time: string; end_time: string }[]) =>
  renderToStaticMarkup(
    <DayTimeSlotsCard
      label="Lundi"
      slots={slots}
      onToggle={noop}
      onAddSlot={noop}
      onRemoveSlot={noop}
      onChangeSlot={noop}
      onCopyToAll={noop}
    />,
  );

describe('DayTimeSlotsCard', () => {
  it('un jour sans créneau est décoché et fermé', () => {
    const html = render([]);
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain('Non appliqué');
    expect(html).not.toContain('type="time"');
  });

  it('un jour avec créneaux est coché et montre ses horaires', () => {
    const html = render([{ day: 'monday', start_time: '11:00', end_time: '14:00' }]);
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('value="11:00"');
    expect(html).toContain('Copier à tous');
  });

  it('signale un créneau invalide', () => {
    const html = render([{ day: 'monday', start_time: '14:00', end_time: '14:00' }]);
    expect(html).toContain('text-destructive');
  });
});
