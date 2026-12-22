import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@/components/ui/theme-context';
import { ThemeMenu } from '@/components/ui/themeMenu';

const button = () => screen.getByRole('button', { name: /^Theme:/ });
const option = (name: string) => screen.getByRole('menuitemradio', { name });

beforeEach(() => {
    localStorage.clear();
    render(<ThemeProvider><ThemeMenu /></ThemeProvider>);
    fireEvent.click(button());
});

describe('theme menu', () => {
    it('lists every theme, each in its own colours, with the current one checked', () => {
        const options = screen.getAllByRole('menuitemradio');
        expect(options.map(item => item.textContent)).toEqual(['Holo Blue', 'Datapad Amber', 'Endor Green', 'Sith Red',
            'Hoth Ice', 'Tatooine Sand', 'Naboo Meadow']);
        expect(new Set(options.map(item => item.dataset.theme)).size).toBe(options.length);
        expect(options.filter(item => item.getAttribute('aria-checked') === 'true')).toEqual([option('Holo Blue')]);
    });

    it('applies and saves each picked theme, and stays open to compare them', () => {
        fireEvent.click(option('Tatooine Sand'));
        expect(document.documentElement.dataset.theme).toBe('tatooine');
        expect(document.documentElement).not.toHaveClass('dark');
        expect(localStorage.getItem('theme')).toBe('tatooine');
        expect(button()).toHaveAccessibleName('Theme: Tatooine Sand');
        expect(option('Tatooine Sand')).toHaveAttribute('aria-checked', 'true');
        fireEvent.click(option('Sith Red'));
        expect(document.documentElement.dataset.theme).toBe('sith');
        expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    it('moves with the arrow keys and closes on Escape or a press outside', () => {
        expect(option('Holo Blue')).toHaveFocus();
        fireEvent.keyDown(option('Holo Blue'), { key: 'ArrowUp' });
        expect(option('Naboo Meadow')).toHaveFocus();
        fireEvent.keyDown(option('Naboo Meadow'), { key: 'ArrowDown' });
        expect(option('Holo Blue')).toHaveFocus();
        fireEvent.keyDown(option('Holo Blue'), { key: 'Escape' });
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
        expect(button()).toHaveFocus();
        fireEvent.click(button());
        fireEvent.pointerDown(document.body);
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
});
