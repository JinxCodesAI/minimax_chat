"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Settings as SettingsIcon, MessageSquare } from "lucide-react";

export default function SettingsPage() {
    const [apiKey, setApiKey] = useState("");
    const [status, setStatus] = useState<"idle" | "saving" | "success" | "error">("idle");

    useEffect(() => {
        fetch("/api/config?key=minimax_api_key")
            .then((res) => res.json())
            .then((data) => {
                if (data.value) setApiKey(data.value);
            });
    }, []);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus("saving");
        try {
            const res = await fetch("/api/config", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ key: "minimax_api_key", value: apiKey }),
            });
            if (res.ok) {
                setStatus("success");
                setTimeout(() => setStatus("idle"), 2000);
            } else {
                setStatus("error");
            }
        } catch {
            setStatus("error");
        }
    };

    return (
        <div className="settings-container">
            <nav className="settings-nav">
                <Link href="/" className="nav-link">
                    <MessageSquare size={20} />
                    <span>Back to Chat</span>
                </Link>
                <h2><SettingsIcon size={24} /> Settings</h2>
            </nav>

            <div className="settings-card">
                <h3>API Configuration</h3>
                <p className="settings-description">
                    Set your Minimax API credentials here. They are stored locally in your database.
                </p>

                <form onSubmit={handleSave} className="settings-form">
                    <div className="form-group">
                        <label htmlFor="apiKey">Minimax API Key</label>
                        <input
                            id="apiKey"
                            type="password"
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            placeholder="Enter your Minimax API Key"
                            required
                        />
                    </div>

                    <button
                        type="submit"
                        className={`save-btn ${status}`}
                        disabled={status === "saving"}
                    >
                        {status === "saving" ? "Saving..." : status === "success" ? "Saved!" : "Save Settings"}
                    </button>
                </form>
            </div>
        </div>
    );
}
