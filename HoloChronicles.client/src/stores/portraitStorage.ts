import { openBrowserStore } from '@/lib/browserDatabase';
import { newRandomId } from '@/lib/randomId';

// Portraits are stored apart from the characters, because a few of them would fill localStorage. A character holds the id
// of its portrait. A new portrait gets a new id, so another tab with the same character notices the change.
const runRequest = openBrowserStore('HoloChronicles-portraits', 'portraits');

/** The bytes rather than a Blob, which not every browser stores reliably. */
interface StoredPortrait {
    type: string;
    bytes: ArrayBuffer;
}

/** The longest side of a stored portrait, in pixels. Larger art is scaled down to it. */
const MAX_SIDE = 2048;

/** A problem with a picture, explained to the player. */
export class PortraitError extends Error {}

/** Store a picture. Answers its id. */
export async function savePortrait(file: Blob): Promise<string> {
    const picture = await compress(file);
    const stored: StoredPortrait = { type: picture.type, bytes: await picture.arrayBuffer() };
    const id = newRandomId();
    try {
        await runRequest('readwrite', store => store.put(stored, id));
    } catch (error) {
        console.error('The portrait couldn\'t be stored:', error);
        throw new PortraitError('The browser couldn\'t store this picture. Its storage may be full or turned off.');
    }
    return id;
}

/** Null when this browser doesn't have it. */
export async function loadPortrait(id: string): Promise<Blob | null> {
    try {
        const stored = await runRequest<StoredPortrait | undefined>('readonly', store => store.get(id));
        return stored ? new Blob([stored.bytes], { type: stored.type }) : null;
    } catch (error) {
        console.warn('The portrait can\'t be read:', error);
        return null;
    }
}

export async function deletePortrait(id: string): Promise<void> {
    try {
        await runRequest('readwrite', store => store.delete(id));
    } catch (error) {
        console.warn('The portrait couldn\'t be deleted:', error);
    }
}

/**
 * The picture as WebP, no larger than MAX_SIDE. Drawing it again also leaves out what a camera hides in a file, such as
 * where a photo was taken.
 */
async function compress(file: Blob): Promise<Blob> {
    let image: ImageBitmap;
    try {
        image = await createImageBitmap(file);
    } catch {
        throw new PortraitError('This file can\'t be opened as a picture. Try a PNG, JPEG, WebP or BMP file.');
    }
    try {
        const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new PortraitError('The browser couldn\'t read this picture.');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const webp = await encode(canvas, 'image/webp');
        if (webp?.type === 'image/webp') return webp;

        // Safari can't write WebP. JPEG has no transparency, so what was transparent becomes white instead of black.
        context.globalCompositeOperation = 'destination-over';
        context.fillStyle = 'white';
        context.fillRect(0, 0, canvas.width, canvas.height);
        const jpeg = await encode(canvas, 'image/jpeg');
        if (!jpeg) throw new PortraitError('The browser couldn\'t read this picture.');
        return jpeg;
    } finally {
        image.close();
    }
}

const encode = (canvas: HTMLCanvasElement, type: string) =>
    new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.88));
