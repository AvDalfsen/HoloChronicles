/** The themes in the top bar's menu. Their colours are in index.css, under the same keys. */
export const THEMES = [
    { key: 'holo', name: 'Holo Blue', dark: true },
    { key: 'datapad', name: 'Datapad Amber', dark: true },
    { key: 'endor', name: 'Endor Green', dark: true },
    { key: 'sith', name: 'Sith Red', dark: true },
    { key: 'hoth', name: 'Hoth Ice', dark: false },
    { key: 'tatooine', name: 'Tatooine Sand', dark: false },
    { key: 'naboo', name: 'Naboo Meadow', dark: false },
] as const;

export type ThemeKey = typeof THEMES[number]['key'];

export const DEFAULT_THEME: ThemeKey = 'holo';

/** What the earlier light and dark switch saved. */
const EARLIER_THEMES: Record<string, ThemeKey> = { light: 'hoth', dark: 'holo' };

/** The theme for a saved value, which may be missing, from the earlier switch, or no longer offered. */
export function themeFrom(saved: string | null): ThemeKey {
    if (saved && Object.hasOwn(EARLIER_THEMES, saved)) return EARLIER_THEMES[saved];
    return THEMES.find(theme => theme.key === saved)?.key ?? DEFAULT_THEME;
}

export function isDarkTheme(key: ThemeKey): boolean {
    return THEMES.some(theme => theme.key === key && theme.dark);
}
