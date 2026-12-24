import { useRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useArrowKeys } from '@/lib/useArrowKeys';

/** Scout is in the list twice, as a specialization is that two careers share. */
const ROWS = ['Scout', 'Pilot', 'Medic', 'Scout', 'Thief'];

function List({ start = null }: { start?: string | null }) {
    const [selected, setSelected] = useState(start);
    const table = useRef<HTMLTableElement>(null);
    useArrowKeys(table, selected, setSelected);
    return <>
        <output>{selected}</output>
        <input type="search" /><input type="text" />
        <table ref={table}><tbody>
            <tr><td>A heading</td></tr>
            {ROWS.map((name, index) => <tr key={index} data-key={name} onClick={() => setSelected(name)}><td>{name}</td></tr>)}
        </tbody></table>
    </>;
}
const selected = () => screen.getByRole('status').textContent;
/** False when the key did something, and the page therefore doesn't scroll. */
const press = (key: string, options = {}, target: Element = document.body) => fireEvent.keyDown(target, { key, ...options });

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); }); // jsdom doesn't have it

describe('the arrow keys in a list', () => {
    it('go past something that is listed twice, in both directions and round the ends', () => {
        render(<List start="Scout" />);
        const visited = (key: string) => ROWS.map(() => { press(key); return selected(); });
        expect(visited('ArrowDown')).toEqual(['Pilot', 'Medic', 'Scout', 'Thief', 'Scout']);
        expect(visited('ArrowUp')).toEqual(['Thief', 'Scout', 'Medic', 'Pilot', 'Scout']);
    });

    it('go on from the row that was clicked', () => {
        render(<List />);
        fireEvent.click(screen.getAllByText('Scout')[1]);
        press('ArrowDown');
        expect(selected()).toBe('Thief');
    });

    it('work in a search field, but not in a text field, with a modifier key, or before something is selected', () => {
        render(<List />);
        expect(press('ArrowDown')).toBe(true);
        fireEvent.click(screen.getByText('Pilot'));
        expect(press('ArrowDown', {}, screen.getByRole('textbox'))).toBe(true);
        expect(press('ArrowDown', { shiftKey: true })).toBe(true);
        expect(selected()).toBe('Pilot');
        expect(press('ArrowDown', {}, screen.getByRole('searchbox'))).toBe(false);
        expect(selected()).toBe('Medic');
    });
});
