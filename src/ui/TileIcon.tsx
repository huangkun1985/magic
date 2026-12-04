import type { TileColor, TileKind } from '../core';
import { COLOR_HEX } from './Scene';

const SHAPES: Record<TileKind, string> = {
  square: 'M6 6 H34 V34 H6 Z',
  bigSquare: 'M2 2 H38 V38 H2 Z',
  rect: 'M2 11 H38 V29 H2 Z',
  triEq: 'M20 6 L36 34 H4 Z',
  triRight: 'M6 6 V34 H34 Z',
  triIso: 'M20 2 L32 38 H8 Z',
  winSquare: 'M6 6 H34 V34 H6 Z M14 14 V26 H26 V14 Z',
  winTri: 'M20 4 L37 35 H3 Z M20 16 L27 29 H13 Z',
  arch: 'M6 6 H34 V34 H26 V22 A6 6 0 0 0 14 22 V34 H6 Z',
  door: 'M2 11 H38 V29 H27 V22 H13 V29 H2 Z',
  slide: 'M2 9 H38 V31 H2 Z M2 15 H38 M2 25 H38',
  carBase: 'M3 11 H37 V27 H3 Z M7 29 a3 3 0 1 0 0.1 0 M33 29 a3 3 0 1 0 0.1 0',
  holeSquare: 'M6 6 H34 V34 H6 Z M20 12 a8 8 0 1 0 0.1 0 Z',
  winGrid: 'M6 6 H34 V34 H6 Z M11 11 V18 H18 V11 Z M22 11 V18 H29 V11 Z M11 22 V29 H18 V22 Z M22 22 V29 H29 V22 Z',
  winRect: 'M2 11 H38 V29 H2 Z M8 16 V24 H32 V16 Z',
  quarter: 'M6 34 V6 A28 28 0 0 1 34 34 Z',
  spiral: 'M6 6 H34 V34 H6 Z M20 12 a8 8 0 1 0 0.1 0 Z',
};

export function TileIcon({ kind, color = 'blue', size = 36 }: { kind: TileKind; color?: TileColor; size?: number }) {
  const hex = COLOR_HEX[color];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d={SHAPES[kind]} fill={hex} fillOpacity={color === 'clear' ? 0.25 : 0.55} stroke={color === 'clear' ? '#93c5fd' : hex} strokeWidth={4} strokeLinejoin="round" fillRule="evenodd" />
    </svg>
  );
}
