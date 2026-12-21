import React, { useState } from 'react';
import { useCharacterStore } from '@/stores/characterStore';
import type { Character } from '@/types/character';
import type { Specialization } from '@/types/specialization';
import type { Career } from '@/types/career';
import type { Skill } from '@/types/skill';
import {
    useCachedData, CAREERS_API_KEY, CAREERS_CACHE_KEY, SKILLS_API_KEY, SKILLS_CACHE_KEY,
    SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY, SPECIES_API_KEY, SPECIES_CACHE_KEY,
} from '@/pages/utils/fetcher';
import type { Species } from '@/types/species';
import { MinusSquare, PlusSquare } from 'lucide-react';
import { FormattedDescription } from '@/lib/descriptionFormatter';
import { getFreeSkillAllowance, planCharacterChoice } from '@/domain/character/careerChoices';
import { planPaidSpecializationChange, type PaidSpecializationDefinitions, type PaidSpecializationResult } from '@/domain/character/paidSpecializations';
import { getOwnedSpecializationKeys, getStartingSpecializationKey, getSpecializationGroups, getSpecializationPurchaseCost } from '@/domain/character/specializationSelections';
import { useCharacterChoiceAction } from '@/features/character/useCharacterChoiceAction';
import { CharacterChoiceFeedback } from '@/components/character/choiceConfirmation';

interface PendingSale {
    spec: Specialization;
    before: Character;
    definitions: PaidSpecializationDefinitions;
    plan: Extract<PaidSpecializationResult, { ok: true }>;
}

