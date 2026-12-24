import { openBrowserStore } from '@/lib/browserDatabase';
import { newRandomId } from '@/lib/randomId';

// The OggDude files that characters were imported from, without the portrait. An export needs them for everything that
// the app doesn't support yet. They are stored apart from the characters because they can be a few megabytes.
const runRequest = openBrowserStore('HoloChronicles-oggdude', 'files');

/** Store a file. Answers its id, and fails when the browser refuses. */
export async function saveOggDudeFile(xml: string): Promise<string> {
    const id = newRandomId();
    await runRequest('readwrite', store => store.put(xml, id));
    return id;
}

/** Undefined when this browser doesn't have it. */
export async function loadOggDudeFile(id: string): Promise<string | undefined> {
    try {
        return await runRequest<string | undefined>('readonly', store => store.get(id));
    } catch (error) {
        console.warn('The imported file can\'t be read:', error);
        return undefined;
    }
}

export async function deleteOggDudeFile(id: string): Promise<void> {
    try {
        await runRequest('readwrite', store => store.delete(id));
    } catch (error) {
        console.warn('The imported file couldn\'t be deleted:', error);
    }
}
