import type Konva from 'konva';
import { Circle, Group, Line } from 'react-konva';
import type { CombinationLink } from '@/lib/floorplan/combinationLinks';

const ACTIVE_COLOR = '#7C3AED';
const INACTIVE_COLOR = '#94A3B8';

interface CombinationLinkShapesProps {
  links: CombinationLink[];
  selectedKey: string | null;
  /** Zoom de la scène : traits et poignées gardent la même taille à l'écran. */
  scale: number;
  onClick: (link: CombinationLink) => void;
}

const setCursor = (e: Konva.KonvaEventObject<Event>, cursor: string) => {
  const container = e.target.getStage()?.container();
  if (container) container.style.cursor = cursor;
};

/**
 * Liens en pointillés entre les centres des tables combinées (grisés quand
 * toutes leurs combinaisons sont désactivées). Le trait ne capte pas la souris
 * (il passe sur les tables, qu'on doit pouvoir saisir) : seule la poignée au
 * milieu est cliquable.
 */
export function CombinationLinkShapes({ links, selectedKey, scale, onClick }: CombinationLinkShapesProps) {
  return (
    <>
      {links.map(link => {
        const selected = link.key === selectedKey;
        const color = link.active ? ACTIVE_COLOR : INACTIVE_COLOR;
        const handle = (e: Konva.KonvaEventObject<Event>) => {
          e.cancelBubble = true;
          onClick(link);
        };
        return (
          <Group key={link.key}>
            <Line
              points={[link.from.x, link.from.y, link.to.x, link.to.y]}
              stroke={color}
              strokeWidth={(selected ? 3 : 2) / scale}
              dash={[6 / scale, 4 / scale]}
              opacity={link.active ? 0.9 : 0.7}
              listening={false}
            />
            <Circle
              x={(link.from.x + link.to.x) / 2}
              y={(link.from.y + link.to.y) / 2}
              radius={(selected ? 8 : 6) / scale}
              fill={selected ? color : '#FFFFFF'}
              stroke={color}
              strokeWidth={2 / scale}
              hitStrokeWidth={14 / scale}
              onClick={handle}
              onTap={handle}
              onMouseDown={e => {
                e.cancelBubble = true;
              }}
              onMouseEnter={e => setCursor(e, 'pointer')}
              onMouseLeave={e => setCursor(e, '')}
            />
          </Group>
        );
      })}
    </>
  );
}
