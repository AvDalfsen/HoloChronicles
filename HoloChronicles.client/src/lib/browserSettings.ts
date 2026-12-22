// Small preferences, such as the theme. The browser can block localStorage or it can be full. The app then still works,
// and only forgets the preference after this visit.

export function readSetting(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function writeSetting(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Nothing to do: see above.
    }
}
