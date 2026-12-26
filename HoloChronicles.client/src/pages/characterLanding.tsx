import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Trash2, Upload } from 'lucide-react';
import { CharacterPicture } from '@/components/character/characterPicture';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/ui/loadError';
import { getExperienceSummary } from '@/domain/character/experience';
import { downloadFile } from '@/lib/download';
import { useArrowKeys } from '@/lib/useArrowKeys';
import {
    useCachedData,
    CAREERS_API_KEY, CAREERS_CACHE_KEY,
    SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY,
    SKILLS_API_KEY, SKILLS_CACHE_KEY,
    SPECIES_API_KEY, SPECIES_CACHE_KEY,
    TALENTS_API_KEY, TALENTS_CACHE_KEY,
} from '@/pages/utils/fetcher';
import { loadEquipmentData, loadItemAttachments } from '@/pages/utils/equipmentData';
import { exportCharacter, importCharacter } from '@/stores/characterFiles';
import { isCharacterEvent, listSavedCharacters, type SavedCharacter } from '@/stores/characterStorage';
import { createCharacter, deleteCharacter, openCharacter } from '@/stores/characterStore';
import type { Career } from '@/types/career';
import type { Character } from '@/types/character';
import type { Specialization } from '@/types/specialization';
import type { Skill } from '@/types/skill';
import type { Species } from '@/types/species';
import type { Talent } from '@/types/talent';

interface GameData {
    species: Species[] | null;
    careers: Career[] | null;
    specializations: Specialization[] | null;
}

/** The name behind a key. The key itself shows while the data loads, and when the data doesn't have it. */
const nameOf = (items: { key: string; name: string }[] | null, key: string) => items?.find(item => item.key === key)?.name ?? key;

function speciesName(character: Character, { species }: GameData): string {
    const subKey = character.speciesChoices?.subSpeciesKey;
    const sub = subKey && species?.find(item => item.key === character.species)?.subSpeciesList?.find(item => item.key === subKey);
    return nameOf(species, character.species) + (sub && sub.name ? ` (${sub.name})` : '');
}

const displayName = ({ character }: SavedCharacter) => character ? character.name.trim() || 'New character' : 'Unreadable character';

