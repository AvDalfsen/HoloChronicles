/** The sound of the 3D dice: recordings from Major's 3D Dice (see assets/sounds/dice/README.txt). */

export const DICE_SURFACES = { felt: 'Felt mat', table: 'Wooden table', tray: 'Wooden tray' } as const;
export type DiceSurface = keyof typeof DICE_SURFACES;

/** One knock during a throw. */
export interface Hit {
    /** Seconds after the start of the throw. */
    time: number;
    /** From 0, barely touching, to 1. */
    strength: number;
    /** Against another die, instead of the table. */
    onDie: boolean;
}

const FILES = import.meta.glob<string>('@/assets/sounds/dice/*.wav', { eager: true, query: '?url', import: 'default' });
const VOLUME = 0.7;
/** Seconds. Hits closer together than this sound like one. */
const MIN_GAP = 0.012;

let audio: { context: AudioContext; output: AudioNode } | null = null;
const recordings = new Map<string, AudioBuffer[]>();
const loading = new Map<string, Promise<void>>();
let lastHit = 0;

function getAudio() {
    if (!audio) {
        const context = new AudioContext();
        // Keeps many hits at once from getting too loud.
        const output = new DynamicsCompressorNode(context);
        output.connect(context.destination);
        audio = { context, output };
    }
    return audio;
}

function load(kind: 'dice' | DiceSurface) {
    if (!loading.has(kind)) {
        const files = Object.entries(FILES).filter(([path]) => new RegExp(`/${kind}\\d+\\.wav$`).test(path));
        loading.set(kind, Promise.all(files.map(async ([, url]) => getAudio().context.decodeAudioData(await (await fetch(url)).arrayBuffer())))
            .then(buffers => { recordings.set(kind, buffers); })
            // Without its sound a throw is still fine. The next one tries again.
            .catch(error => { loading.delete(kind); console.warn('A dice sound could not load', error); }));
    }
    return loading.get(kind)!;
}

/** Gets the sounds ready. Browsers keep sound off until the first click, so a throw calls this again. */
export async function prepareDiceSound(surface: DiceSurface) {
    void getAudio().context.resume();
    await Promise.all([load('dice'), load(surface)]);
}

export function playHit(surface: DiceSurface, { strength, onDie }: Omit<Hit, 'time'>) {
    const list = recordings.get(onDie ? 'dice' : surface);
    const { context, output } = getAudio();
    if (!list?.length || context.currentTime - lastHit < MIN_GAP) return;
    lastHit = context.currentTime;
    const source = new AudioBufferSourceNode(context, {
        buffer: list[Math.floor(Math.random() * list.length)], playbackRate: 0.92 + Math.random() * 0.16,
    });
    // A soft hit is duller as well as quieter. Dice against dice were recorded much sharper, so they are held back.
    const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: onDie ? 3000 + strength * 2500 : 1800 + strength * 7000, Q: 0.5 });
    const gain = new GainNode(context, { gain: VOLUME * (onDie ? 0.5 : 1) * (0.1 + 0.9 * strength) });
    source.connect(filter).connect(gain).connect(output);
    source.start();
}

/** Three hits, from hard to soft, to hear what was picked. */
export async function previewDiceSound(surface: DiceSurface) {
    await prepareDiceSound(surface);
    [1, 0.55, 0.25].forEach((strength, i) => setTimeout(() => playHit(surface, { strength, onDie: false }), i * 170));
}
