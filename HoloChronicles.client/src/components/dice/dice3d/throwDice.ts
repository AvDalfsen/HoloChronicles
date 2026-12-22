/**
 * Works out a whole throw before it is shown: where every die goes, frame by frame, and which side ends up on top.
 * The physics settings are based on Major's 3D Dice (public domain): https://github.com/MajorVictory/3DDiceRoller
 */
import { Body, ContactMaterial, type ContactEquation, ConvexPolyhedron, Material, Plane, Vec3, World } from 'cannon-es';
import type { DieType } from '@/domain/dice/dice';
import type { Hit } from '../diceSound';
import { DIE_SHAPE, SHAPES, topSide, type Rotation, type ShapeName, type Vec } from './shapes';

const STEP = 1 / 120;
const STEPS_PER_FRAME = 2;
/** Seconds between two recorded frames. */
export const FRAME_TIME = STEP * STEPS_PER_FRAME;
const MAX_FRAMES = 6 / FRAME_TIME;
/** The dice have stopped when nothing moved for this many frames. */
const STILL_FRAMES = 8;
const MAX_TRIES = 4;
/** With more dice than this a second try takes too long, so a leaning die gets a knock instead. */
const MANY_DICE = 10;
/** Numbers per die in a frame: position x, y, z and rotation x, y, z, w. */
export const STRIDE = 7;

export interface Table {
    /** Its middle is at 0, 0. */
    halfWidth: number;
    halfHeight: number;
    /** A part where dice had better not come to rest, because it shows the result. */
    keepClear?: { left: number; right: number; bottom: number; top: number };
}

export interface Launch {
    /** Which way the dice go, with length 1. */
    direction: readonly [number, number];
    /** Table units per second. */
    speed: number;
    spots: Vec[];
    rotations: Rotation[];
}

export interface Throw {
    frames: Float32Array[];
    /** Every knock hard enough to hear, in order. */
    hits: Hit[];
    /** The side of each die's shape that ends up on top. */
    sides: number[];
    /** Dice that still lean or lie on top of another: 0 except in a very crowded throw. */
    badly: number;
    /** Dice that came to rest on the part to keep clear. */
    inTheWay: number;
}

const between = (low: number, high: number) => low + Math.random() * (high - low);

const makeBody = (shape: ShapeName) => new ConvexPolyhedron({
    vertices: SHAPES[shape].corners.map(corner => new Vec3(...corner)),
    faces: SHAPES[shape].sides.map(side => [...side.ring]),
});

/** Where the dice start: a loose block around a point and inside the table, so that none of them begin inside each other. */
export function startSpots(count: number, x: number, y: number, table: Table): Vec[] {
    const gap = 104, layers = Math.ceil(count / 9), perLayer = Math.ceil(count / layers);
    const across = Math.ceil(Math.sqrt(perLayer)), rows = Math.ceil(perLayer / across);
    const inside = (value: number, half: number, dice: number) => {
        const room = Math.max(0, half - (dice - 1) * gap / 2 - 60);
        return Math.max(-room, Math.min(room, value));
    };
    const left = inside(x, table.halfWidth, across) - (across - 1) / 2 * gap;
    const bottom = inside(y, table.halfHeight, rows) - (rows - 1) / 2 * gap;
    return Array.from({ length: count }, (_, i) => {
        const place = i % perLayer;
        return [left + place % across * gap, bottom + Math.floor(place / across) * gap, 110 + Math.floor(i / perLayer) * gap];
    });
}

