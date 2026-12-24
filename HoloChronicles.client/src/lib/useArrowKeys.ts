import { useEffect, useRef, type RefObject } from 'react';

/** Where the arrow keys already do something else, such as in a text field, or choosing between radio buttons. */
const USES_ARROWS = 'input:not([type="search"], [type="checkbox"]), textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]';

/**
 * Let the up and down arrow keys select the previous or next row of a table, instead of scrolling. After the last row
 * comes the first. They only do so while something is selected, the table is visible and no dialog is open. Every row
 * that can be selected needs its key in `data-key`.
 */
export function useArrowKeys(table: RefObject<HTMLTableElement | null>, selected: string | null | undefined, onSelect: (key: string) => void) {
    // The row that the player last went to. A table can list the same thing twice, such as a specialization that two
    // careers share, so the key alone doesn't say where the player is.
    const current = useRef<HTMLTableRowElement | null>(null);
    useEffect(() => {
        const onClick = (event: MouseEvent) => {
            const row = event.target instanceof Element ? event.target.closest<HTMLTableRowElement>('tr[data-key]') : null;
            if (row && table.current?.contains(row)) current.current = row;
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (!selected || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
            if (event.defaultPrevented || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
            if (event.target instanceof Element && event.target.closest(USES_ARROWS)) return;
            if (document.querySelector('[aria-modal="true"]')) return;
            // Not every browser, nor the one in the tests, can tell whether the table is visible.
            if (!table.current || table.current.checkVisibility?.() === false) return;
            const rows = Array.from(table.current.querySelectorAll<HTMLTableRowElement>('tr[data-key]'));
            if (rows.length === 0) return;
            event.preventDefault();
            // A filter can hide the selected row (index -1). Then the first or the last one is next.
            const isSelected = (row: HTMLTableRowElement) => row.dataset.key === selected;
            const index = rows.findIndex(row => row === current.current && isSelected(row));
            const from = index >= 0 ? index : rows.findIndex(isSelected);
            const next = rows[event.key === 'ArrowDown' ? (from + 1) % rows.length : (from <= 0 ? rows.length : from) - 1];
            current.current = next;
            // Otherwise Enter would still press a button in the row that the player just left.
            if (document.activeElement instanceof HTMLElement && table.current.contains(document.activeElement)) document.activeElement.blur();
            onSelect(next.dataset.key!);
            next.scrollIntoView({ block: 'nearest' });
        };
        window.addEventListener('click', onClick);
        window.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('click', onClick);
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [table, selected, onSelect]);
}
