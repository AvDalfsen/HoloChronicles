// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SHAPES, DIE_SHAPE, SIDE_FACES, topSide } from '@/components/dice/dice3d/shapes';
import { STRIDE, startSpots, throwDice } from '@/components/dice/dice3d/throwDice';
import { turnToFace } from '@/components/dice/dice3d/diceMesh';
import { DIE_TYPES, FACES, createPool, listDice } from '@/domain/dice/dice';
import { Quaternion } from 'three';

const table = { halfWidth: 700, halfHeight: 420 };
type Turn = [number, number, number, number];

describe('3D dice', () => {
    it.each(DIE_TYPES)('has every side of the %s die once', type => {
        expect(SHAPES[DIE_SHAPE[type]].sides).toHaveLength(FACES[type].length);
        expect([...SIDE_FACES[type]].sort((a, b) => a - b)).toEqual(FACES[type].map((_, i) => i));
    });

    it('starts a large pool inside the table, with no dice touching', () => {
        const spots = startSpots(20, 5000, -5000, table);
        for (const [i, a] of spots.entries()) {
            expect(Math.abs(a[0])).toBeLessThan(table.halfWidth - 50);
            expect(Math.abs(a[1])).toBeLessThan(table.halfHeight - 50);
            for (const b of spots.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThan(100);
        }
    });

    it('lands every die flat, with any rolled side on top', () => {
        const types = listDice(createPool({ proficiency: 1, ability: 1, boost: 1, challenge: 1, difficulty: 1, setback: 1, force: 1 }));
        const thrown = throwDice(types, table, { direction: [-1, 0], speed: 2000, spots: startSpots(types.length, 500, 200, table), rotations: types.map(() => [0, 0, 0, 1]) });
        expect(thrown.badly).toBe(0);
        expect(thrown.hits.length).toBeGreaterThan(types.length);
        expect(thrown.hits.map(hit => hit.time)).toEqual(thrown.hits.map(hit => hit.time).sort((a, b) => a - b));
        const last = thrown.frames[thrown.frames.length - 1];
        types.forEach((type, i) => {
            const landed = [...last.subarray(i * STRIDE + 3, i * STRIDE + 7)] as Turn;
            FACES[type].forEach((_, face) => {
                const shown = new Quaternion(...landed).multiply(turnToFace(type, face, thrown.sides[i])).toArray() as Turn;
                const top = topSide(DIE_SHAPE[type], shown);
                expect(top.flat).toBeGreaterThan(0.99);
                expect(SIDE_FACES[type][top.side]).toBe(face);
            });
        });
    });
});
