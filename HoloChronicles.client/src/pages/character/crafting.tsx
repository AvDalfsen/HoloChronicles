import { useCallback } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CraftTab, type CraftDraft } from '@/components/equipment/craftTab';
import { EquipmentLoader } from '@/components/equipment/equipmentLoader';
import { Button } from '@/components/ui/button';
import { useCharacterStore } from '@/stores/characterStore';
import { useEquipmentScreen } from '@/stores/equipmentScreenStore';

export default function Crafting() {
    const character = useCharacterStore(state => state.character);
    const draft = useEquipmentScreen(state => state.draft);
    const setDraft = useCallback((draft: CraftDraft | null) => useEquipmentScreen.setState({ draft }), []);
    const navigate = useNavigate();
    const toInventory = (selectedId = useEquipmentScreen.getState().selectedId) => {
        useEquipmentScreen.setState({ tab: 'inventory', selectedId });
        navigate('/character/build/equipment');
    };
    return <EquipmentLoader>{(definitions, change) => <div className="equipment-page">
        <div className="equipment-bar">
            <Button size="sm" variant="outline" onClick={() => toInventory()}><ArrowLeft aria-hidden /> Back to inventory</Button>
            <h1 className="subheading">Crafting</h1>
        </div>
        <CraftTab definitions={definitions} character={character} draft={draft} onDraft={setDraft} onChange={change} onFinished={id => {
            setDraft(null);
            toInventory(id);
        }} />
    </div>}</EquipmentLoader>;
}
