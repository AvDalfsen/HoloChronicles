import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { act } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DieType } from '@/domain/dice/dice';
import Crafting from '@/pages/character/crafting';
import Equipment from '@/pages/character/equipment';
import { useCachedData } from '@/pages/utils/fetcher';
import { useCharacterStore } from '@/stores/characterStore';
import { useDiceStore } from '@/stores/diceStore';
import { useEquipmentScreen } from '@/stores/equipmentScreenStore';
import { saveOggDudeFile } from '@/stores/oggDudeStorage';
import { humanSpecies } from '../../fixtures/character';
import { equipmentDefinitions } from '../../fixtures/equipment';

vi.mock('@/pages/utils/equipmentData', () => ({ useEquipmentData: () => ({ data: equipmentDefinitions, loading: false, error: null, retry: vi.fn() }) }));
vi.mock('@/pages/utils/fetcher', async importOriginal => ({
    ...await importOriginal<typeof import('@/pages/utils/fetcher')>(), useCachedData: vi.fn(),
}));

const character = () => useCharacterStore.getState().character;
const open = () => render(<MemoryRouter initialEntries={['/character/build/equipment']}><Routes>
    <Route path="/character/build/equipment" element={<Equipment />} />
    <Route path="/character/build/equipment/craft" element={<Crafting />} />
</Routes></MemoryRouter>);
const tab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const names = (table: string) => within(screen.getByRole('table', { name: table })).getAllByRole('row').slice(1).map(row => row.firstElementChild!.textContent);
const pick = (name: string) => fireEvent.click(within(screen.getAllByRole('table')[0]).getByText(name));
const details = () => screen.getByLabelText('Item details');

beforeEach(() => {
    localStorage.clear();
    useCharacterStore.getState().resetCharacter();
    useCharacterStore.getState().updateCharacter({ credits: 1000 });
    useEquipmentScreen.setState({ tab: null, selectedId: null, draft: null });
    useDiceStore.setState({ request: null, history: [], rollCount: 0, rolling: false, use3d: false });
    vi.mocked(useCachedData).mockReturnValue({ data: [humanSpecies], loading: false, error: null, retry: vi.fn() } as never);
});

describe('the shop', () => {
    it('groups weapons by skill, without unofficial ones', () => {
        open();
        tab(/Weapons/);
        expect(names('Weapons')).toEqual(['Melee', 'Club', 'Ranged - Light', 'Blaster Pistol']);
    });

    it('sorts by a column, and the other way with a second click', () => {
        open();
        tab(/Gear/);
        click('Price');
        expect(names('Gear')).toEqual(['Cracked Crystal', 'Backpack', 'Climbing Gloves', 'Ilum Crystal', 'Cybernetic Legs']);
        click('Price');
        expect(names('Gear')).toEqual(['Cybernetic Legs', 'Ilum Crystal', 'Climbing Gloves', 'Backpack', 'Cracked Crystal']);
        expect(screen.getByRole('columnheader', { name: 'Price' })).toHaveAttribute('aria-sort', 'descending');
    });

    it('shows what a weapon does and buys it, for a part of its price', () => {
        open();
        tab(/Weapons/);
        pick('Blaster Pistol');
        expect(within(details()).getByLabelText('Weapon at a glance')).toHaveTextContent('Damage6Critical3RangeMediumEncumbrance1Hard points3');
        click('Other number or price');
        fireEvent.change(screen.getByLabelText('% of list price'), { target: { value: '50' } });
        click('Buy for 200 credits');
        expect(character()).toMatchObject({ credits: 800, equipment: [{ key: 'PISTOL' }] });
        expect(names('Your weapons')).toEqual(['Blaster Pistol']);
        expect(details()).toHaveTextContent('You have 1');
        click('Put it in use');
        expect(character().equipment[0].equipped).toBe(true);
        expect(details()).toHaveTextContent('It\'s in use');
    });

    it('opens the first item, and shows the dice of its attack', () => {
        open();
        tab(/Weapons/);
        expect(within(details()).getByRole('heading', { name: 'Club' })).toBeInTheDocument();
        click('Roll Club');
        expect(useDiceStore.getState().request).toMatchObject({ label: 'Club', pool: { ability: 2, difficulty: 4 } });
    });

    it('shows the weapons of one skill with one click', () => {
        open();
        tab(/Weapons/);
        click('Ranged - Light');
        expect(names('Weapons')).toEqual(['Ranged - Light', 'Blaster Pistol']);
        expect(within(details()).getByRole('heading', { name: 'Blaster Pistol' })).toBeInTheDocument();
        click('All');
        expect(names('Weapons')).toHaveLength(4);
    });

    it('filters on price and stats, and says so under the search bar', () => {
        open();
        tab(/Weapons/);
        click('Filter');
        const dialog = within(screen.getByRole('dialog', { name: 'Filters' }));
        const highest = dialog.getByLabelText('Highest Price');
        fireEvent.change(highest, { target: { value: '100' } });
        fireEvent.blur(highest);
        click('Done');
        expect(names('Weapons')).toEqual(['Melee', 'Club']);
        click('Remove Price up to 100');
        expect(names('Weapons')).toHaveLength(4);
    });

    it('doesn\'t sell what is too expensive, but gives it for free', () => {
        open();
        tab(/Armor/);
        pick('Laminate');
        expect(button(/^Buy for/)).toBeDisabled();
        click('Add for free');
        expect(character()).toMatchObject({ credits: 1000, equipment: [{ key: 'LAMINATE' }] });
    });
});