/** Every character the player has: click one to see what it is, then continue with it, or double-click to open it at once. */
export default function CharacterLanding() {
    const navigate = useNavigate();
    const [characters, setCharacters] = useState(listSavedCharacters);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<SavedCharacter | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    /** What went wrong with the last import or export. */
    const [fileMessage, setFileMessage] = useState<string | null>(null);
    const selected = characters.find(item => item.id === selectedId);
    const tableRef = useRef<HTMLTableElement>(null);
    useArrowKeys(tableRef, selectedId, setSelectedId);

    const species = useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);
    const careers = useCachedData<Career[]>(CAREERS_API_KEY, CAREERS_CACHE_KEY);
    const specializations = useCachedData<Specialization[]>(SPECIALIZATIONS_API_KEY, SPECIALIZATIONS_CACHE_KEY);
    const data: GameData = { species: species.data, careers: careers.data, specializations: specializations.data };
    const skills = useCachedData<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY);
    const talents = useCachedData<Talent[]>(TALENTS_API_KEY, TALENTS_CACHE_KEY);
    /** What OggDude's files need. Null while it loads, or when it can't be loaded. */
    const definitions = species.data && careers.data && specializations.data && skills.data && talents.data && {
        species: species.data, careers: careers.data, specializations: specializations.data, skills: skills.data, talents: talents.data,
    };

    const refresh = () => setCharacters(listSavedCharacters());
    useEffect(() => {
        // Another tab saved or deleted a character.
        const onStorage = (event: StorageEvent) => { if (isCharacterEvent(event)) refresh(); };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, []);

    const open = (item: SavedCharacter) => {
        if (item.unreadable) return;
        if (openCharacter(item.id)) navigate('/character/build');
        else refresh(); // it was deleted or damaged after the list was made
    };
    const createNew = () => {
        createCharacter();
        navigate('/character/build/character-details');
    };
    const importFile = async (file: File) => {
        if (!definitions) return;
        const text = await file.text();
        // An OggDude file only names the mods on an item. Which ones those are is in the game data.
        const attachments = text.trimStart().startsWith('<') ? await loadItemAttachments().catch(() => null) : [];
        if (!attachments) return setFileMessage(`${file.name} wasn't imported. The game data couldn't be loaded.`);
        const result = await importCharacter(text, definitions.talents, attachments);
        setFileMessage(result.ok ? result.warning ?? null : `${file.name} wasn't imported. ${result.message}`);
        if (!result.ok) return;
        refresh();
        setSelectedId(result.id);
    };
    const exportFile = async (character: Character) => {
        if (!definitions) return;
        // Most characters in the list aren't exported, so this is only loaded when one is.
        const equipment = character.equipment.length || character.oggDudeFile ? await loadEquipmentData().catch(() => null) : undefined;
        if (equipment === null) return setFileMessage('The character wasn\'t exported. The game data couldn\'t be loaded.');
        setFileMessage(await exportCharacter(character, { ...definitions, equipment }));
    };
    const confirmDelete = (item: SavedCharacter) => {
        deleteCharacter(item.id);
        setDeleting(null);
        setSelectedId(null);
        refresh();
    };

    return (
        <main className="main-content space-y-4">
            <h1 className="page-title text-center">Characters</h1>
            <LoadError sources={[species, careers, specializations, skills, talents]} />
            {fileMessage && <p role="alert" className="error-text text-center">{fileMessage}</p>}
            <div className="flex items-start justify-center gap-4">
                <div className="panel min-w-0 overflow-x-auto">
                    <div className="panel-bar">
                        <Button size="sm" disabled={!selected?.character} onClick={() => selected && open(selected)}>Continue</Button>
                        <Button size="sm" variant="outline" onClick={createNew}>Create new</Button>
                        <Button size="sm" variant="outline" disabled={!definitions} title="Add a character from OggDude's generator or an earlier export"
                            onClick={() => fileInput.current?.click()}><Upload aria-hidden /> Import</Button>
                        <input ref={fileInput} type="file" accept=".xml,.json" aria-label="Character file" className="hidden" onChange={event => {
                            const file = event.target.files?.[0];
                            event.target.value = ''; // so that picking the same file again also counts as a change
                            if (file) void importFile(file);
                        }} />
                    </div>
                    {/* Every column is as wide as its longest value; a very long name wraps. */}
                    <table ref={tableRef} className="data-table table-auto whitespace-nowrap" aria-label="Characters">
                        <thead className="table-header">
                            <tr>
                                <th className="table-cell">Name</th>
                                <th className="table-cell">Species</th>
                                <th className="table-cell">Career</th>
                                <th className="table-cell">Saved in</th>
                            </tr>
                        </thead>
                        <tbody>
                            {characters.map(item => (
                                <tr key={item.id} data-key={item.id} className={`table-row select-none ${item.id === selectedId ? 'table-row-selected' : ''}`}
                                    onClick={() => setSelectedId(item.id)} onDoubleClick={() => open(item)}>
                                    <td className="table-cell">
                                        <button className="text-left font-medium max-w-64 whitespace-normal break-words" aria-pressed={item.id === selectedId}>{displayName(item)}</button>
                                    </td>
                                    <td className="table-cell">{item.character && speciesName(item.character, data)}</td>
                                    <td className="table-cell">{item.character && nameOf(data.careers, item.character.career)}</td>
                                    <td className="table-cell">This browser</td>
                                </tr>
                            ))}
                            {characters.length === 0 && <tr><td colSpan={4} className="px-4 py-3 hint">You have no characters yet. Create or import one to start.</td></tr>}
                        </tbody>
                    </table>
                </div>

                <section aria-label="Selected character" className="card w-[30rem] shrink-0 space-y-4">
                    {!selected ? <p className="hint">Select a character to see more about it, or double-click it to open it.</p>
                        : <>
                            {selected.character ? <CharacterSummary saved={selected} character={selected.character} data={data} />
                                : <UnreadableCharacter saved={selected.unreadable} />}
                            <div className="flex justify-end gap-2">
                                {selected.character && <Button size="sm" variant="outline" disabled={!definitions}
                                    title="Save this character as a file that OggDude's generator can read too"
                                    onClick={() => void exportFile(selected.character)}>
                                    <Download aria-hidden /> Export
                                </Button>}
                                <Button size="sm" variant="destructive" onClick={() => setDeleting(selected)}><Trash2 aria-hidden /> Delete</Button>
                            </div>
                        </>}
                </section>
            </div>

            {deleting && <div className="modal-backdrop" onClick={() => setDeleting(null)}>
                <div role="dialog" aria-modal="true" aria-label="Delete character" className="dialog" onClick={event => event.stopPropagation()}>
                    <h2 className="dialog-title">Delete {displayName(deleting)}?</h2>
                    <p>This permanently deletes the character. You can't get it back.</p>
                    <div className="dialog-actions">
                        <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
                        <Button variant="destructive" onClick={() => confirmDelete(deleting)}><Trash2 aria-hidden /> Delete</Button>
                    </div>
                </div>
            </div>}
        </main>
    );
}

function CharacterSummary({ saved, character, data }: { saved: SavedCharacter; character: Character; data: GameData }) {
    const species = data.species?.find(item => item.key === character.species);
    const experience = getExperienceSummary(character);
    const facts = [
        ['Species', speciesName(character, data)],
        ['Career', nameOf(data.careers, character.career) || 'Not chosen yet'],
        ['Specializations', character.specializations.map(key => nameOf(data.specializations, key)).join(', ') || 'Not chosen yet'],
        ['Experience', `${experience.available} of ${experience.total} XP left`],
        ...(saved.savedAt ? [['Last changed', new Date(saved.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })]] : []),
    ];
    return <>
        <div className="flex flex-wrap items-start gap-4">
            <CharacterPicture character={character} species={species} />
            <div className="flex-1 min-w-48 space-y-3">
                <h2 className="card-title break-words">{displayName(saved)}</h2>
                {character.description?.trim() && <p className="whitespace-pre-line break-words">{character.description.trim()}</p>}
            </div>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            {facts.map(([label, value]) => <div key={label} className="contents"><dt className="hint">{label}</dt><dd>{value}</dd></div>)}
        </dl>
    </>;
}

/** A character that can't be opened. It stays as it is until the player deletes it. */
function UnreadableCharacter({ saved }: { saved: { text: string; reason: string } }) {
    return <div role="alert" className="space-y-3">
        <h2 className="card-title">This character can't be opened</h2>
        <p>{saved.reason}</p>
        <p>Nothing has been deleted. Download it first if you may still want it.</p>
        <Button size="sm" onClick={() => downloadFile('unreadable-character.json', saved.text, 'application/json')}>Download</Button>
    </div>;
}