export default function Specializations() {
    const character = useCharacterStore(state => state.character);
    const changePaidSpecialization = useCharacterStore(state => state.changePaidSpecialization);
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [pendingSale, setPendingSale] = useState<PendingSale | null>(null);
    const specs = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);
    const careers = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const skills = useCachedData<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY);
    const species = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const definitions = { careers: careers.data ?? [], skills: skills.data ?? [], specializations: specs.data ?? [], species: species.data ?? [] };
    const action = useCharacterChoiceAction(definitions);

    if (specs.loading || careers.loading || skills.loading || species.loading) return <p>Loading…</p>;
    if (specs.error || careers.error || skills.error) return <p role="alert">{specs.error || careers.error || skills.error}</p>;
    if (!specs.data || !careers.data || !skills.data) return <p role="alert">Data missing.</p>;

    const career = careers.data.find(item => item.key === character.career);
    const startingKey = getStartingSpecializationKey(character);
    const starting = specs.data.find(item => item.key === startingKey);
    const selected = specs.data.find(item => item.key === selectedKey);
    const active = starting ?? selected;
    const owned = getOwnedSpecializationKeys(character);
    const allowance = getFreeSkillAllowance(character, 'starting-specialization', definitions);
    const groups = getSpecializationGroups(character, specs.data, career)
        .filter(group => startingKey || group.label === 'Purchased Specializations' || group.label === 'Career Specializations');

    const purchaseAdditional = (key: string) => {
        const result = changePaidSpecialization({ type: 'purchase', key }, definitions);
        setActionError(result.ok ? null : result.message);
    };
    const sellAdditional = (key: string, before: Character) => {
        const result = changePaidSpecialization({ type: 'sell', key }, definitions, before);
        setActionError(result.ok ? null : result.message);
        setPendingSale(null);
    };
    const confirmSale = () => {
        if (!pendingSale) return;
        if (pendingSale.definitions.careers !== definitions.careers
            || pendingSale.definitions.specializations !== definitions.specializations) {
            setPendingSale(null);
            setActionError('The definitions changed while this confirmation was open. Review the sale again.');
            return;
        }
        sellAdditional(pendingSale.spec.key, pendingSale.before);
    };
    const remove = (spec: Specialization) => {
        setActionError(null);
        if (spec.key === startingKey) {
            action.request({ type: 'starting-specialization', key: null });
            return;
        }
        const before = useCharacterStore.getState().character;
        const plan = planPaidSpecializationChange(before, { type: 'sell', key: spec.key }, definitions);
        if (!plan.ok) setActionError(plan.message);
        else if (plan.removedTalents.length > 0) setPendingSale({ spec, before, definitions, plan });
        else sellAdditional(spec.key, before);
    };

    return <div className="z-20 p-5 w-full flex items-start space-x-6">
        {actionError && <p role="alert" className="text-destructive">{actionError}</p>}
        <CharacterChoiceFeedback action={action} />
        <div className="sticky top-0 bg-white border rounded-lg shadow-md overflow-auto max-w-2xl">
            <table aria-label="Specializations" className="w-full table-fixed text-sm text-left border-collapse">
                <thead className="table-header"><tr><th className="table-cell">Name</th><th className="table-cell">Cost</th><th className="table-cell"> </th></tr></thead>
                <tbody>{groups.map(({ label, specs: entries }) => entries.length > 0 && <React.Fragment key={label}>
                    <tr className="bg-gray-100"><td colSpan={3} className="px-4 py-2 font-semibold">{label}</td></tr>
                    {entries.map(spec => {
                        const purchased = owned.includes(spec.key);
                        const quote = selectedKey === spec.key && !purchased
                            ? (startingKey ? planPaidSpecializationChange(character, { type: 'purchase', key: spec.key }, definitions)
                                : planCharacterChoice(character, { type: 'starting-specialization', key: spec.key }, definitions))
                            : null;
                        const cost = getSpecializationPurchaseCost(character, spec, career);
                        return <tr key={spec.key} onClick={() => setSelectedKey(spec.key)} className={`cursor-pointer hover:bg-gray-50 ${selectedKey === spec.key ? 'bg-blue-50' : ''}`}>
                            <td className="border-t px-4 py-2 font-medium">{spec.name}</td>
                            <td className="border-t px-4 py-2">{purchased ? '' : startingKey ? cost : 'Free'}</td>
                            <td className="border-t px-4 py-2 text-right">{selectedKey === spec.key && <button
                                title={quote && !quote.ok ? quote.message : purchased ? 'Unselect this specialization' : 'Select this specialization'}
                                aria-label={`${purchased ? 'Remove' : 'Select'} ${spec.name}`}
                                disabled={quote?.ok === false}
                                onClick={event => {
                                    event.stopPropagation();
                                    setActionError(null);
                                    if (purchased) remove(spec);
                                    else if (!startingKey) action.request({ type: 'starting-specialization', key: spec.key });
                                    else purchaseAdditional(spec.key);
                                }}>
                                {purchased ? <MinusSquare className="w-5 h-5 inline" /> : <PlusSquare className="w-5 h-5 inline" />}
                            </button>}</td>
                        </tr>;
                    })}
                </React.Fragment>)}</tbody>
            </table>
        </div>
        {selected && <div className="card w-1/3 max-h-[calc(100vh-130px)] overflow-auto">
            <h2 className="text-lg font-semibold mb-4">{selected.name}</h2>
            <FormattedDescription description={selected.description} />
        </div>}
        {active && <div className="card w-1/3 max-h-[calc(100vh-130px)] overflow-auto">
            <h2 className="text-lg font-semibold mb-4">Specialization skills</h2>
            <ul>{active.careerSkills.map(key => {
                const name = definitions.skills.find(skill => skill.key === key)?.name ?? key;
                const checked = !!startingKey && character.skills.some(skill => skill.key === key && skill.rank.specializationRanks === 1);
                const choice = { type: 'free-skill', source: 'starting-specialization', sourceKey: active.key, skillKey: key, selected: !checked } as const;
                const quote = startingKey === active.key ? planCharacterChoice(character, choice, definitions) : null;
                return { key, name, checked, choice, quote };
            }).sort((a, b) => a.name.localeCompare(b.name)).map(({ key, name, checked, choice, quote }) => <li key={key} className="flex items-center justify-between border-t px-4 py-2">
                <span>{name}</span><input type="checkbox" aria-label={`Free starting-specialization rank in ${name}`}
                    checked={checked} disabled={!quote?.ok} title={quote && !quote.ok ? quote.message : undefined}
                    onChange={() => action.request(choice)} />
            </li>)}</ul>
            <p className="mt-2 font-medium">{startingKey ? `Remaining free specialization skills: ${allowance.remaining}` : 'Please choose your starting specialization.'}</p>
        </div>}
        {pendingSale && <div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50" role="dialog" aria-modal="true" aria-label="Sell specialization">
            <div className="bg-background p-6 rounded shadow-md max-w-sm">
                <h3>Sell {pendingSale.spec.name}?</h3>
                <p>This also removes {pendingSale.plan.removedTalents.length} talent {pendingSale.plan.removedTalents.length === 1 ? 'purchase' : 'purchases'} from the tree.</p>
                <p>Refund {Math.abs(pendingSale.plan.xpChange)} XP, including {pendingSale.plan.talentRefund} XP for talents.</p>
                <button className="btn" onClick={confirmSale}>Yes, sell it</button>
                <button className="btn" onClick={() => setPendingSale(null)}>Cancel</button>
            </div>
        </div>}
    </div>;
}
