import { Link } from 'react-router-dom';

export default function Landing() {
    return (
        <main className="landing">
            <h1 className="page-title">HoloChronicles</h1>
            <div className="flex flex-col gap-2">
                <Link to="/character" className="link">Character Builder</Link>
                <Link to="/data" className="link">Data Browser</Link>
                <Link to="/gm" className="link">GM Tools</Link>
                <Link to="/editor" className="link">Data Editor</Link>
            </div>
        </main>
    );
}