import { useTheme } from '@/components/ui/theme-context';
import { Sun, Moon, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { login, signup } from '@/api/authentication';
import { Button } from '@/components/ui/button';

const TopBar = () => {
    const { theme, toggleTheme } = useTheme();

    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [email, setEmail] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [isSignup, setIsSignup] = useState(false);
    const [isLoggedIn, setIsLoggedIn] = useState(false); //TODO ensure persistent login in localstorage
    const [errorMessage, setErrorMessage] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async () => {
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
                        <Button variant="secondary" size="sm" onClick={() => { setModalOpen(true); setIsSignup(false); }}>
                            Login
                        </Button>
                    )}
                    <Button variant="onPrimary" size="icon" onClick={toggleTheme} aria-label="Toggle dark mode">
                        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                    </Button>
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
                        <div className="flex flex-col gap-3">
                            <input
                                type="text"
                                placeholder="Username"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                className="input"
                            />
                            <input
                                type="password"
                                placeholder="Password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="input"
                            />
                            {isSignup && (
                                <input
                                    type="email"
                                    placeholder="Email (optional)"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="input"
                                />
                            )}
                            <Button className="mt-2" onClick={handleSubmit} disabled={loading}>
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
                        </div>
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