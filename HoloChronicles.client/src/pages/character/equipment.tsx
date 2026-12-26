import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { draftOf } from '@/components/equipment/craftTab';
import { EquipmentLoader } from '@/components/equipment/equipmentLoader';
import { KIND_NAMES } from '@/components/equipment/itemInfo';
import { ItemShop } from '@/components/equipment/itemShop';
import { OwnedItems } from '@/components/equipment/ownedItems';
import { CRYSTAL_TYPE } from '@/domain/equipment/definitions';
import { useCharacterStore } from '@/stores/characterStore';
import { useEquipmentScreen, type EquipmentTab } from '@/stores/equipmentScreenStore';
import { ITEM_KINDS, type OwnedItem } from '@/types/equipment';

const TABS: [EquipmentTab, string][] = [['inventory', 'Inventory'], ...ITEM_KINDS.map((kind): [EquipmentTab, string] => [kind, KIND_NAMES[kind].many])];

export default function Equipment() {
    const character = useCharacterStore(state => state.character);
    const { tab: pickedTab, selectedId } = useEquipmentScreen();
    const [gearSearch, setGearSearch] = useState('');
    const navigate = useNavigate();
    const tab = pickedTab ?? 'inventory';
    const open = (next: EquipmentTab, search = '') => {
        setGearSearch(search);
        useEquipmentScreen.setState({ tab: next });
    };
    const craft = () => navigate('/character/build/equipment/craft');
    const findCrystal = () => open('gear', CRYSTAL_TYPE);
    const remake = (item: OwnedItem) => {
        useEquipmentScreen.setState({ draft: draftOf(item) });
        craft();
    };

    return <EquipmentLoader>{(definitions, change) => <div className="equipment-page">
        <div className="equipment-bar">
            <div role="tablist" aria-label="Equipment" className="tabs">
                {TABS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className="tab" onClick={() => open(key)}>{label}</button>)}
            </div>
        </div>
        {tab === 'inventory' && <OwnedItems definitions={definitions} character={character} onChange={change}
            selectedId={selectedId} onSelect={id => useEquipmentScreen.setState({ selectedId: id })}
            onFindCrystal={findCrystal} onCraft={craft} onRemake={remake} />}
        {ITEM_KINDS.map(kind => tab === kind && <ItemShop key={kind} kind={kind} definitions={definitions} character={character} onChange={change}
            onFindCrystal={findCrystal} onRemake={remake} startSearch={kind === 'gear' ? gearSearch : ''} />)}
    </div>}</EquipmentLoader>;
}
