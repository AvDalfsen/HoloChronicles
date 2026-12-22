/** How the 3D dice look: their rounded shapes, and their sides drawn with the app's own symbols and die colours. */
import * as THREE from 'three';
import successSvg from '@/assets/swrpg-icons/SVG/swrpg-success.svg?raw';
import failureSvg from '@/assets/swrpg-icons/SVG/swrpg-failure.svg?raw';
import advantageSvg from '@/assets/swrpg-icons/SVG/swrpg-advantage.svg?raw';
import threatSvg from '@/assets/swrpg-icons/SVG/swrpg-threat.svg?raw';
import triumphSvg from '@/assets/swrpg-icons/SVG/swrpg-triumph.svg?raw';
import despairSvg from '@/assets/swrpg-icons/SVG/swrpg-despair.svg?raw';
import { FACES, type DieSymbol, type DieType } from '@/domain/dice/dice';
import { DIE_SHAPE, SHAPES, SIDE_FACES, add, cross, dot, length, scale, subtract, type Shape, type ShapeName, type Vec } from './shapes';

const SYMBOL_SVGS: Partial<Record<DieSymbol, string>> = {
    success: successSvg, failure: failureSvg, advantage: advantageSvg, threat: threatSvg, triumph: triumphSvg, despair: despairSvg,
};

/** Each die type has one sheet with all its sides on it, in squares. The last square stays empty: the rounded edges take their colour there. */
const COLUMNS = 4, ROWS = 4, SQUARE = 256;
const EMPTY: [number, number] = [(COLUMNS - 0.5) / COLUMNS, 0.5 / ROWS];
/** From the middle of a side to its corner, as a part of a square. */
const REACH = 0.46;
/** How much smaller the flat part of a side is than the side itself. The rest is the rounded edge. */
const FLAT_PART = 0.9;

function drawSymbol(ctx: CanvasRenderingContext2D, symbol: DieSymbol, x: number, y: number, size: number) {
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 32, size / 32);
    const svg = SYMBOL_SVGS[symbol];
    if (svg) {
        for (const [, path] of svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)) ctx.fill(new Path2D(path));
    } else {
        // The Force sides: an open circle for light, a filled one for dark.
        ctx.beginPath();
        ctx.arc(16, 16, symbol === 'light' ? 9.5 : 11, 0, 2 * Math.PI);
        ctx.lineWidth = 3;
        if (symbol === 'light') ctx.stroke(); else ctx.fill();
    }
    ctx.restore();
}

/** The die's colours, as index.css gives them to the flat dice (.die-…). */
function dieColours(type: DieType) {
    const probe = document.createElement('span');
    probe.className = `die die-${type}`;
    document.body.append(probe);
    const { fill, color } = getComputedStyle(probe);
    probe.remove();
    // Pure black shows no light or shade, so the die would lose its shape.
    return { die: type === 'setback' ? '#222427' : fill, symbol: color };
}

export function createDieMaterial(type: DieType, anisotropy: number): THREE.MeshLambertMaterial {
    const canvas = document.createElement('canvas');
    canvas.width = SQUARE * COLUMNS;
    canvas.height = SQUARE * ROWS;
    const ctx = canvas.getContext('2d')!, colours = dieColours(type);
    ctx.fillStyle = colours.die;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = ctx.strokeStyle = colours.symbol;

    const cornerCount = SHAPES[DIE_SHAPE[type]].sides[0].ring.length, isTriangle = cornerCount === 3;
    /** From the middle of a side to its nearest edge. */
    const room = SQUARE * REACH * Math.cos(Math.PI / cornerCount);
    SIDE_FACES[type].forEach((face, side) => {
        const x = (side % COLUMNS + 0.5) * SQUARE, y = (Math.floor(side / COLUMNS) + 0.5) * SQUARE, symbols = FACES[type][face];
        // Except on the Force die, where one pip is as large as each of two.
        if (symbols.length === 1) drawSymbol(ctx, symbols[0], x, y, room * (type === 'force' ? 0.96 : 1.72));
        // A triangle is widest at the bottom, so its pair sits a little lower.
        else symbols.forEach((symbol, i) => drawSymbol(ctx, symbol, x + (i - 0.5) * room * (isTriangle ? 1.12 : 0.92),
            y + (isTriangle ? room * 0.32 : 0), room * (isTriangle ? 1.1 : 0.96)));
    });
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = anisotropy;
    return new THREE.MeshLambertMaterial({ map, transparent: true });
}

