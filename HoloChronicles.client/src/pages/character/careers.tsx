import { useEffect, useState } from 'react';
import { fetchDataWithRetryAndCache } from '@/api/dataFetcher';
import { useCharacterStore } from '@/stores/characterStore';
import { Career } from '@/types/career';

const CAREERS_CACHE_KEY = 'careersCache';
const CAREERS_API_KEY = '/api/career';

function Careers() {
    const [careers, setCareers] = useState<Career[]>([]);
    const [error, setError] = useState<string | null>(null);
    const { character, updateCharacter } = useCharacterStore();

    useEffect(() => {
        async function loadCareers() {
            const data = await fetchDataWithRetryAndCache<Career[]>(
                CAREERS_API_KEY,
                CAREERS_CACHE_KEY
            );
            if (data) {
                setCareers(data);
            } else {
                setError('Failed to fetch careers');
            }
        }

        loadCareers();
    }, []);

    return (
        <div>
            {error && <p style={{ color: 'red' }}>{error}</p>}

            {careers.length === 0 ? (
                <div>
                    <p><em>Loading careers...</em></p>
                    <div className="spinner" />
                </div>
            ) : (
                <table className="table table-striped" aria-labelledby="tableLabel">
                    <thead>
                        <tr>
                            <th>Name</th>
                        </tr>
                    </thead>
                    <tbody>
                        {careers.map(career => (
                            <tr key={career.name}>
                                <td>{career.name}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
}

export default Careers;