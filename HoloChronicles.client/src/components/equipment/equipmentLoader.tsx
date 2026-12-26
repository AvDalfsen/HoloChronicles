import { useCallback, useEffect, type ReactNode } from 'react';
import { LoadError } from '@/components/ui/loadError';
import type { EquipmentDefinitions } from '@/domain/equipment/definitions';
import { useEquipmentData } from '@/pages/utils/equipmentData';
import { readOldEquipment } from '@/stores/characterFiles';
import { useCharacterStore } from '@/stores/characterStore';
import type { ChangeEquipment } from './itemInfo';

/** Shows a page about equipment once the game data is there. */
export function EquipmentLoader({ children }: { children: (definitions: EquipmentDefinitions, onChange: ChangeEquipment) => ReactNode }) {
    const character = useCharacterStore(state => state.character);
    const changeEquipment = useCharacterStore(state => state.changeEquipment);
    const { data: definitions, loading, error, retry } = useEquipmentData();

    // A character that was imported before the app read equipment still has it in its file.
    const isOldImport = !!character.oggDudeFile && !character.equipmentStats;
    useEffect(() => {
        if (!isOldImport || !definitions) return;
        const imported = useCharacterStore.getState().character;
        void readOldEquipment(imported, [...definitions.attachments.values()]).then(changes => {
            // Not into another character that was opened in the meantime.
            const now = useCharacterStore.getState();
            if (now.character.oggDudeFile === imported.oggDudeFile && !now.character.equipmentStats) now.updateCharacter(changes);
        });
    }, [isOldImport, definitions]);

    const change: ChangeEquipment = useCallback(change => changeEquipment(change, definitions!), [changeEquipment, definitions]);
    if (!definitions) return <div className="p-4">{loading ? <p className="hint">Loading equipment...</p> : <LoadError sources={[{ error, retry }]} />}</div>;
    if (isOldImport) return <p className="p-4 hint">Reading the equipment of this character...</p>;
    return children(definitions, change);
}
