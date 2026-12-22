import { beforeEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ThemeProvider } from '@/components/ui/theme-context';

const root = document.documentElement;

beforeEach(() => {
    localStorage.clear();
    root.removeAttribute('data-theme');
    root.className = '';
});

describe('the saved theme', () => {
    it.each([
        { saved: null, theme: 'holo', dark: true },
        { saved: 'tatooine', theme: 'tatooine', dark: false },
        // Values from the earlier light and dark switch
        { saved: 'dark', theme: 'holo', dark: true },
        { saved: 'light', theme: 'hoth', dark: false },
        { saved: 'constructor', theme: 'holo', dark: true },
    ])('shows $theme when "$saved" was saved', ({ saved, theme, dark }) => {
        if (saved) localStorage.setItem('theme', saved);
        render(<ThemeProvider>page</ThemeProvider>);
        expect(root.dataset.theme).toBe(theme);
        expect(root.classList.contains('dark')).toBe(dark);
        expect(localStorage.getItem('theme')).toBe(theme);
    });
});