describe('shopping next to what the character has', () => {
    it('switches between an item in the shop and one that\'s owned', () => {
        useCharacterStore.getState().changeEquipment({ type: 'add', kind: 'weapon', key: 'PISTOL', count: 1, price: 0 }, equipmentDefinitions);
        useCharacterStore.getState().changeEquipment({ type: 'add', kind: 'armor', key: 'PADDED', count: 1, price: 0 }, equipmentDefinitions);
        open();
        tab(/Weapons/);
        const mine = within(screen.getByRole('table', { name: 'Your weapons' }));
        expect(names('Your weapons')).toEqual(['Blaster Pistol']);
        pick('Club');
        expect(within(details()).getByRole('heading', { name: 'Club' })).toBeInTheDocument();
        fireEvent.click(mine.getByText('Blaster Pistol'));
        expect(within(details()).getByRole('heading', { name: 'Blaster Pistol' })).toBeInTheDocument();
        expect(button('Sell')).toBeInTheDocument();
        pick('Club');
        expect(screen.queryByRole('button', { name: 'Sell' })).toBeNull();
        expect(screen.getAllByLabelText('Item details')).toHaveLength(1);
    });
});

describe('an item without a price', () => {
    it('isn\'t for sale until the player fills in a price', () => {
        open();
        tab(/Gear/);
        pick('Cracked Crystal');
        expect(details()).toHaveTextContent('The game data has no price for this');
        expect(screen.queryByRole('button', { name: /^Buy/ })).toBeNull();
        click('Other number or price');
        expect(button('Buy')).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Price each'), { target: { value: '300' } });
        click('Buy for 300 credits');
        expect(character()).toMatchObject({ credits: 700, equipment: [{ key: 'CRACKED' }] });
    });
});

