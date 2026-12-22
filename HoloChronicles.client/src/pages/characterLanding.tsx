import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCharacterStore } from '@/stores/characterStore';
import { Species } from '@/types/species';
import {
    useCachedData,
    SPECIES_API_KEY, SPECIES_CACHE_KEY,
} from '@/pages/utils/fetcher'
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/ui/loadError';

export default function CharacterLanding() {
    const navigate = useNavigate();
    const storedCharacter = useCharacterStore((state) => state.character);
    const resetCharacter = useCharacterStore((state) => state.resetCharacter);
    const [showConfirm, setShowConfirm] = useState(false);

    const hasStoredCharacter = storedCharacter?.name?.trim() !== ''; // crude check for presence

    const { data: species, loading: loadingSpecies, error: errorSpecies, retry } =
        useCachedData<Species[]>(SPECIES_API_KEY, SPECIES_CACHE_KEY);

    if (loadingSpecies) {
        return <p>Loading…</p>;
    }

    if (errorSpecies) {
        return <LoadError sources={[{ error: errorSpecies, retry }]} />;
    }

    if (!species) {
        return <p className="error-text">Data missing.</p>;
    }

    const handleNewCharacter = () => {
        if (hasStoredCharacter) {
            setShowConfirm(true);
        } else {
            createNewCharacter();
        }
    };

    const createNewCharacter = () => {
        resetCharacter('New Character');
        navigate('/character/build');
    };

    const handleConfirmOverwrite = () => {
        createNewCharacter();
        setShowConfirm(false);
    };

    const handleCancelOverwrite = () => {
        setShowConfirm(false);
    };

    const handleContinue = () => {
        if (hasStoredCharacter) {
            navigate('/character/build');
        }
    };

    const dummyHasDBCharacters = false;
    const handleLoadFromDB = () => {
        if (dummyHasDBCharacters) {
            // future implementation
        } else {
            alert('Database loading coming soon!');
        }
    };

    return (
        <main className="landing">
            <h2 className="page-title">Character Builder</h2>

            <Button onClick={handleNewCharacter}>
                Create New Character
            </Button>

            <Button onClick={handleContinue} disabled={!hasStoredCharacter}>
                Continue Current Character
            </Button>

            <Button onClick={handleLoadFromDB} disabled={!dummyHasDBCharacters}>
                Load From Database
            </Button>

            {showConfirm && (
                <div
                    className="modal-backdrop"
                    onClick={handleCancelOverwrite} // Clicking anywhere outside the box triggers cancel
                >
                    <div
                        className="dialog text-center max-w-sm"
                        onClick={(e) => e.stopPropagation()} // Prevent clicks inside the box from closing it
                    >
                        <h3 className="dialog-title">Overwrite Existing Character?</h3>
                        <p className="text-sm hint">
                            You already have a character saved in local storage. Do you wish to overwrite it?
                        </p>
                        <div className="dialog-actions justify-center">
                            <Button onClick={handleConfirmOverwrite}>Yes, overwrite</Button>
                            <Button variant="outline" onClick={handleCancelOverwrite}>Cancel</Button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}
