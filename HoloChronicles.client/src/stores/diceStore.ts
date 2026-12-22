import { create } from 'zustand';
import { DICE_SURFACES, type DiceSurface } from '@/components/dice/diceSound';
import { changeDice, createPool, rollPool, upgradePool, type DicePool, type DieType, type RolledDie } from '@/domain/dice/dice';

export interface RollRequest {
    /** What is being rolled, such as a skill's name. */
    label: string;
    /** The dice to start with, difficulty included. The player adjusts them in the panel. */
    pool: DicePool;
}

export const CUSTOM_ROLL: RollRequest = { label: 'Custom roll', pool: createPool() };

/** These choices are kept in this browser, like the theme. */
const DICE_3D_KEY = 'dice3d', SOUND_KEY = 'diceSound', SURFACE_KEY = 'diceSurface';

function savedSurface(): DiceSurface {
    const saved = localStorage.getItem(SURFACE_KEY);
    return saved && saved in DICE_SURFACES ? saved as DiceSurface : 'felt';
}

interface DiceState {
    /** What the open roll panel is for; null when it is closed. */
    request: RollRequest | null;
    pool: DicePool;
    /** The last roll of this pool; null until it is rolled or after the pool changes. */
    dice: RolledDie[] | null;
    /** True while the 3D dice are in the air: `dice` is known, but not to be shown yet. */
    rolling: boolean;
    use3d: boolean;
    /** Sound for the 3D dice, and what they sound like they land on. */
    sound: boolean;
    surface: DiceSurface;
    /** Goes up with every roll, so an identical result still shows as a new one. */
    rollCount: number;
    /** Opens the roll panel. Any screen can call this with its own pool. */
    openRoll: (request: RollRequest) => void;
    close: () => void;
    change: (type: DieType, delta: number) => void;
    upgrade: (type: 'ability' | 'difficulty') => void;
    /** Sets the difficulty dice at once, replacing any challenge dice. */
    setDifficulty: (difficulty: number) => void;
    /** Back to the dice the request came with. */
    reset: () => void;
    /** Rolls and shows the result at once. */
    roll: () => void;
    /** Rolls for the 3D dice, which show the result when they `land`. */
    throwDice: () => RolledDie[];
    land: () => void;
    setUse3d: (use3d: boolean) => void;
    setSound: (sound: boolean) => void;
    setSurface: (surface: DiceSurface) => void;
}

const NOT_ROLLED = { dice: null, rolling: false };

/** The roll in progress. Not saved: it belongs to the moment, not to the character. */
export const useDiceStore = create<DiceState>()((set, get) => ({
    request: null,
    pool: createPool(),
    dice: null,
    rolling: false,
    use3d: localStorage.getItem(DICE_3D_KEY) === 'true',
    sound: localStorage.getItem(SOUND_KEY) === 'true',
    surface: savedSurface(),
    rollCount: 0,
    openRoll: request => set({ request, pool: request.pool, ...NOT_ROLLED }),
    close: () => set({ request: null, ...NOT_ROLLED }),
    change: (type, delta) => set(state => ({ pool: changeDice(state.pool, type, delta), ...NOT_ROLLED })),
    upgrade: type => set(state => ({ pool: upgradePool(state.pool, type), ...NOT_ROLLED })),
    setDifficulty: difficulty => set(state => ({ pool: { ...state.pool, difficulty, challenge: 0 }, ...NOT_ROLLED })),
    reset: () => set(state => ({ pool: state.request?.pool ?? createPool(), ...NOT_ROLLED })),
    roll: () => set(state => ({ dice: rollPool(state.pool), rolling: false, rollCount: state.rollCount + 1 })),
    throwDice: () => {
        const dice = rollPool(get().pool);
        set(state => ({ dice, rolling: true, rollCount: state.rollCount + 1 }));
        return dice;
    },
    land: () => set({ rolling: false }),
    setUse3d: use3d => {
        localStorage.setItem(DICE_3D_KEY, String(use3d));
        // Dice in the air go away with the tray, so their result shows right away.
        set({ use3d, rolling: false });
    },
    setSound: sound => {
        localStorage.setItem(SOUND_KEY, String(sound));
        set({ sound });
    },
    setSurface: surface => {
        localStorage.setItem(SURFACE_KEY, surface);
        set({ surface });
    },
}));