function simulate(types: readonly DieType[], table: Table, launch: Launch, knock: boolean): Throw {
    const world = new World({ gravity: new Vec3(0, 0, -9.8 * 800) });
    const desk = new Material('desk'), wall = new Material('wall'), dice = new Material('dice');
    const contact = (a: Material, b: Material, friction: number, restitution: number) => world.addContactMaterial(new ContactMaterial(a, b,
        { friction, restitution, contactEquationStiffness: 5e7, frictionEquationStiffness: 5e7 }));
    contact(desk, dice, 0.12, 0.45);
    contact(wall, dice, 0, 0.8);
    contact(dice, dice, 0, 0.5);

    const addPlane = (material: Material, x: number, y: number, axis: Vec, angle: number) => {
        const body = new Body({ mass: 0, material, shape: new Plane(), position: new Vec3(x, y, 0) });
        body.quaternion.setFromAxisAngle(new Vec3(...axis), angle);
        world.addBody(body);
    };
    addPlane(desk, 0, 0, [1, 0, 0], 0);
    addPlane(wall, 0, table.halfHeight, [1, 0, 0], Math.PI / 2);
    addPlane(wall, 0, -table.halfHeight, [1, 0, 0], -Math.PI / 2);
    addPlane(wall, table.halfWidth, 0, [0, 1, 0], -Math.PI / 2);
    addPlane(wall, -table.halfWidth, 0, [0, 1, 0], Math.PI / 2);

    const hits: Hit[] = [];
    let time = 0;
    const bodies = types.map((type, i) => {
        const body = new Body({ mass: 300, material: dice, shape: makeBody(DIE_SHAPE[type]), linearDamping: 0.1, angularDamping: 0.1 });
        body.position.set(...launch.spots[i]);
        body.quaternion.set(...launch.rotations[i]);
        // Each die goes its own way a little, and rolls over in the direction it flies.
        const turn = between(-Math.PI / 10, Math.PI / 10), [x, y] = launch.direction;
        const dx = x * Math.cos(turn) - y * Math.sin(turn), dy = x * Math.sin(turn) + y * Math.cos(turn);
        const speed = launch.speed * between(0.85, 1.15), spin = between(13, 18);
        body.velocity.set(dx * speed, dy * speed, -10);
        body.angularVelocity.set(-dy * spin, dx * spin, between(-6, 6));
        body.addEventListener('collide', ({ body: other, contact }: { body: Body; contact: ContactEquation }) => {
            const force = Math.abs(contact.getImpactVelocityAlongNormal());
            if (force > 250) hits.push({ time, strength: Math.min(1, force / 3000), onDie: other.mass > 0 });
        });
        world.addBody(body);
        return body;
    });

    /** Leaning on something, lying on top of another die, or off the table. */
    const liesBadly = (body: Body, i: number) => {
        const shape = DIE_SHAPE[types[i]], { x, y, z } = body.position;
        return topSide(shape, body.quaternion.toArray()).flat < 0.998 || Math.abs(z - SHAPES[shape].height) > 3
            || Math.abs(x) > table.halfWidth || Math.abs(y) > table.halfHeight;
    };

    const frames: Float32Array[] = [];
    let still = 0;
    while (frames.length < MAX_FRAMES && still < STILL_FRAMES) {
        frames.push(Float32Array.from(bodies.flatMap(body => [...body.position.toArray(), ...body.quaternion.toArray()])));
        const resting = bodies.every(body => body.velocity.lengthSquared() < 225 && body.angularVelocity.lengthSquared() < 0.16);
        still = resting ? still + 1 : 0;
        if (knock && still === STILL_FRAMES && frames.length < MAX_FRAMES - 1 / FRAME_TIME) {
            for (const body of bodies.filter(liesBadly)) {
                body.velocity.set(between(-500, 500), between(-500, 500), 700);
                body.angularVelocity.set(between(-8, 8), between(-8, 8), between(-8, 8));
                still = 0;
            }
        }
        for (let i = 0; i < STEPS_PER_FRAME; i++) {
            world.step(STEP);
            time += STEP;
        }
    }
    // From the last recorded frame, not the bodies: they have moved on a step since.
    const last = frames[frames.length - 1];
    const sides = types.map((type, i) => topSide(DIE_SHAPE[type], [...last.subarray(i * STRIDE + 3, i * STRIDE + 7)] as unknown as Rotation).side);
    const { keepClear } = table;
    const inTheWay = keepClear ? bodies.filter(({ position: { x, y } }) =>
        x > keepClear.left - 45 && x < keepClear.right + 45 && y > keepClear.bottom - 45 && y < keepClear.top + 45).length : 0;
    return { frames, hits, sides, badly: bodies.filter(liesBadly).length, inTheWay };
}

/** Throws again, unseen, until every die lies flat on the table and none is in the way. */
export function throwDice(types: readonly DieType[], table: Table, launch: Launch): Throw {
    let best: Throw | undefined;
    for (let tries = 1; tries <= (types.length > MANY_DICE ? 2 : MAX_TRIES) && (!best || best.badly + best.inTheWay > 0); tries++) {
        const result = simulate(types, table, launch, types.length > MANY_DICE || tries === MAX_TRIES);
        if (!best || result.badly < best.badly || (result.badly === best.badly && result.inTheWay < best.inTheWay)) best = result;
    }
    return best!;
}
