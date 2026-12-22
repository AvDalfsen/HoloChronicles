import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { listDice, poolSize } from '@/domain/dice/dice';
import { useDiceStore } from '@/stores/diceStore';
import { DICE_SURFACES, playHit, prepareDiceSound, previewDiceSound, type DiceSurface } from './diceSound';
import type { DiceScene } from './dice3d/diceScene';

/** Working out a throw takes longer with every die, so larger pools are rolled flat. */
const MAX_3D_DICE = 20;

export interface DiceTrayHandle {
    /** Throws the dice. False when it can't, such as with too many dice: roll without them then. */
    roll: () => boolean;
}

/** The tray in the roll panel where the 3D dice wait to be picked up. The 3D code is only downloaded when this is shown. */
export function DiceTray3d({ ref }: { ref: Ref<DiceTrayHandle> }) {
    const pool = useDiceStore(state => state.pool);
    const isRolled = useDiceStore(state => state.dice !== null);
    const trayRef = useRef<HTMLDivElement>(null);
    const [scene, setScene] = useState<DiceScene | null>(null);
    const [failed, setFailed] = useState(false);
    const count = poolSize(pool), fits = count <= MAX_3D_DICE;

    useEffect(() => {
        let current: DiceScene | null = null, closed = false;
        import('./dice3d/diceScene').then(({ createDiceScene }) => {
            const tray = trayRef.current;
            if (closed || !tray) return;
            const { throwDice, land } = useDiceStore.getState();
            current = createDiceScene({
                tray, panel: tray.closest<HTMLElement>('.roll-panel') ?? tray, onLand: land,
                onThrow() {
                    const { sound, surface } = useDiceStore.getState();
                    if (sound) void prepareDiceSound(surface);
                    return throwDice();
                },
                onHit(hit) {
                    const { sound, surface } = useDiceStore.getState();
                    if (sound) playHit(surface, hit);
                },
            });
            setScene(current);
            const { sound, surface } = useDiceStore.getState();
            if (sound) void prepareDiceSound(surface);
        }).catch(error => {
            console.error('The 3D dice could not start', error);
            if (!closed) setFailed(true);
        });
        return () => {
            closed = true;
            current?.dispose();
            setScene(null);
        };
    }, []);

    // New dice in the tray when the pool changes, and when the last roll is cleared. Not when a throw starts.
    const shownPool = useRef<{ scene: DiceScene; pool: typeof pool } | null>(null);
    useEffect(() => {
        if (!scene || (isRolled && shownPool.current?.scene === scene && shownPool.current.pool === pool)) return;
        shownPool.current = { scene, pool };
        scene.setDice(fits ? listDice(pool) : []);
    }, [scene, pool, isRolled, fits]);

    useImperativeHandle(ref, () => ({
        roll() {
            if (!scene || !fits) return false;
            scene.roll();
            return true;
        },
    }), [scene, fits]);

    const message = failed ? 'This browser can’t show 3D dice. Roll uses the flat dice instead.'
        : count === 0 ? 'Add dice below'
        : !fits ? `The 3D dice go up to ${MAX_3D_DICE}. Roll uses the flat dice for this pool.`
        : !scene ? 'Getting the dice…' : null;
    return <div ref={trayRef} className={message ? 'dice-tray' : 'dice-tray dice-tray-ready'}
        title={message ? undefined : 'Pick up the dice and throw them across the screen'}>
        {message && <p className="hint">{message}</p>}
    </div>;
}

/** Sound on or off, and which. Picking one plays a short sample. */
export function DiceSoundSettings() {
    const { sound, surface, setSound, setSurface } = useDiceStore();
    return <div className="flex min-h-9 items-center gap-3 text-sm">
        <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="w-4 h-4 accent-primary" checked={sound} onChange={event => {
                setSound(event.target.checked);
                if (event.target.checked) void previewDiceSound(surface);
            }} />
            Sound
        </label>
        {sound && <select aria-label="Type of sound" className="input py-1.5" value={surface} onChange={event => {
            const picked = event.target.value as DiceSurface;
            setSurface(picked);
            void previewDiceSound(picked);
        }}>
            {Object.entries(DICE_SURFACES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>}
    </div>;
}
