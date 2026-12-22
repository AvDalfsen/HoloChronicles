import React, { useEffect, useState } from 'react';
import { readSetting } from '@/lib/browserSettings';
import { CHARACTER_KEY } from '@/stores/characterStorage';

export default function CharacterJsonPage() {
    const [characterJson, setCharacterJson] = useState<string | null>(null);

    useEffect(() => {
        const storedCharacter = readSetting(CHARACTER_KEY);
        if (storedCharacter) {
            try {
                const parsed = JSON.parse(storedCharacter);
                setCharacterJson(JSON.stringify(parsed, null, 2)); // pretty print
            } catch (e) {
                setCharacterJson('Error parsing character JSON.');
            }
        } else {
            setCharacterJson('No character found in localStorage.');
        }
    }, []);

    return (
        <div className="page">
            <h1 className="page-title">Stored Character JSON</h1>
            <pre className="code-block">
                {characterJson}
            </pre>
        </div>
    );
}