describe('what the character has', () => {
    const own = (kind: 'weapon' | 'armor' | 'gear', ...keys: string[]) => {
        for (const key of keys) useCharacterStore.getState().changeEquipment({ type: 'add', kind, key, count: 1, price: 0 }, equipmentDefinitions);
    };

    it('equips armor from the list, which adds its soak', () => {
        own('armor', 'PADDED');
        open();
        const { soak } = character();
        fireEvent.click(screen.getByRole('switch', { name: 'Padded Armor in use' }));
        expect(character()).toMatchObject({ soak: soak + 2, equipment: [{ equipped: true }] });
    });

    it('starts with what is in use, and groups the list the same way', () => {
        own('weapon', 'CLUB', 'PISTOL');
        own('gear', 'BACKPACK');
        open();
        const loadout = within(screen.getByLabelText('Loadout'));
        expect(loadout.getByText('No weapon in use.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('switch', { name: 'Club in use' }));
        fireEvent.click(screen.getByRole('switch', { name: 'Blaster Pistol in use' }));
        expect(names('Inventory')).toEqual(['Weapons in use', 'Club', 'Blaster Pistol', 'Carried', 'Backpack']);
        expect(loadout.getByRole('button', { name: 'Roll Club' })).toBeInTheDocument();
        fireEvent.click(loadout.getByRole('button', { name: 'Blaster Pistol' }));
        expect(within(details()).getByRole('heading', { name: 'Blaster Pistol' })).toBeInTheDocument();
        click('Loadout');
        click('Browse armor');
        expect(screen.getByRole('tab', { name: 'Armor' })).toHaveAttribute('aria-selected', 'true');
    });

    it('buys an attachment that fits, installs its mods, and sells everything again', () => {
        own('weapon', 'PISTOL');
        open();
        pick('Blaster Pistol');
        click('Add attachment');
        const dialog = within(screen.getByRole('dialog', { name: 'Add an attachment' }));
        expect(dialog.getAllByRole('listitem').filter(item => item.className.includes('attachment'))).toHaveLength(2);
        fireEvent.click(dialog.getByRole('button', { name: 'Buy for 500 credits: Actuating Module' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        const mod = within(screen.getByRole('group', { name: 'Mod 1' }));
        fireEvent.click(mod.getByRole('button', { name: 'Install this mod' }));
        fireEvent.click(mod.getByRole('button', { name: 'Failed' }));
        expect(mod.getByRole('button', { name: 'Install this mod' })).toBeDisabled();
        expect(character().credits).toBe(300);
        expect(within(details()).getByLabelText('Weapon at a glance')).toHaveTextContent('Damage8');
        click('Roll Blaster Pistol');
        expect(useDiceStore.getState().request?.pool).toMatchObject({ ability: 2, setback: 1, difficulty: 2 });
        click('Add attachment');
        expect(button('Buy for 100 credits: Big Barrel')).toBeDisabled();
        fireEvent.keyDown(window, { key: 'Escape' });
        click('Sell');
        expect(character()).toMatchObject({ credits: 300 + 400 + 500 + 100, equipment: [] });
    });

    it('rolls an attack that is harder with a weapon that is too heavy', () => {
        own('weapon', 'CLUB');
        open();
        pick('Club');
        expect(details()).toHaveTextContent('Brawn 2 too low');
        click('Roll Club');
        expect(useDiceStore.getState().request).toMatchObject({ label: 'Club', pool: { ability: 2, difficulty: 4 } });
    });

    it('keeps selling below the card, so it stays in place while the card scrolls', () => {
        own('gear', 'BACKPACK');
        own('gear', 'BACKPACK');
        open();
        pick('Backpack');
        const bar = screen.getByRole('region', { name: 'Sell or remove' });
        expect(details()).not.toContainElement(bar);
        fireEvent.change(within(bar).getByLabelText('Number'), { target: { value: '2' } });
        fireEvent.click(within(bar).getByRole('button', { name: '50%' }));
        fireEvent.click(within(bar).getByRole('button', { name: 'Sell' }));
        expect(character()).toMatchObject({ credits: 1050, equipment: [] });
    });

    it('puts up to three pouches on a modular backpack, and nothing else', () => {
        own('gear', 'MODPACK');
        open();
        pick('Modular Backpack');
        expect(details()).not.toHaveTextContent('hard points free');
        click('Add attachment');
        expect(screen.getByRole('dialog')).not.toHaveTextContent('Hidden Compartment');
        click('Buy for 15 credits: Accessory Pouch');
        expect(screen.queryByRole('button', { name: 'Add attachment' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Failed' })).toBeNull();
        click('One more');
        click('One more');
        expect(button('One more')).toBeDisabled();
        expect(details()).toHaveTextContent('Encumbrance threshold +6');
        expect(character().credits).toBe(955);
        click('One less');
        expect(character().credits).toBe(970);
        click('Take off');
        expect(character()).toMatchObject({ credits: 1000, equipment: [{ attachments: [] }] });
    });

    it('keeps a name and notes when the player leaves the field', () => {
        own('gear', 'BACKPACK');
        open();
        pick('Backpack');
        const field = screen.getByLabelText('Your name for it');
        fireEvent.change(field, { target: { value: 'Old faithful' } });
        fireEvent.blur(field);
        expect(character().equipment[0].name).toBe('Old faithful');
        expect(names('Inventory')).toContain('Old faithful');
    });
});

describe('a lightsaber hilt', () => {
    const make = () => useCharacterStore.getState().changeEquipment({ type: 'craft', name: 'My saber', price: 0,
        crafted: { templateKey: 'HILT', effects: [], results: { advantage: 0, triumph: 0, despair: 0, light: 0, dark: 0 } } }, equipmentDefinitions);

    it('takes a crystal that the character got first, and gives it back', () => {
        make();
        open();
        pick('My saber');
        expect(details()).toHaveTextContent('does no damage until it has a crystal');
        click('Add a crystal');
        expect(screen.getByRole('dialog', { name: 'Choose a crystal' })).toHaveTextContent('You don\'t own any crystals');
        click('Show crystals in Gear');
        expect(names('Gear')).toEqual(['Lightsaber crystal', 'Cracked Crystal', 'Ilum Crystal']);
        pick('Ilum Crystal');
        click('Add for free');
        tab(/Inventory/);
        pick('My saber');
        click('Add a crystal');
        click('Put it in: Ilum Crystal');
        expect(within(details()).getByLabelText('Weapon at a glance')).toHaveTextContent('Damage6');
        expect(character()).toMatchObject({ credits: 1000, equipment: [{ name: 'My saber', attachments: [{ key: 'CRYSTAL' }] }] });
        expect(screen.queryByRole('button', { name: 'Add a crystal' })).toBeNull();
        click('Take off');
        expect(character()).toMatchObject({ credits: 1000, equipment: [{ attachments: [] }, { kind: 'gear', key: 'CRYSTAL', count: 1 }] });
    });

    it('leaves crystals out of the other attachments', () => {
        make();
        open();
        pick('My saber');
        click('Add attachment');
        expect(screen.getByRole('dialog')).not.toHaveTextContent('Crystal');
    });
});

describe('crafting', () => {
    it('spends a roll on improvements, makes the hilt and puts it with the other equipment', () => {
        open();
        click('Craft an item');
        pick('Standard Hilt');
        click('Roll Mechanics: Standard Hilt');
        const { request } = useDiceStore.getState();
        expect(request).toMatchObject({ pool: { ability: 2, difficulty: 2 } });
        const bench = within(screen.getByLabelText('Workbench'));
        // An older or other roll isn't for this.
        const roll = (id: number, label: string, dice: { type: DieType; face: number }[]) =>
            act(() => useDiceStore.setState(state => ({ history: [{ id, label, dice }, ...state.history] })));
        const twoAdvantage = Array.from({ length: 2 }, () => ({ type: 'boost' as const, face: 3 }));
        roll(1, 'Something else', twoAdvantage);
        expect(bench.getByText('Nothing to spend yet')).toBeInTheDocument();
        roll(2, request!.label, twoAdvantage);
        const rolled = Number(within(bench.getByRole('group', { name: 'Advantage' })).getByText(/\d/).textContent);
        expect(rolled).toBeGreaterThan(0);

        for (let left = rolled; left < 4; left++) click('More Advantage');
        click('More Customizable');
        expect(bench.getByLabelText('Weapon at a glance')).toHaveTextContent('Hard points6');
        expect(button('More Customizable')).toBeDisabled();
        expect(bench.queryByText(/more than you rolled/)).toBeNull();
        click('More Heavy');
        expect(bench.getByText(/more than you rolled/)).toBeInTheDocument();
        fireEvent.change(bench.getByLabelText('Your name for it'), { target: { value: 'My saber' } });
        click('Make for 100 credits');

        expect(character()).toMatchObject({ credits: 900, equipment: [{ name: 'My saber', crafted: { templateKey: 'HILT' } }] });
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(button('Add a crystal')).toBeInTheDocument();
        click('Change how it\'s made');
        click('Less Heavy');
        click('Save changes');
        expect(character()).toMatchObject({ credits: 900, equipment: [{ name: 'My saber', crafted: { effects: [{ key: 'CUSTOM', count: 1 }] } }] });
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('says which choices are left, and keeps the work while looking at the inventory', () => {
        open();
        click('Craft an item');
        pick('Simple Tool');
        click('More Specialist');
        expect(screen.getByText('2 choices left to make')).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Made for which skill'), { target: { value: 'ATHL' } });
        fireEvent.change(screen.getByLabelText('Which skill for Specialist'), { target: { value: 'MECH' } });
        click('Back to inventory');
        click('Craft an item');
        expect(screen.queryByText(/left to make/)).toBeNull();
        expect(screen.getByLabelText('Workbench')).toHaveTextContent('Counts as tools for Athletics checks.');
    });
});

describe('a character that was imported before the app read equipment', () => {
    const FILE = `<Character><Characteristics /><Attributes><SoakValue><StartingRanks>2</StartingRanks><PurchasedRanks>2</PurchasedRanks></SoakValue></Attributes>
        <Armor><CharArmor><ItemKey>PADDED</ItemKey><Key>a1</Key><Equipped>true</Equipped></CharArmor></Armor></Character>`;

    it.each([[4, 4], [2, 4]])('gets it from its file, and its soak goes from %d to %d', async (before, after) => {
        const oggDudeFile = await saveOggDudeFile(FILE);
        useCharacterStore.getState().updateCharacter({ oggDudeFile, soak: before, credits: 77 });
        open();
        await waitFor(() => expect(names('Inventory')).toContain('Padded Armor'));
        expect(character()).toMatchObject({ soak: after, credits: 77, equipmentStats: { soak: 2 } });
    });

    it('starts with nothing when this browser doesn\'t have the file any more', async () => {
        useCharacterStore.getState().updateCharacter({ oggDudeFile: 'gone' });
        open();
        await waitFor(() => expect(screen.getByRole('tab', { name: 'Weapons' })).toBeInTheDocument());
        expect(character()).toMatchObject({ equipment: [], equipmentStats: { soak: 0 } });
    });
});
