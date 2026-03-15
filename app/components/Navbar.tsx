"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare, HelpCircle } from "lucide-react";

export default function Navbar() {
    const pathname = usePathname();

    const isActive = (path: string) => pathname === path;

    return (
        <nav className="navbar">
            <div className="navbar-container">
                <div className="navbar-left">
                    <Link href="/" className="navbar-logo">
                        <span className="logo-icon">✨</span>
                        <div className="logo-group">
                            <span className="logo-text">Yet Another Chat</span>
                            <span className="logo-subtitle">powered by minimax.io</span>
                        </div>
                    </Link>
                    <div className="navbar-links">
                        <Link 
                            href="/" 
                            className={`navbar-link ${isActive("/") ? "active" : ""}`}
                        >
                            <MessageSquare size={16} />
                            <span>Chat</span>
                        </Link>
                        <Link 
                            href="/why" 
                            className={`navbar-link ${isActive("/why") ? "active" : ""}`}
                        >
                            <HelpCircle size={16} />
                            <span>Why</span>
                        </Link>
                    </div>
                </div>
            </div>
        </nav>
    );
}
