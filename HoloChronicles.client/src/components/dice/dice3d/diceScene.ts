/**
 * The 3D dice on the screen. They wait in the tray of the roll panel, fly across the whole window when thrown, and fade
 * away after landing. Everything is drawn on one see-through canvas over the page, which lets clicks through.
 *
 * It never decides a result: `onThrow` returns the rolled dice, and the dice land showing them.
 */
import * as THREE from 'three';
import { FACES, type DieType, type RolledDie } from '@/domain/dice/dice';
import type { Hit } from '../diceSound';
import { createDieGeometries, createDieMaterial, createGlowTexture, layFlat, turnToFace } from './diceMesh';
import { DIE_SHAPE, SIDE_FACES, type Rotation } from './shapes';
import { FRAME_TIME, STRIDE, startSpots, throwDice, type Table, type Throw } from './throwDice';

interface SceneOptions {
    /** Where the dice wait. */
    tray: HTMLElement;
    /** The panel around it, which the dice leave readable when they can. */
    panel: HTMLElement;
    /** The dice leave the tray: roll now, and return the result in the order of `setDice`. */
    onThrow: () => RolledDie[];
    /** A die hits the table, a wall or another die. */
    onHit: (hit: Hit) => void;
    /** All dice have landed. */
    onLand: () => void;
}

export interface DiceScene {
    /** Puts these dice in the tray, and takes away any that are still on the table. */
    setDice: (types: DieType[]) => void;
    /** Throws the dice from the tray. */
    roll: () => void;
    dispose: () => void;
}

/** Seconds. */
const LIFT = 0.25, STAY = 1.8, STAY_RARE = 2.8, FADE = 0.8, APPEAR = 0.25, POP = 0.5;
const VIEW_ANGLE = 14;
/** The largest a die in the tray gets, compared with the same die on the table. */
const TRAY_SCALE = 0.75;
const SLOW = 250;

const isRare = (die: RolledDie) => FACES[die.type][die.face].some(symbol => symbol === 'triumph' || symbol === 'despair');

/** Dice wait at an angle, so that they don't look like a result. */
function waiting(type: DieType) {
    const symbols = SIDE_FACES[type].map(face => FACES[type][face].length);
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0.45, 0.2))
        .multiply(layFlat(DIE_SHAPE[type], symbols.indexOf(Math.max(...symbols))));
}

type Phase =
    | { name: 'tray'; time: number }
    /** In the hand, or lifted for a moment by the Roll button when there is no pointer. */
    | { name: 'held'; time: number; x: number; y: number; axes: THREE.Vector3[]; pointer?: number; trail: Point[]; start: Point }
    | { name: 'rolling'; time: number; thrown: Throw; hits: Hit[]; dice: RolledDie[]; turns: THREE.Quaternion[] }
    | { name: 'landed'; time: number; dice: RolledDie[]; glows: (THREE.Mesh | null)[] };

interface Point { x: number; y: number; time: number }

