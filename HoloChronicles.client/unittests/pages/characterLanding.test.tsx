import 'fake-indexeddb/auto';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { ThemeProvider } from '@/components/ui/theme-context';
import { downloadFile } from '@/lib/download';
import { useCachedData } from '@/pages/utils/fetcher';
import { characterKey, listSavedCharacters, useSaveStatus } from '@/stores/characterStorage';
import { closeCharacter, createCharacter, useCharacterStore } from '@/stores/characterStore';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import { humanSpecies, skillDefinitions } from '../fixtures/character';

vi.mock('@/pages/utils/equipmentData', () => ({ loadItemAttachments: vi.fn(async () => []), loadEquipmentData: vi.fn(), useEquipmentData: () => ({ data: null }) }));
vi.mock('@/lib/download', () => ({ downloadFile: vi.fn() }));
vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(),
    useCachedData: vi.fn(),
}));

const DATA: Record<string, unknown> = {
    '/api/species': [humanSpecies], '/api/careers': skillDefinitions.careers,
    '/api/specializations': skillDefinitions.specializations, '/api/skills': skillDefinitions.skills,
};
const Address = () => <output>{useLocation().pathname}</output>;
const address = () => screen.getByText(/^\//).textContent;
const openApp = (at = '/character') =>
    render(<ThemeProvider><MemoryRouter initialEntries={[at]}><App /><Address /></MemoryRouter></ThemeProvider>);
const table = () => within(screen.getByRole('table', { name: 'Characters' }));
const row = (name: string) => table().getByText(name).closest('tr')!;
const pickFile = (text: string) =>
    fireEvent.change(screen.getByLabelText('Character file'), { target: { files: [{ name: 'test.json', text: async () => text }] } });
const details = () => screen.getByRole('region', { name: 'Selected character' });

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.mocked(useCachedData).mockImplementation(url => ({ data: DATA[url] ?? [], loading: false, error: null, retry: vi.fn() }) as never);
    createCharacter('Leia');
    useCharacterStore.getState().updateCharacter({ description: 'Princess and general', career: 'CAREER', specializations: ['SPEC'] });
    createCharacter('Han');
    closeCharacter();
});

describe('the list of characters', () => {
    it('shows every character with its species, career and where it is saved', () => {
        openApp();
        expect(row('Leia')).toHaveTextContent('LeiaHumanTest careerThis browser');
        expect(row('Han')).toHaveTextContent('HanHumanThis browser');
    });

    it('shows a selected character without opening it, and continues with that one', () => {
        openApp();
        expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
        fireEvent.click(row('Leia'));
        expect(address()).toBe('/character');
        for (const text of ['Leia', 'Princess and general', 'Human', 'Test career', 'Test specialization']) expect(details()).toHaveTextContent(text);
        expect(within(details()).getByRole('img', { name: 'Human' })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        expect(address()).toBe('/character/build/species');
        expect(useCharacterStore.getState().character.name).toBe('Leia');
    });

    it('opens a character at once with a double-click', () => {
        openApp();
        fireEvent.doubleClick(row('Han'));
        expect(address()).toBe('/character/build/species');
        expect(useCharacterStore.getState().character.name).toBe('Han');
    });

    it('creates a character next to the others, and lets the player name and describe it', () => {
        openApp();
        fireEvent.click(screen.getByRole('button', { name: 'Create new' }));
        expect(address()).toBe('/character/build/character-details');
        fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Chewbacca' } });
        fireEvent.change(screen.getByLabelText(/^Short description/), { target: { value: 'Loud' } });
        fireEvent.click(screen.getByRole('link', { name: 'Character' }));
        fireEvent.click(row('Chewbacca'));
        expect(details()).toHaveTextContent('Loud');
        expect(listSavedCharacters()).toHaveLength(3);
    });

    it('deletes a character only after a confirmation', () => {
        openApp();
        fireEvent.click(row('Han'));
        fireEvent.click(within(details()).getByRole('button', { name: 'Delete' }));
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(listSavedCharacters()).toHaveLength(2);
        fireEvent.click(within(details()).getByRole('button', { name: 'Delete' }));
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
        expect(table().queryByText('Han')).toBeNull();
        expect(listSavedCharacters().map(item => item.character?.name)).toEqual(['Leia']);
        expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    });

    it('explains why a character can\'t be opened, and offers it as a file', () => {
        localStorage.setItem(characterKey('broken'), '{"state":');
        openApp();
        fireEvent.doubleClick(row('Unreadable character'));
        expect(address()).toBe('/character');
        fireEvent.click(row('Unreadable character'));
        expect(screen.getByRole('alert')).toHaveTextContent('damaged and can\'t be read');
        expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
        fireEvent.click(screen.getByRole('button', { name: 'Download' }));
        expect(downloadFile).toHaveBeenCalledWith('unreadable-character.json', '{"state":', 'application/json');
    });

    it('exports a character and imports it as another one', async () => {
        openApp();
        fireEvent.click(row('Leia'));
        fireEvent.click(within(details()).getByRole('button', { name: 'Export' }));
        await waitFor(() => expect(downloadFile).toHaveBeenCalledWith('Leia.xml', expect.any(String), 'text/xml'));
        const text = vi.mocked(downloadFile).mock.lastCall![1];

        pickFile(text);
        await waitFor(() => expect(table().getAllByText('Leia')).toHaveLength(2));
        expect(details()).toHaveTextContent('Princess and general');
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('says why it refuses a file, until an import succeeds', async () => {
        openApp();
        pickFile('holiday photos');
        expect(await screen.findByRole('alert')).toHaveTextContent('test.json wasn\'t imported. This isn\'t a character file');
        expect(listSavedCharacters()).toHaveLength(2);
        pickFile(JSON.stringify(createDefaultCharacter()));
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
        expect(listSavedCharacters()).toHaveLength(3);
    });

    it('goes through the characters with the arrow keys', () => {
        Element.prototype.scrollIntoView = vi.fn(); // jsdom doesn't have it
        openApp();
        fireEvent.click(row('Han'));
        fireEvent.keyDown(document.body, { key: 'ArrowDown' });
        expect(details()).toHaveTextContent('Princess and general');
    });

    it('follows changes in another tab', () => {
        openApp();
        const { id } = listSavedCharacters().find(item => item.character?.name === 'Han')!;
        localStorage.removeItem(characterKey(id));
        act(() => { window.dispatchEvent(new StorageEvent('storage', { key: characterKey(id), newValue: null })); });
        expect(table().queryByText('Han')).toBeNull();
    });
});

describe('the builder', () => {
    it('sends a player without an open character to the list', () => {
        openApp('/character/build/skills');
        expect(address()).toBe('/character');
    });

    it('goes back to the list when another tab deletes the open character', () => {
        openApp();
        fireEvent.doubleClick(row('Han'));
        const key = characterKey(useSaveStatus.getState().openId!);
        localStorage.removeItem(key);
        act(() => { window.dispatchEvent(new StorageEvent('storage', { key, newValue: null })); });
        expect(address()).toBe('/character');
        expect(listSavedCharacters()).toHaveLength(1);
    });
});
