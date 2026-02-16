'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function NavBar() {
    const pathname = usePathname();

    return (
        <nav className="navbar">
            <div className="navbar-inner">
                <Link href="/" className="navbar-brand">
                    <span className="logo">🀄</span>
                    <h1>LearnChinese</h1>
                </Link>
                <div className="navbar-links">
                    <Link
                        href="/"
                        className={`nav-link ${pathname === '/' ? 'active' : ''}`}
                    >
                        🎬 Learn
                    </Link>
                    <Link
                        href="/vocabulary"
                        className={`nav-link ${pathname === '/vocabulary' ? 'active' : ''}`}
                    >
                        📚 My Vocabulary
                    </Link>
                </div>
            </div>
        </nav>
    );
}