/** Flat sides, with strips between them that shade from one side to the next, which look like rounded edges. */
function buildGeometry(shape: Shape): THREE.BufferGeometry {
    const positions: number[] = [], normals: number[] = [], uvs: number[] = [];
    const inset = (side: number, corner: number) => {
        const { centre } = shape.sides[side];
        return add(centre, scale(subtract(shape.corners[corner], centre), FLAT_PART));
    };
    /** A flat piece with any number of corners, facing outwards. Each corner is lit like the side it belongs to. */
    const addPiece = (points: Vec[], sideOf: (i: number) => number, uvOf: (i: number) => [number, number]) => {
        const order = points.map((_, i) => i);
        if (dot(cross(subtract(points[1], points[0]), subtract(points[2], points[1])), points.reduce(add)) < 0) order.reverse();
        for (let i = 1; i < order.length - 1; i++) {
            for (const corner of [order[0], order[i], order[i + 1]]) {
                positions.push(...points[corner]);
                normals.push(...shape.sides[sideOf(corner)].normal);
                uvs.push(...uvOf(corner));
            }
        }
    };

    shape.sides.forEach(({ ring, centre, normal, up }, side) => {
        const reach = length(subtract(shape.corners[ring[0]], centre)), right = cross(up, normal);
        const points = ring.map(corner => inset(side, corner));
        addPiece(points, () => side, i => {
            const from = subtract(points[i], centre);
            const u = 0.5 + dot(from, right) / reach * REACH, v = 0.5 + dot(from, up) / reach * REACH;
            return [(side % COLUMNS + u) / COLUMNS, 1 - (Math.floor(side / COLUMNS) + 1 - v) / ROWS];
        });
        ring.forEach((corner, i) => {
            const next = ring[(i + 1) % ring.length];
            const other = shape.sides.findIndex((item, index) => index > side && item.ring.includes(corner) && item.ring.includes(next));
            if (other > 0) addPiece([inset(side, corner), inset(side, next), inset(other, next), inset(other, corner)],
                k => k < 2 ? side : other, () => EMPTY);
        });
    });
    shape.corners.forEach((point, corner) => {
        const around = shape.sides.map((_, side) => side).filter(side => shape.sides[side].ring.includes(corner));
        // In order around the corner, so that the pieces join up.
        const ahead = cross(point, shape.sides[around[0]].centre), across = cross(ahead, point);
        const angle = (side: number) => Math.atan2(dot(shape.sides[side].centre, ahead) / length(ahead), dot(shape.sides[side].centre, across) / length(across));
        around.sort((a, b) => angle(a) - angle(b));
        addPiece(around.map(side => inset(side, corner)), i => around[i], () => EMPTY);
    });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return geometry;
}

export const createDieGeometries = () => Object.fromEntries((Object.keys(SHAPES) as ShapeName[])
    .map(name => [name, buildGeometry(SHAPES[name])])) as Record<ShapeName, THREE.BufferGeometry>;

/** A soft round glow in any CSS colour. */
export function createGlowTexture(colour: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d')!, shade = ctx.createRadialGradient(64, 64, 20, 64, 64, 64);
    shade.addColorStop(0, '#000');
    shade.addColorStop(0.45, '#000c');
    shade.addColorStop(1, '#0000');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 128, 128);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

/** The rotation that lays a side on top with its symbols upright. */
export function layFlat(shape: ShapeName, side: number): THREE.Quaternion {
    const { up, normal } = SHAPES[shape].sides[side];
    const [x, y, z] = [cross(up, normal), up, normal].map(axis => new THREE.Vector3(...axis));
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).invert();
}

/**
 * Turns the drawn die inside its physical shape, so that a rolled face sits where the side that landed on top is. The
 * shapes are regular, so the die looks the same from outside, and its sides keep their real places.
 */
export function turnToFace(type: DieType, face: number, landedSide: number): THREE.Quaternion {
    const shape = DIE_SHAPE[type];
    return layFlat(shape, landedSide).invert().multiply(layFlat(shape, SIDE_FACES[type].indexOf(face)));
}
