import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { readSetting, writeSetting } from '@/lib/browserSettings';
import { DEFAULT_THEME, isDarkTheme, themeFrom, type ThemeKey } from './themes';

interface ThemeContextType {
    theme: ThemeKey;
    setTheme: (theme: ThemeKey) => void;
}

const ThemeContext = createContext<ThemeContextType>({
    theme: DEFAULT_THEME,
    setTheme: () => { },
});

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
    const [theme, setTheme] = useState<ThemeKey>(() => themeFrom(readSetting('theme')));

    // Before the first paint, so the page never flashes in another theme.
    useLayoutEffect(() => {
        const root = window.document.documentElement;
        root.dataset.theme = theme;
        root.classList.toggle('dark', isDarkTheme(theme));
        writeSetting('theme', theme);
    }, [theme]);

    return (
        <ThemeContext.Provider value={{ theme, setTheme }}>
            {children}
        </ThemeContext.Provider>
    );
};

export const useTheme = () => useContext(ThemeContext);
