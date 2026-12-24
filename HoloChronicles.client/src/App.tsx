import { Routes, Route } from 'react-router-dom';
import Landing from '@/pages/mainLanding';
import CharacterLanding from '@/pages/characterLanding';
import CharacterJsonPage from '@/pages/testCharacter';
import NotFound from '@/pages/notFound';
import SiteLayout from '@/layouts/siteLayout';
//import DataLanding from '@/pages/dataLanding';
//import GMLanding from '@/pages/gmLanding';
//import EditorLanding from '@/pages/editorLanding';

import CharacterRouter from './routers/characterRouter';
import { OpenCharacterCheck } from '@/components/character/openCharacterCheck';

export default function App() {
    return (
        <Routes>
            <Route element={<SiteLayout />}>
                <Route path="/" element={<Landing />} />
                {/*<Route path="/data/*" element={<DataLanding />} />*/}
                {/*<Route path="/gm/*" element={<GMLanding />} />*/}
                {/*<Route path="/editor/*" element={<EditorLanding />} />*/}

                <Route path="/character" element={<CharacterLanding />} />
                <Route element={<OpenCharacterCheck />}>
                    {/* Nested route that kicks in once you go into actual character creation */}
                    <Route path="/character/build/*" element={<CharacterRouter />} />
                </Route>
                <Route path="/character/testCharacter/*" element={<main className="main-content"><CharacterJsonPage /></main>} />
                <Route path="*" element={<main className="main-content"><NotFound /></main>} />
            </Route>
        </Routes>
    );
}