import { useEffect, type RefObject } from 'react';

/** Where the arrow keys already do something else, such as in a text field, or choosing between radio buttons. */
const USES_ARROWS = 'input:not([type="search"], [type="checkbox"]), textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]';

/**
 * Let the up and down arrow keys select the previous or next row of a table, instead of scrolling. After the last row
 * comes the first. They only do so while something is selected and no dialog is open. Every row that can be selected
 * needs its key in `data-key`.
 */
export function useArrowKeys(table: RefObject<HTMLTableElement | null>, selected: string | null, onSelect: (key: string) => void) {
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (selected === null || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
            if (event.defaultPrevented || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
            if (event.target instanceof Element && event.target.closest(USES_ARROWS)) return;
            if (document.querySelector('[aria-modal="true"]')) return;
            const rows = Array.from(table.current?.querySelectorAll<HTMLTableRowElement>('tr[data-key]') ?? []);
            if (rows.length === 0) return;
            event.preventDefault();
            // A filter can hide the selected row (index -1). Then the first or the last one is next.
            const index = rows.findIndex(row => row.dataset.key === selected);
            const next = event.key === 'ArrowDown' ? (index + 1) % rows.length : (index <= 0 ? rows.length : index) - 1;
            onSelect(rows[next].dataset.key!);
            rows[next].scrollIntoView({ block: 'nearest' });
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [table, selected, onSelect]);
}
