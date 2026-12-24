import { Routes, Route } from 'react-router-dom';
import Landing from '@/pages/mainLanding';
import CharacterLanding from '@/pages/characterLanding';
import CharacterJsonPage from '@/pages/testCharacter';
import NotFoundPage from '@/pages/notFound';
//import DataLanding from '@/pages/dataLanding';
//import GMLanding from '@/pages/gmLanding';
//import EditorLanding from '@/pages/editorLanding';

import CharacterRouter from './routers/characterRouter';
import { UnreadableSaveCheck } from '@/components/character/unreadableSave';

export default function App() {
    return (
        <Routes>
            <Route path="/" element={<Landing />} />
            {/*<Route path="/data/*" element={<DataLanding />} />*/}
            {/*<Route path="/gm/*" element={<GMLanding />} />*/}
            {/*<Route path="/editor/*" element={<EditorLanding />} />*/}

            {/* Nested route that kicks in once you go into actual character creation */}
            <Route element={<UnreadableSaveCheck />}>
                <Route path="/character" element={<CharacterLanding />} />
                <Route path="/character/build/*" element={<CharacterRouter />} />
            </Route>
            <Route path="/character/testCharacter/*" element={<CharacterJsonPage />} />
            <Route path="*" element={<NotFoundPage />} />
        </Routes>
    );
}