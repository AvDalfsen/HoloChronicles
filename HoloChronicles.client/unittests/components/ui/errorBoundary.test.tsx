import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/components/ui/errorBoundary';

const Crash = () => { throw new Error('Broken page'); };

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => { }); });
afterEach(() => vi.restoreAllMocks());

describe('a page that crashes', () => {
    it('shows a message and leaves the rest of the screen alone', () => {
        render(<><nav>Menu</nav><ErrorBoundary><Crash /></ErrorBoundary></>);
        expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on this page');
        expect(screen.getByText('Menu')).toBeInTheDocument();
    });

    it('gets a fresh start when its key changes', () => {
        const { rerender } = render(<ErrorBoundary key="a"><Crash /></ErrorBoundary>);
        rerender(<ErrorBoundary key="b"><p>Other page</p></ErrorBoundary>);
        expect(screen.getByText('Other page')).toBeInTheDocument();
    });
});
