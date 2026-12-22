import { create } from 'zustand';
import type { StateStorage } from 'zustand/middleware';

/** Whether the last attempt to save the character failed, so that the screen is ahead of the saved copy. */
export const useSaveStatus = create<{ failed: boolean }>()(() => ({ failed: false }));

/** localStorage that records a refused save instead of throwing. It refuses when it's full or turned off. */
export const reportingStorage: StateStorage = {
    getItem: key => localStorage.getItem(key),
    setItem: (key, value) => {
        try {
            localStorage.setItem(key, value);
            useSaveStatus.setState({ failed: false });
        } catch (error) {
            console.error('The character couldn\'t be saved:', error);
            useSaveStatus.setState({ failed: true });
        }
    },
    removeItem: key => localStorage.removeItem(key),
};
