// Подписи перемещения по-русски (стр. 12): их показывают соседи (`MovePicker`) и дорога (`RoutePlanner`).
import type { Payment, PathType, Terrain } from '../lib/movement';

export const TERRAIN: Record<Terrain, string> = {
  forest: 'лес',
  mountain: 'горы',
  water: 'вода',
  any: 'все три местности',
};

/** Символ местности в родительном падеже: «1 карта с символом леса». */
const TERRAIN_CARD: Record<Terrain, string> = {
  forest: '1 карта с символом леса',
  mountain: '1 карта с символом гор',
  water: '1 карта с символом воды',
  any: '1 карта с любым символом местности',
};

export const PATH: Record<PathType, string> = { land: 'по дороге', sea: 'морем' };

export function paymentText(p: Payment): string {
  switch (p.kind) {
    case 'terrain-card':
      return TERRAIN_CARD[p.terrain];
    case 'two-cards':
      return '2 любые карты';
    case 'card-and-gold':
      return '1 любая карта и 1 золото';
    case 'joker':
      return '1 карта-джокер';
  }
}
