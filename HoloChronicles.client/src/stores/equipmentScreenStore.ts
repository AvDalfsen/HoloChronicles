import { create } from 'zustand';
import type { CraftDraft } from '@/components/equipment/craftTab';
import type { ItemKind } from '@/types/equipment';
import { useSaveStatus } from './characterStorage';

export type EquipmentTab = 'inventory' | ItemKind;

interface EquipmentScreen {
    /** Null until the player picks one. */
    tab: EquipmentTab | null;
    /** The item that's open in the inventory. */
    selectedId: string | null;
    /** What's on the workbench. */
    draft: CraftDraft | null;
}

const EMPTY: EquipmentScreen = { tab: null, selectedId: null, draft: null };

/** What the Equipment and Crafting pages show, so that going from one to the other loses nothing. It isn't saved. */
export const useEquipmentScreen = create<EquipmentScreen>()(() => EMPTY);

// Another character has other equipment.
useSaveStatus.subscribe((now, before) => {
    if (now.openId !== before.openId) useEquipmentScreen.setState(EMPTY);
});