export function createDiceScene({ tray, panel, onThrow, onHit, onLand }: SceneOptions): DiceScene {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.className = 'dice-canvas';
    renderer.domElement.ariaHidden = 'true';
    document.body.append(renderer.domElement);

    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(VIEW_ANGLE);
    // Together the two lights give a side that faces straight up exactly its own colour.
    const lampFrom = new THREE.Vector3(-0.42, 0.5, 1).normalize();
    const lamp = new THREE.DirectionalLight('#fff', Math.PI / 2 / lampFrom.z);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.radius = 4;
    lamp.shadow.normalBias = 1.5;
    const shadows = new THREE.ShadowMaterial({ opacity: 0 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadows);
    floor.receiveShadow = true;
    scene.add(new THREE.AmbientLight('#fff', Math.PI / 2), lamp, floor);

    const geometries = createDieGeometries(), glowShape = new THREE.PlaneGeometry(170, 170);
    const materials = new Map<DieType, THREE.MeshLambertMaterial>();
    const material = (type: DieType) => {
        if (!materials.has(type)) materials.set(type, createDieMaterial(type, renderer.capabilities.getMaxAnisotropy()));
        return materials.get(type)!;
    };

    let types: DieType[] = [], meshes: THREE.Mesh[] = [];
    let phase: Phase = { name: 'tray', time: 0 };
    /** Pixels per table unit, and the size of the table: the whole window. */
    let zoom = 1, table: Table = { halfWidth: 1, halfHeight: 1 };
    let frameRequest = 0, before = 0;

    const draw = () => renderer.render(scene, camera);

    function setOpacity(opacity: number) {
        materials.forEach(item => { item.opacity = opacity; });
        shadows.opacity = 0.4 * opacity;
        if (phase.name === 'landed') phase.glows.forEach(glow => { if (glow) (glow.material as THREE.MeshBasicMaterial).opacity = opacity; });
    }

    /** The place on the table that shows at this pixel for something at height z: higher things look further from the middle. */
    function toTable(x: number, y: number, z = 0) {
        const nearer = 1 - z / camera.position.z;
        return { x: (x - innerWidth / 2) / zoom * nearer, y: (innerHeight / 2 - y) / zoom * nearer };
    }

    function fitWindow() {
        // The dice grow with the page: --spacing is 4px on a normal window.
        zoom = 0.85 * Math.max(1, Math.min(innerWidth / 1920, innerHeight / 950));
        const halfWidth = innerWidth / 2 / zoom, halfHeight = innerHeight / 2 / zoom;
        renderer.setSize(innerWidth, innerHeight);
        camera.aspect = innerWidth / innerHeight;
        camera.position.z = halfHeight / Math.tan(VIEW_ANGLE * Math.PI / 360);
        camera.near = 100;
        camera.far = camera.position.z + 100;
        camera.updateProjectionMatrix();
        floor.scale.set(halfWidth * 2.2, halfHeight * 2.2, 1);
        const far = Math.hypot(halfWidth, halfHeight) + 100;
        lamp.position.copy(lampFrom).multiplyScalar(far * 2);
        Object.assign(lamp.shadow.camera, { left: -far, right: far, top: far, bottom: -far, near: 10, far: far * 4 });
        lamp.shadow.camera.updateProjectionMatrix();
        table = { halfWidth: halfWidth * 0.97, halfHeight: halfHeight * 0.97 };
    }

    /** Rows that fill the tray, with the dice as large as they fit. */
    function placeInTray() {
        const box = tray.getBoundingClientRect(), count = meshes.length, gap = 104 * zoom;
        let best = { size: 0, perRow: 1 };
        for (let rows = 1; rows <= count; rows++) {
            const perRow = Math.ceil(count / rows);
            const size = Math.min(TRAY_SCALE, (box.width - 8) / (perRow * gap), (box.height - 8) / (rows * gap));
            if (size > best.size) best = { size, perRow };
        }
        const { size, perRow } = best, rows = Math.ceil(count / perRow), height = 50 * size;
        meshes.forEach((mesh, i) => {
            const row = Math.floor(i / perRow), inRow = Math.min(perRow, count - row * perRow);
            const at = toTable(box.left + box.width / 2 + (i % perRow - (inRow - 1) / 2) * gap * size,
                box.top + box.height / 2 + (row - (rows - 1) / 2) * gap * size, height);
            mesh.position.set(at.x, at.y, height);
            mesh.quaternion.copy(waiting(types[i]));
            mesh.scale.setScalar(size);
        });
    }

    function backToTray() {
        if (phase.name === 'landed') phase.glows.forEach(glow => glow && removeGlow(glow));
        phase = { name: 'tray', time: 0 };
        placeInTray();
        setOpacity(0);
        run();
    }

    function removeGlow(glow: THREE.Mesh) {
        const { map } = glow.material as THREE.MeshBasicMaterial;
        map?.dispose();
        (glow.material as THREE.Material).dispose();
        scene.remove(glow);
    }

    function pickUp(at: Point, pointer?: number) {
        phase = { name: 'held', time: 0, x: at.x, y: at.y, pointer, start: at, trail: [at], axes: types.map(() => new THREE.Vector3().randomDirection()) };
        setOpacity(1);
        run();
    }

    function launch(from: { x: number; y: number }, direction: [number, number], speed: number) {
        const dice = onThrow();
        const thrown = throwDice(types, { ...table, keepClear: panelOnTable() }, {
            direction, speed: Math.max(900, Math.min(4500, speed)),
            spots: startSpots(types.length, from.x, from.y, table), rotations: meshes.map(mesh => mesh.quaternion.toArray() as Rotation),
        });
        meshes.forEach(mesh => mesh.scale.setScalar(1));
        setOpacity(1);
        phase = { name: 'rolling', time: 0, thrown, hits: [...thrown.hits], dice, turns: dice.map((die, i) => turnToFace(die.type, die.face, thrown.sides[i])) };
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) land(); else run();
    }

    function panelOnTable() {
        const box = panel.getBoundingClientRect(), topLeft = toTable(box.left, box.top), bottomRight = toTable(box.right, box.bottom);
        return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y };
    }

    /** From where the dice are to somewhere in the middle of the page beside the panel. */
    function launchToMiddle(from: { x: number; y: number }) {
        const aim = toTable(panel.getBoundingClientRect().left * (0.2 + Math.random() * 0.4), innerHeight * (0.3 + Math.random() * 0.4));
        const x = aim.x - from.x, y = aim.y - from.y;
        const distance = Math.hypot(x, y) || 1;
        launch(from, [x / distance, y / distance], distance * (2.2 + Math.random() * 0.8));
    }

    function showThrow({ thrown, turns }: Phase & { name: 'rolling' }, time: number) {
        const { frames } = thrown, at = Math.min(time / FRAME_TIME, frames.length - 1), index = Math.floor(at);
        const frame = frames[index], next = frames[Math.min(index + 1, frames.length - 1)];
        meshes.forEach((mesh, i) => {
            mesh.position.fromArray(frame, i * STRIDE).lerp(new THREE.Vector3().fromArray(next, i * STRIDE), at - index);
            mesh.quaternion.fromArray(frame, i * STRIDE + 3).slerp(new THREE.Quaternion().fromArray(next, i * STRIDE + 3), at - index).multiply(turns[i]);
        });
    }

    function land() {
        if (phase.name !== 'rolling') return;
        showThrow(phase, Infinity);
        const { dice } = phase, glowColour = getComputedStyle(document.documentElement).getPropertyValue('--primary');
        const glows = dice.map((die, i) => {
            if (!isRare(die)) return null;
            const glow = new THREE.Mesh(glowShape, new THREE.MeshBasicMaterial({ map: createGlowTexture(glowColour), transparent: true, depthWrite: false }));
            glow.position.copy(meshes[i].position).setZ(1);
            scene.add(glow);
            return glow;
        });
        phase = { name: 'landed', time: 0, dice, glows };
        onLand();
        run();
    }

    function step(seconds: number) {
        phase.time += seconds;
        if (phase.name === 'tray') setOpacity(Math.min(1, phase.time / APPEAR));
        else if (phase.name === 'held') {
            const spots = startSpots(meshes.length, phase.x, phase.y, table), { axes } = phase, pull = 1 - Math.exp(-seconds * 22);
            meshes.forEach((mesh, i) => {
                mesh.position.lerp(new THREE.Vector3(...spots[i]), pull);
                mesh.scale.lerp(new THREE.Vector3(1, 1, 1), pull);
                mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axes[i], seconds * 9)).normalize();
            });
            if (phase.pointer === undefined && phase.time >= LIFT) launchToMiddle(phase);
        } else if (phase.name === 'rolling') {
            while (phase.hits.length && phase.hits[0].time <= phase.time) onHit(phase.hits.shift()!);
            if (phase.time >= (phase.thrown.frames.length - 1) * FRAME_TIME) land(); else showThrow(phase, phase.time);
        } else {
            // A Triumph or Despair jumps up for a moment and keeps a glow, like in the flat result.
            const { glows, time } = phase, pop = 1 + 0.35 * Math.sin(Math.PI * Math.min(1, time / POP));
            glows.forEach((glow, i) => {
                if (!glow) return;
                meshes[i].scale.setScalar(pop);
                glow.scale.setScalar(Math.min(1, time / POP * 2) * pop);
            });
            const stay = glows.some(Boolean) ? STAY_RARE : STAY;
            if (time >= stay + FADE) backToTray(); else if (time > stay) setOpacity(1 - (time - stay) / FADE);
        }
    }

    const isStill = () => phase.name === 'tray' && phase.time >= APPEAR;

    function run() {
        if (frameRequest) return;
        before = performance.now();
        const next = (now: number) => {
            step(Math.min(0.05, Math.max(0, now - before) / 1000));
            before = now;
            draw();
            frameRequest = isStill() ? 0 : requestAnimationFrame(next);
        };
        frameRequest = requestAnimationFrame(next);
    }

    const pointOf = (event: PointerEvent): Point => ({ ...toTable(event.clientX, event.clientY, 110), time: event.timeStamp });

    const onDown = (event: PointerEvent) => {
        if (event.button !== 0 || phase.name !== 'tray' || !meshes.length) return;
        event.preventDefault();
        panel.focus(); // so that Escape works, as after a click elsewhere in the panel
        tray.setPointerCapture(event.pointerId);
        pickUp(pointOf(event), event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
        if (phase.name !== 'held' || phase.pointer !== event.pointerId) return;
        const at = pointOf(event);
        phase.x = at.x;
        phase.y = at.y;
        phase.trail = [...phase.trail.filter(point => at.time - point.time < 90), at];
    };
    const onUp = (event: PointerEvent) => {
        if (phase.name !== 'held' || phase.pointer !== event.pointerId) return;
        const at = pointOf(event), { start, trail } = phase;
        const from = trail.find(point => at.time - point.time < 90) ?? at, seconds = Math.max(0.016, (at.time - from.time) / 1000);
        const x = (at.x - from.x) / seconds, y = (at.y - from.y) / seconds, speed = Math.hypot(x, y);
        const box = tray.getBoundingClientRect();
        const overTray = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        const isClick = at.time - start.time < 300 && Math.hypot(at.x - start.x, at.y - start.y) < 10;
        if (isClick) phase.pointer = undefined; // the same as the Roll button
        else if (speed >= SLOW) launch(at, [x / speed, y / speed], speed);
        else if (overTray) backToTray(); // put back without rolling
        else launchToMiddle(at);
    };
    const onCancel = (event: PointerEvent) => { if (phase.name === 'held' && phase.pointer === event.pointerId) backToTray(); };
    /** A click anywhere takes the landed dice away at once. It still does what it was meant to do on the page. */
    const onAnyDown = () => { if (phase.name === 'landed') backToTray(); };
    /** Escape puts dice in the hand back, without closing the panel. */
    const onKey = (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || phase.name !== 'held' || phase.pointer === undefined) return;
        event.stopPropagation();
        backToTray();
    };
    const onLayout = () => { if (isStill()) { placeInTray(); draw(); } else if (phase.name === 'tray') placeInTray(); };
    const onResize = () => {
        // The table changed under the dice: end the throw with its result.
        land();
        fitWindow();
        backToTray();
    };

    const events = new AbortController(), { signal } = events;
    tray.addEventListener('pointerdown', onDown, { signal });
    tray.addEventListener('pointermove', onMove, { signal });
    tray.addEventListener('pointerup', onUp, { signal });
    tray.addEventListener('pointercancel', onCancel, { signal });
    window.addEventListener('pointerdown', onAnyDown, { signal, capture: true });
    window.addEventListener('keydown', onKey, { signal, capture: true });
    window.addEventListener('resize', onResize, { signal });
    window.addEventListener('scroll', onLayout, { signal, capture: true });
    const layout = new ResizeObserver(onLayout);
    layout.observe(tray);
    // The panel hangs from the bottom of the window, so the tray moves when the panel grows.
    layout.observe(panel);

    fitWindow();

    return {
        setDice(next) {
            meshes.forEach(mesh => scene.remove(mesh));
            types = next;
            meshes = types.map(type => {
                const mesh = new THREE.Mesh(geometries[DIE_SHAPE[type]], material(type));
                mesh.castShadow = mesh.receiveShadow = true;
                scene.add(mesh);
                return mesh;
            });
            const wasStill = isStill();
            backToTray();
            // Adding a die to a still tray should not make the others blink.
            if (wasStill) { phase.time = APPEAR; setOpacity(1); }
        },
        roll() {
            if (phase.name === 'landed') backToTray();
            if (phase.name !== 'tray' || !meshes.length) return;
            const box = tray.getBoundingClientRect();
            pickUp({ ...toTable(box.left + box.width / 2, box.top + box.height / 2, 110), time: 0 });
        },
        dispose() {
            events.abort();
            layout.disconnect();
            cancelAnimationFrame(frameRequest);
            if (phase.name === 'landed') phase.glows.forEach(glow => glow && removeGlow(glow));
            materials.forEach(item => { item.map?.dispose(); item.dispose(); });
            [...Object.values(geometries), glowShape, floor.geometry, shadows].forEach(item => item.dispose());
            renderer.dispose();
            renderer.forceContextLoss();
            renderer.domElement.remove();
        },
    };
}
