import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { FilterDialog } from '@/components/ui/filterPanel';
import { groupState, rangeBounds, type FilterGroup, type FilterState } from '@/lib/filters';

const crit: FilterGroup<number> = { key: 'crit', label: 'Crit', options: [], values: () => [], range: { min: 0, max: 6, step: 1, numbers: item => [item] } };

it('lets the handles of a slider pass each other, so neither gets stuck', () => {
    let current: FilterState = {};
    function Page() {
        const [state, setState] = useState<FilterState>({});
        current = state;
        return <FilterDialog groups={[crit]} state={state} onChange={setState} onClose={vi.fn()} shown={0} total={0} hasSavedDefault={false}
            onSaveDefault={vi.fn()} onForgetSavedDefault={vi.fn()} onResetToDefault={vi.fn()} />;
    }
    render(<Page />);
    const bounds = () => rangeBounds(crit, groupState(current, 'crit'));
    const lowest = screen.getByLabelText('Lowest Crit'), highest = screen.getByLabelText('Highest Crit');
    const move = (handle: HTMLElement, value: number) => fireEvent.change(handle, { target: { value } });
    move(lowest, 2);
    move(highest, 2);
    expect(bounds()).toEqual([2, 2]);
    // Both are in the same place now, and either one can go either way.
    move(lowest, 4);
    expect(bounds()).toEqual([2, 4]);
    move(lowest, 1);
    expect(bounds()).toEqual([1, 2]);
    move(lowest, 4);
    fireEvent.blur(lowest);
    expect([lowest, highest]).toMatchObject([{ value: '2' }, { value: '4' }]);
});
