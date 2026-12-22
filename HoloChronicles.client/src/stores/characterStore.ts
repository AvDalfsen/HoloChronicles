import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Character, CharacteristicKey } from '@/types/character';
import type { Species } from '@/types/species';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import { applyDerivedStats } from '@/lib/derivedStats';
import { reportingStorage, useSaveStatus } from './saveStatus';
import { planCharacteristicPurchaseChange, type CharacteristicPurchaseResult } from '@/domain/character/characteristics';
import { getExperienceSummary, grantExperience, type GrantExperienceResult } from '@/domain/character/experience';
import { planSkillPurchaseChange, type SkillPurchaseResult, type SkillDefinitions } from '@/domain/character/skills';
import { planCharacterChoice, type CharacterChoice, type CharacterChoiceResult } from '@/domain/character/careerChoices';
import { planSpeciesChange, type SpeciesChange, type SpeciesChangeResult, type SpeciesDefinitions } from '@/domain/character/speciesChoices';
import { planPaidSpecializationChange, type PaidSpecializationChange, type PaidSpecializationDefinitions, type PaidSpecializationResult } from '@/domain/character/paidSpecializations';

export interface CharacterState {
    character: Character;
    updateCharacter: (updates: Partial<Character>) => void;
    adjustCharacteristicPurchase: (key: CharacteristicKey, delta: 1 | -1, species: Species) => CharacteristicPurchaseResult;
    adjustSkillPurchase: (key: string, delta: 1 | -1, definitions: SkillDefinitions) => SkillPurchaseResult;
    changeCareer: (key: string, definitions: SkillDefinitions, expectedCharacter?: Character) => CharacterChoiceResult;
    setStartingSpecialization: (key: string | null, definitions: SkillDefinitions, expectedCharacter?: Character) => CharacterChoiceResult;
    changePaidSpecialization: (change: PaidSpecializationChange, definitions: PaidSpecializationDefinitions, expectedCharacter?: Character) => PaidSpecializationResult;
    setFreeSkillChoice: (choice: Omit<Extract<CharacterChoice, { type: 'free-skill' }>, 'type'>, definitions: SkillDefinitions, expectedCharacter?: Character) => CharacterChoiceResult;
    changeSpecies: (change: SpeciesChange, definitions: SpeciesDefinitions, expectedCharacter?: Character) => SpeciesChangeResult;
    grantExperience: (amount: number) => GrantExperienceResult;
    resetCharacter: (name?: string) => void;
    saveToFile: () => void;
    importCharacter: (json: string) => void;
}

/** The localStorage key that holds the saved character. */
const STORAGE_KEY = 'swrpg-character';

export const useCharacterStore = create<CharacterState>()(
    persist(
        (set, get) => {
            const commitChoice = (choice: CharacterChoice, definitions: SkillDefinitions, expectedCharacter?: Character): CharacterChoiceResult => {
                const before = get().character;
                if (expectedCharacter && expectedCharacter !== before) {
                    return { ok: false, code: 'stale-plan', message: 'Your character changed while this confirmation was open. Review the change again.' };
                }
                const result = planCharacterChoice(before, choice, definitions);
                if (result.ok && result.character !== before) set({ character: result.character });
                return result;
            };
            return {
                character: createDefaultCharacter(),
                updateCharacter: (changes) =>
                    set((state) => {
                        let updatedCharacter = { ...state.character, ...changes };

                        updatedCharacter = checkUpdates(state, changes, updatedCharacter, state.character);
                        updatedCharacter.xp = getExperienceSummary(updatedCharacter).available;

                        return { character: updatedCharacter };
                    }),
                adjustCharacteristicPurchase: (key, delta, species) => {
                    // Read at dispatch time, so consecutive clicks use the latest state.
                    const result = planCharacteristicPurchaseChange(get().character, { key, delta }, species);
                    if (result.ok) set({ character: result.character });
                    return result;
                },
                adjustSkillPurchase: (key, delta, definitions) => {
                    const result = planSkillPurchaseChange(get().character, { key, delta }, definitions);
                    if (result.ok) set({ character: result.character });
                    return result;
                },
                changeCareer: (key, definitions, expectedCharacter) => commitChoice({ type: 'career', key }, definitions, expectedCharacter),
                setStartingSpecialization: (key, definitions, expectedCharacter) => commitChoice({ type: 'starting-specialization', key }, definitions, expectedCharacter),
                changePaidSpecialization: (change, definitions, expectedCharacter) => {
                    const before = get().character;
                    if (expectedCharacter && before !== expectedCharacter) {
                        return { ok: false, code: 'stale-plan', message: 'Your character changed while this confirmation was open. Review the sale again.' };
                    }
                    const result = planPaidSpecializationChange(before, change, definitions);
                    if (result.ok) set({ character: result.character });
                    return result;
                },
                setFreeSkillChoice: (choice, definitions, expectedCharacter) => commitChoice({ type: 'free-skill', ...choice }, definitions, expectedCharacter),
                changeSpecies: (change, definitions, expectedCharacter) => {
                    const before = get().character;
                    if (expectedCharacter && before !== expectedCharacter) {
                        return { ok: false, code: 'stale-plan', message: 'Your character changed while this confirmation was open. Review the change again.' };
                    }
                    const result = planSpeciesChange(before, change, definitions);
                    if (result.ok && result.character !== before) set({ character: result.character });
                    return result;
                },
                grantExperience: (amount) => {
                    const result = grantExperience(get().character, amount);
                    if (result.ok) set({ character: result.character });
                    return result;
                },
                resetCharacter: (name) =>
                    set(() => ({
                        character: createDefaultCharacter(name),
                    })),
                saveToFile: () => {
                    const character = get().character;
                    const json = JSON.stringify(character, null, 2);
                    const blob = new Blob([json], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${character.name || 'character'}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                },
                importCharacter: (json: string) => {
                    try {
                        const parsed = JSON.parse(json) as Character;
                        set({ character: parsed });
                    } catch (error) {
                        console.error("Invalid character file", error);
                    }
                },
            };
        },
        {
            name: STORAGE_KEY,
            storage: createJSONStorage(() => reportingStorage),
            partialize: (state) => ({ character: state.character }),
        }
    )
);

// Every tab holds its own copy of the character. The browser sends this event to the other tabs when one of them saves,
// so they load the new character instead of overwriting it with an older one at their next change.
window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    void useCharacterStore.persist.rehydrate();
    useSaveStatus.setState({ failed: false }); // this tab now shows the saved character
});

/** Save the character as it is now, after an earlier save failed. */
export function saveCharacterAgain(): void {
    useCharacterStore.setState({}); // any update saves, also one without changes
}

function checkUpdates(state: CharacterState, changes: Partial<Character>, updatedCharacter: Character, originalCharacter: Character): Character {
    if ('characteristics' in changes && changes.characteristics) {
        updatedCharacter = applyDerivedStats(state, changes, 'characteristics', updatedCharacter, originalCharacter);
    }
    if ('talents' in changes && changes.talents) {
        updatedCharacter = applyDerivedStats(state, changes, 'talents', updatedCharacter, originalCharacter);
    }

    return updatedCharacter;
}
