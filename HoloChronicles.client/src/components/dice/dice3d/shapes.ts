/**
 * The three dice shapes and which symbols sit on which side: plain numbers, used by both the physics and the drawing.
 * The corners and the order of the sides come from Major's 3D Dice (public domain), which follows the real dice.
 */
import { FACES, type DieSymbol, type DieType } from '@/domain/dice/dice';

export type Vec = readonly [number, number, number];
export type ShapeName = 'd6' | 'd8' | 'd12';

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec, by: number): Vec => [a[0] * by, a[1] * by, a[2] * by];
export const subtract = (a: Vec, b: Vec) => add(a, scale(b, -1));
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: Vec) => Math.hypot(...a);
const unit = (a: Vec) => scale(a, 1 / length(a));

export interface Side {
    /** Corner numbers, anticlockwise seen from outside. */
    ring: number[];
    centre: Vec;
    normal: Vec;
    /** The way up for the symbols on this side: towards its first corner. */
    up: Vec;
}

export interface Shape {
    corners: Vec[];
    sides: Side[];
    /** From the middle to a side: how high the middle is when the die lies flat. */
    height: number;
}

/** `radius` is the distance from the middle to a corner, in table units. */
function makeShape(radius: number, points: Vec[], rings: number[][]): Shape {
    const corners = points.map(point => scale(unit(point), radius));
    const sides = rings.map(ring => {
        const centre = scale(ring.map(i => corners[i]).reduce(add), 1 / ring.length);
        const [a, b, c] = ring.map(i => corners[i]);
        const outwards = dot(cross(subtract(b, a), subtract(c, b)), centre) > 0;
        const turned = outwards ? ring : [...ring].reverse();
        return { ring: turned, centre, normal: unit(centre), up: unit(subtract(corners[turned[0]], centre)) };
    });
    return { corners, sides, height: length(sides[0].centre) };
}

const p = (1 + Math.sqrt(5)) / 2, q = 1 / p;

export const SHAPES: Record<ShapeName, Shape> = {
    d6: makeShape(45, [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
        [[0, 3, 2, 1], [1, 2, 6, 5], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [4, 5, 6, 7]]),
    d8: makeShape(50, [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
        [[0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2], [1, 3, 4], [1, 4, 2], [1, 2, 5], [1, 5, 3]]),
    d12: makeShape(48, [[0, q, p], [0, q, -p], [0, -q, p], [0, -q, -p], [p, 0, q], [p, 0, -q], [-p, 0, q], [-p, 0, -q],
        [q, p, 0], [q, -p, 0], [-q, p, 0], [-q, -p, 0], [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1],
        [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]],
        [[2, 14, 4, 12, 0], [15, 9, 11, 19, 3], [16, 10, 17, 7, 6], [6, 7, 19, 11, 18], [6, 18, 2, 0, 16], [18, 11, 9, 14, 2],
        [1, 17, 10, 8, 13], [1, 13, 5, 15, 3], [13, 8, 12, 4, 5], [5, 4, 14, 9, 15], [0, 12, 8, 10, 16], [3, 19, 7, 17, 1]]),
};

export const DIE_SHAPE: Record<DieType, ShapeName> = {
    boost: 'd6', setback: 'd6', ability: 'd8', difficulty: 'd8', proficiency: 'd12', challenge: 'd12', force: 'd12',
};

const LETTERS: Record<string, DieSymbol> = {
    s: 'success', a: 'advantage', x: 'triumph', f: 'failure', t: 'threat', y: 'despair', z: 'dark', Z: 'light',
};
/** The symbols on each side of the shape, in the order of its sides. */
const ORDER: Record<DieType, string[]> = {
    boost: ['sa', 'aa', 's', 'a', '', ''],
    setback: ['', 't', 'f', '', 't', 'f'],
    ability: ['s', 'a', 'sa', 'ss', 'a', 's', 'aa', ''],
    difficulty: ['t', 'f', 'ft', 't', '', 'tt', 'ff', 't'],
    proficiency: ['aa', 'a', 'aa', 'x', 's', 'sa', 's', 'sa', 'ss', 'sa', 'ss', ''],
    challenge: ['tt', 't', 'tt', 't', 'ft', 'f', 'ft', 'f', 'ff', 'y', 'ff', ''],
    force: ['z', 'ZZ', 'z', 'ZZ', 'z', 'ZZ', 'z', 'Z', 'z', 'Z', 'z', 'zz'],
};

function matchFaces(type: DieType): number[] {
    const key = (symbols: readonly DieSymbol[]) => [...symbols].sort().join();
    const left: (string | null)[] = FACES[type].map(key);
    return ORDER[type].map(letters => {
        const face = left.indexOf(key([...letters].map(letter => LETTERS[letter])));
        left[face] = null;
        return face;
    });
}

/** For each side of the shape, its index in FACES[type]. Every index appears once. */
export const SIDE_FACES = Object.fromEntries((Object.keys(ORDER) as DieType[]).map(type => [type, matchFaces(type)])) as Record<DieType, number[]>;

export type Rotation = readonly [x: number, y: number, z: number, w: number];

/** The side facing up, and how flat it lies: 1 is perfectly flat. */
export function topSide(shape: ShapeName, [x, y, z, w]: Rotation): { side: number; flat: number } {
    // How far each direction of the turned die points up: the third row of its rotation matrix.
    const up: Vec = [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
    const heights = SHAPES[shape].sides.map(side => dot(up, side.normal));
    const flat = Math.max(...heights);
    return { side: heights.indexOf(flat), flat };
}
