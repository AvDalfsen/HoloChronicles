import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UnreadableSaveCheck } from '@/components/character/unreadableSave';
import { downloadJson } from '@/lib/download';
import { SAVE_VERSION } from '@/stores/characterStorage';
import { useCharacterStore } from '@/stores/characterStore';
import { createDefaultCharacter } from '@/types/defaultCharacter';

vi.mock('@/lib/download', () => ({ downloadJson: vi.fn() }));

const KEY = 'swrpg-character';
const store = () => useCharacterStore.getState();
const save = (character: unknown, version = 0) => JSON.stringify({ state: { character }, version });

/** Open the app while the browser holds this save. */
async function openWith(text: string) {
    localStorage.setItem(KEY, text);
    await act(async () => { await useCharacterStore.persist.rehydrate(); });
    render(<MemoryRouter><Routes><Route element={<UnreadableSaveCheck />}><Route path="*" element={<p>Builder</p>} /></Route></Routes></MemoryRouter>);
}

beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem(KEY, save(createDefaultCharacter()));
    await useCharacterStore.persist.rehydrate();
});

describe('opening a saved character', () => {
    it('opens one from before the check, and saves it in the current version at the next change', async () => {
        await openWith(save(createDefaultCharacter('Old'), 0));
        expect(screen.getByText('Builder')).toBeInTheDocument();
        expect(store().character.name).toBe('Old');
        act(() => { store().grantExperience(5); });
        expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({ version: SAVE_VERSION, state: { character: { name: 'Old' } } });
    });

    it.each([
        ['an empty character', save({}), 'missing or damaged: name'],
        ['text that is not JSON', '{"state":', 'damaged and can\'t be read'],
        ['nothing but null', 'null', 'doesn\'t contain a character'],
        ['a save from a newer version', save(createDefaultCharacter('New'), SAVE_VERSION + 1), 'saved by a newer version'],
    ])('explains why it cannot open %s, and never overwrites it', async (_, text, reason) => {
        await openWith(text);
        expect(screen.queryByText('Builder')).not.toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent(reason);
        act(() => { store().grantExperience(5); });
        expect(localStorage.getItem(KEY)).toBe(text);
    });

    it('offers the save as a file, and replaces it only when asked', async () => {
        const text = save({ name: 'Broken' });
        await openWith(text);
        fireEvent.click(screen.getByRole('button', { name: 'Download saved character' }));
        expect(downloadJson).toHaveBeenCalledWith('unreadable-character.json', text);
        expect(localStorage.getItem(KEY)).toBe(text);

        fireEvent.click(screen.getByRole('button', { name: 'Delete it and start a new character' }));
        expect(screen.getByText('Builder')).toBeInTheDocument();
        expect(JSON.parse(localStorage.getItem(KEY)!).state.character).toEqual(createDefaultCharacter('New Character'));
    });
});

describe('importing a character', () => {
    it('refuses a file without a valid character and keeps the current one', () => {
        const before = store().character;
        expect(store().importCharacter('{"name":"OggDude"}')).toMatchObject({ ok: false, code: 'invalid-character' });
        expect(store().character).toBe(before);
    });
});
