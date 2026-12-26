import { ReloadDataButton } from '@/components/ui/reloadDataButton';
import { ThemeMenu } from '@/components/ui/themeMenu';
import { X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState, type FormEvent } from 'react';
import { login, signup } from '@/api/authentication';
import { Button } from '@/components/ui/button';

const TopBar = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [email, setEmail] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [isSignup, setIsSignup] = useState(false);
    const [isLoggedIn, setIsLoggedIn] = useState(false); //TODO ensure persistent login in localstorage
    const [errorMessage, setErrorMessage] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault(); // the browser would reload the page otherwise
        setErrorMessage('');
        setLoading(true);

        try {
            let success = false;

            if (isSignup) {
                const { success, message } = await signup(username, password, email);
                if (success) {
                    setModalOpen(false);
                    setIsLoggedIn(true);
                } else {
                    setErrorMessage(message);
                }
            } else {
                const { success, message } = await login(username, password);
                if (success) {
                    setModalOpen(false);
                    setIsLoggedIn(true);
                } else {
                    setErrorMessage(message);
                }
            }
        } finally {
                setLoading(false);
            }
        };

    return (
        <>
            <header className="topbar">
                <div className="flex items-center gap-6">
                    <Link to="/" className="topbar-brand">
                        HoloChronicles
                    </Link>
                    <nav className="topbar-nav">
                        <Link to="/character" className="nav-link">Character</Link>
                        <Link to="/gm" className="nav-link">GM</Link>
                        <Link to="/data" className="nav-link">Data</Link>
                        <Link to="/editor" className="nav-link">Editor</Link>
                        <Link to="/character/testCharacter" className="nav-link">Character Json</Link>
                    </nav>
                </div>
                <div className="flex items-center gap-2">
                    {isLoggedIn ? (
                        <div className="flex items-center gap-2">
                            <span className="text-sm">Logged in as: {username}</span>
                            <Button variant="destructive" size="sm"
                                onClick={() => {
                                    setUsername('');
                                    setPassword('');
                                    setIsLoggedIn(false);
                                    //TODO ensure that user is moved to character landing upon logout
                                }}
                            >
                                Logout
                            </Button>
                        </div>
                    ) : (
                        <Button variant="onPrimary" size="sm" className="btn-bar" onClick={() => { setModalOpen(true); setIsSignup(false); }}>
                            Login
                        </Button>
                    )}
                    <ReloadDataButton />
                    <ThemeMenu />
                </div>
            </header>

            {modalOpen && (
                <div className="modal-backdrop">
                    <div className="dialog w-80 relative">
                        <Button variant="ghost" size="icon" className="absolute top-2 right-2" aria-label="Close" onClick={() => setModalOpen(false)}>
                            <X size={16} />
                        </Button>
                        <h2 className="dialog-title">
                            {isSignup ? 'Sign Up' : 'Login'}
                        </h2>
                        <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
                            <input
                                type="text"
                                aria-label="Username"
                                autoComplete="username"
                                autoFocus
                                required
                                placeholder="Username"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="input"
                            />
                            <input
                                type="password"
                                aria-label="Password"
                                autoComplete={isSignup ? 'new-password' : 'current-password'}
                                required
                                placeholder="Password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="input"
                            />
                            {isSignup && (
                                <input
                                    type="email"
                                    aria-label="Email (optional)"
                                    autoComplete="email"
                                    placeholder="Email (optional)"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="input"
                                />
                            )}
                            <Button type="submit" className="mt-2" disabled={loading}>
                                {loading ? (
                                    <>
                                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                                            <circle
                                                className="opacity-25"
                                                cx="12"
                                                cy="12"
                                                r="10"
                                                stroke="currentColor"
                                                strokeWidth="4"
                                            />
                                            <path
                                                className="opacity-75"
                                                fill="currentColor"
                                                d="M12 2a10 10 0 00-7.07 17.07l1.42-1.42A8 8 0 1112 4v4l5-5-5-5v4z"
                                            />
                                        </svg>
                                        Processing...
                                    </>
                                ) : (
                                    isSignup ? 'Register' : 'Login'
                                )}
                            </Button>

                            {errorMessage && (
                                <div className="text-sm error-text mt-2">
                                    {errorMessage}
                                </div>
                            )}
                        </form>
                        <div className="mt-4 text-center text-sm">
                            {isSignup ? (
                                <>
                                    Already have an account?{' '}
                                    <Button variant="link" size="inline" className="text-sm" onClick={() => setIsSignup(false)}>Login</Button>
                                </>
                            ) : (
                                <>
                                    Don't have an account yet?{' '}
                                    <Button variant="link" size="inline" className="text-sm" onClick={() => setIsSignup(true)}>Sign Up</Button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default TopBar;