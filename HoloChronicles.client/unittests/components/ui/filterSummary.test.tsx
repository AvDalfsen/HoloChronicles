import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FilterSummary } from '@/components/ui/filterPanel';
import type { ChipState, FilterGroup } from '@/lib/filters';

const books = Array.from({ length: 9 }, (_, index) => ({ value: `B${index}`, label: `Book ${index}` }));
const group = { key: 'source', label: 'Source', primary: true, options: books, values: () => [] } as unknown as FilterGroup<unknown>;
const show = (chips: Record<string, ChipState>) =>
    render(<FilterSummary groups={[group]} state={{ source: { chips, combine: 'or' } }} onChange={vi.fn()} />);
const include = (count: number) => Object.fromEntries(books.slice(0, count).map(book => [book.value, 'include' as const]));

describe('the active filters under a list', () => {
    it('shows a few required books as chips', () => {
        show(include(6));
        expect(screen.getAllByRole('button')).toHaveLength(6);
    });

    it('counts many required books, and still shows a ruled-out one', () => {
        show({ ...include(8), B8: 'exclude' });
        expect(screen.getByText('8 of 9 books')).toBeInTheDocument();
        expect(screen.getAllByRole('button')).toHaveLength(1);
        expect(screen.getByRole('button', { name: 'Remove Source: Book 8 (ruled out)' })).toBeInTheDocument();
    });
});
