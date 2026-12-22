import { LoadError } from '@/components/ui/loadError';
import { Characteristic } from '@/types/characteristic';
import { useCharacterStore } from '@/stores/characterStore';
import {
    useCachedData,
    CHARACTERISTICS_API, CHARACTERISTICS_CACHE_KEY,
} from '@/pages/utils/fetcher';

export default function CharacterDetails() {
    const { character, updateCharacter } = useCharacterStore();

    const { data: characteristics, loading: loadingChars, error: errorChars, retry } =
        useCachedData<Characteristic[]>(CHARACTERISTICS_API, CHARACTERISTICS_CACHE_KEY);

    if (loadingChars) {
        return <p>Loading…</p>;
    }

    if (errorChars) {
        return <LoadError sources={[{ error: errorChars, retry }]} />;
    }

    if (!characteristics) {
        return <p className="error-text">Data missing.</p>;
    }

    return (
        <div className="page">
            <h1 className="page-title">CharacterDetails</h1>
        </div>
    );
}