import { recalculateTotalCharacteristic } from '@/domain/character/derivedStats';
import { readOggDudeFile, writeOggDudeFile, type OggDudeDefinitions } from '@/domain/character/oggDudeFile';
import { NO_EQUIPMENT_STATS } from '@/domain/equipment/totals';
import { downloadFile } from '@/lib/download';
import { newRandomId } from '@/lib/randomId';
import type { Character } from '@/types/character';
import type { AttachmentDefinition } from '@/types/equipment';
import type { Talent } from '@/types/talent';
import { addCharacter, SAVE_VERSION, upgradeCharacter } from './characterStorage';
import { deleteOggDudeFile, loadOggDudeFile, saveOggDudeFile } from './oggDudeStorage';
import { deletePortrait, loadPortrait, PortraitError, restorePortrait, toPng } from './portraitStorage';

/** Let the browser save the character as a file for OggDude's generator. Answers what's missing from the file. */
export async function exportCharacter(character: Character, definitions: OggDudeDefinitions): Promise<string | null> {
    const missing: string[] = [];
    let portrait = '';
    if (character.portrait) {
        const picture = await loadPortrait(character.portrait);
        // OggDude's generator can't read WebP.
        const png = picture && await toPng(picture).catch(() => null);
        if (png) portrait = toBase64(new Uint8Array(await png.arrayBuffer()));
        else missing.push('its portrait');
    }
    const imported = character.oggDudeFile ? await loadOggDudeFile(character.oggDudeFile) : undefined;
    if (character.oggDudeFile && !imported) missing.push('what only OggDude\'s generator supports, such as vehicles and Force powers');

    const fileName = toFileName(character.name) + '.xml';
    const xml = writeOggDudeFile(character, definitions, { imported, portrait, fileName, key: newRandomId() });
    downloadFile(fileName, xml, 'text/xml');
    return missing.length ? `The character was exported without ${missing.join(' and ')}, because this browser doesn't have that any more.` : null;
}

/** Let the browser save the character as the app stores it. Only for when something is wrong, because nothing can fail in it. */
export function downloadRawCharacter(character: Character): void {
    downloadFile(toFileName(character.name) + '.json', JSON.stringify({ state: { character }, version: SAVE_VERSION }, null, 2), 'application/json');
}

export type ImportResult =
    /** `warning` says what couldn't be taken along. */
    | { ok: true; id: string; warning?: string }
    | { ok: false; message: string };

/**
 * Add the character in a file to this browser, always next to the ones that are there. It reads the files of OggDude's
 * generator, and the ones that the app offers when a character can't be opened or a page crashes.
 */
export async function importCharacter(text: string, talents: readonly Talent[], attachments: readonly AttachmentDefinition[] = []): Promise<ImportResult> {
    if (!text.trimStart().startsWith('<')) return importRawCharacter(text);
    const file = readOggDudeFile(text, talents, attachments);
    if (!file) return { ok: false, message: 'This isn\'t a character from OggDude\'s generator, or it\'s damaged.' };
    const read = upgradeCharacter(file.character, SAVE_VERSION);
    if (!read.ok) return read;
    return addWithFiles(read.character, async () => file.portrait ? fromBase64(file.portrait) : null, file.rest);
}

/**
 * The equipment of a character that was imported before the app read it, from the file that was kept. Its credits stay,
 * because those could be changed already.
 */
export async function readOldEquipment(character: Character, attachments: readonly AttachmentDefinition[]): Promise<Partial<Character>> {
    const xml = character.oggDudeFile && await loadOggDudeFile(character.oggDudeFile);
    const file = xml ? readOggDudeFile(xml, [], attachments) : null;
    // Read like any import, so that a damaged file can't break the character.
    const read = file && upgradeCharacter(file.character, SAVE_VERSION);
    if (!read?.ok) return { equipmentStats: NO_EQUIPMENT_STATS };
    const { equipment, equipmentStats = NO_EQUIPMENT_STATS, schematics } = read.character;
    // The imported soak has that of the equipment in it, until something like a new species worked it out again without.
    const isWithout = character.soak <= recalculateTotalCharacteristic(character, 'brawn');
    return { equipment, equipmentStats, schematics, soak: character.soak + (isWithout ? equipmentStats.soak : 0) };
}

async function importRawCharacter(text: string): Promise<ImportResult> {
    let save: { state?: { character?: unknown }; version?: unknown } | null;
    try {
        save = JSON.parse(text);
    } catch {
        return { ok: false, message: 'This isn\'t a character file, or it\'s damaged.' };
    }
    // Older downloads have only the character.
    const read = upgradeCharacter(save?.state?.character ?? save, typeof save?.version === 'number' ? save.version : 0);
    if (!read.ok) return read;
    const { portrait, oggDudeFile } = read.character;
    // Its picture and file are only in the browser that it came from, which can be this one.
    return addWithFiles(read.character, async () => {
        if (!portrait) return null;
        const picture = await loadPortrait(portrait);
        if (!picture) throw new PortraitError('This browser doesn\'t have the picture.');
        return picture;
    }, oggDudeFile && await loadOggDudeFile(oggDudeFile));
}

/** Every character gets its own copy of its files, so that deleting one doesn't take them from another. */
async function addWithFiles(character: Character, getPortrait: () => Promise<Blob | null>, oggDudeFile: string | undefined): Promise<ImportResult> {
    const refused: ImportResult = { ok: false, message: 'The browser couldn\'t store this character. Its storage is full or turned off.' };
    let fileId: string | undefined;
    try {
        if (oggDudeFile) fileId = await saveOggDudeFile(oggDudeFile);
    } catch (error) {
        console.error('The imported file couldn\'t be stored:', error);
        return refused;
    }
    let portrait: string | undefined;
    let warning: string | undefined;
    try {
        const picture = await getPortrait();
        if (picture) portrait = await restorePortrait(picture);
    } catch (error) {
        warning = 'The character was imported without its portrait. '
            + (error instanceof PortraitError ? error.message : 'The picture in the file is damaged.');
    }
    const id = addCharacter({ ...character, portrait, oggDudeFile: fileId });
    if (id !== null) return { ok: true, id, warning };
    if (portrait) await deletePortrait(portrait);
    if (fileId) await deleteOggDudeFile(fileId);
    return refused;
}

/** The character's name as a file name, without the characters that Windows refuses. */
function toFileName(name: string): string {
    return name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '') || 'character';
}

function toBase64(bytes: Uint8Array): string {
    let text = '';
    // In parts, because a function can't take millions of arguments.
    for (let start = 0; start < bytes.length; start += 0x8000) text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
    return btoa(text);
}

/** OggDude doesn't say what kind of picture it is, but the first bytes do. */
function fromBase64(data: string): Blob {
    const type = data.startsWith('iVBOR') ? 'image/png' : data.startsWith('/9j/') ? 'image/jpeg' : '';
    return new Blob([Uint8Array.from(atob(data), character => character.charCodeAt(0))], { type });
}
