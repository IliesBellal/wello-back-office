import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { ChoiceCard } from './ChoiceCard';

const render = (props: Partial<Parameters<typeof ChoiceCard>[0]>) =>
  renderToStaticMarkup(
    <ChoiceCard checked={false} onCheckedChange={() => {}} title="Livraison" {...props}>
      <input name="prix" />
    </ChoiceCard>,
  );

describe('ChoiceCard', () => {
  it("n'affiche les champs liés que si l'option est cochée", () => {
    expect(render({ checked: false })).not.toContain('name="prix"');
    expect(render({ checked: true })).toContain('name="prix"');
  });

  it('garde les champs ouverts sur une erreur, même décochée', () => {
    const html = render({ checked: false, invalid: true });
    expect(html).toContain('name="prix"');
    expect(html).toContain('aria-checked="false"');
  });

  it('place champs liés et action hors de la zone qui coche', () => {
    const html = render({ checked: true, action: <button type="button">Copier</button> });
    const label = html.slice(html.indexOf('<label'), html.indexOf('</label>'));
    expect(label).toContain('role="checkbox"');
    expect(label).not.toContain('Copier');
    expect(label).not.toContain('name="prix"');
  });

  it('nomme la case par le titre seul', () => {
    const html = render({ description: 'Chez le client' });
    const id = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(html).toMatch(new RegExp(`id="${id}"[^>]*>Livraison<`));
  });
});
