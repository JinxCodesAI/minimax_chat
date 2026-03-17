"use client";

import { useState, useEffect } from "react";
import { User, MessageSquare, Settings, Save, X, Clock } from "lucide-react";

type UserSettings = {
    userId: string;
    aboutMe: string;
    aiPreferences: string;
    reminderThresholdMinutes: number;
};

// Threshold options in minutes
const THRESHOLD_OPTIONS = [
    { value: 15, label: "15 minutes" },
    { value: 30, label: "30 minutes" },
    { value: 60, label: "1 hour" },
    { value: 120, label: "2 hours" },
    { value: 240, label: "4 hours" },
    { value: 480, label: "8 hours" },
    { value: 1440, label: "24 hours" },
];

type UserSettingsModalProps = {
    userId: string;
    isOpen: boolean;
    onClose: () => void;
};

export default function UserSettingsModal({ userId, isOpen, onClose }: UserSettingsModalProps) {
    const [settings, setSettings] = useState<UserSettings>({
        userId,
        aboutMe: "",
        aiPreferences: "",
        reminderThresholdMinutes: 240,
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [status, setStatus] = useState<"idle" | "success" | "error">("idle");

    useEffect(() => {
        if (isOpen && userId) {
            fetchSettings();
        }
    }, [isOpen, userId]);

    const fetchSettings = async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/user-settings?userId=${userId}`);
            if (res.ok) {
                const data = await res.json();
                setSettings(data);
            }
        } catch (error) {
            console.error("Failed to fetch settings", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        setStatus("idle");
        try {
            const res = await fetch("/api/user-settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(settings),
            });
            if (res.ok) {
                setStatus("success");
                setTimeout(() => {
                    setStatus("idle");
                    onClose();
                }, 1500);
            } else {
                setStatus("error");
            }
        } catch (error) {
            console.error("Failed to save settings", error);
            setStatus("error");
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div className="modal-title">
                        <User size={20} className="modal-icon" />
                        <h2>User Profile & AI Preferences</h2>
                    </div>
                    <button className="modal-close" onClick={onClose} aria-label="Close">
                        <X size={20} />
                    </button>
                </div>

                <div className="modal-body">
                    <p className="modal-description">
                        Information you provide here will be added to every system message to help the AI understand you better.
                    </p>

                    {loading ? (
                        <div className="modal-loading">Loading settings...</div>
                    ) : (
                        <div className="settings-form">
                            <div className="form-group">
                                <label htmlFor="aboutMe">
                                    <User size={16} />
                                    About Me
                                </label>
                                <textarea
                                    id="aboutMe"
                                    placeholder="e.g. I am a software engineer focused on React and Node.js. I like concise explanations."
                                    value={settings.aboutMe}
                                    onChange={(e) => setSettings({ ...settings, aboutMe: e.target.value })}
                                />
                                <span className="form-help">Briefly describe your background or context.</span>
                            </div>

                            <div className="form-group">
                                <label htmlFor="aiPrefs">
                                    <MessageSquare size={16} />
                                    AI Response Preferences
                                </label>
                                <textarea
                                    id="aiPrefs"
                                    placeholder="e.g. Always provide code examples. Be polite but direct. Avoid unnecessary jargon."
                                    value={settings.aiPreferences}
                                    onChange={(e) => setSettings({ ...settings, aiPreferences: e.target.value })}
                                />
                                <span className="form-help">How should the AI tailor its responses for you?</span>
                            </div>

                            <div className="form-group">
                                <label htmlFor="reminderThreshold">
                                    <Clock size={16} />
                                    Auto-Reminder Delay
                                </label>
                                <select
                                    id="reminderThreshold"
                                    value={settings.reminderThresholdMinutes}
                                    onChange={(e) => setSettings({ ...settings, reminderThresholdMinutes: parseInt(e.target.value) })}
                                >
                                    {THRESHOLD_OPTIONS.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                                <span className="form-help">Time of inactivity before AI receives a reminder about time passed.</span>
                            </div>
                        </div>
                    )}
                </div>

                <div className="modal-footer">
                    <button 
                        className={`save-btn ${status}`} 
                        onClick={handleSave} 
                        disabled={saving || loading}
                    >
                        {saving ? "Saving..." : status === "success" ? "Saved!" : status === "error" ? "Error!" : "Save Changes"}
                        {status === "idle" && !saving && <Save size={18} style={{marginLeft: '8px'}} />}
                    </button>
                    <button className="cancel-btn" onClick={onClose} disabled={saving}>
                        Cancel
                    </button>
                </div>
            </div>

            <style jsx>{`
                .modal-overlay {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(0, 0, 0, 0.7);
                    backdrop-filter: blur(4px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 3000;
                    animation: fadeIn 0.2s ease-out;
                }

                .modal-content {
                    background: #161b22;
                    border: 1px solid #30363d;
                    border-radius: 16px;
                    width: 90%;
                    max-width: 600px;
                    max-height: 90vh;
                    display: flex;
                    flex-direction: column;
                    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);
                    animation: slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1);
                }

                .modal-header {
                    padding: 1.5rem;
                    border-bottom: 1px solid #30363d;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }

                .modal-title {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                }

                .modal-title h2 {
                    margin: 0;
                    font-size: 1.25rem;
                    font-weight: 600;
                    color: #f0f6fc;
                }

                .modal-icon {
                    color: #58a6ff;
                }

                .modal-close {
                    background: none;
                    border: none;
                    color: #8b949e;
                    cursor: pointer;
                    padding: 4px;
                    border-radius: 6px;
                    transition: all 0.2s;
                }

                .modal-close:hover {
                    background: rgba(255, 255, 255, 0.1);
                    color: #f0f6fc;
                }

                .modal-body {
                    padding: 1.5rem;
                    overflow-y: auto;
                }

                .modal-description {
                    color: #8b949e;
                    font-size: 0.95rem;
                    line-height: 1.5;
                    margin-bottom: 2rem;
                }

                .settings-form {
                    display: flex;
                    flex-direction: column;
                    gap: 2rem;
                }

                .form-group {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }

                .form-group label {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    font-size: 0.9rem;
                    font-weight: 600;
                    color: #c9d1d9;
                }

                .form-group textarea {
                    background: #0d1117;
                    border: 1px solid #30363d;
                    border-radius: 8px;
                    color: #f0f6fc;
                    padding: 12px;
                    font-family: inherit;
                    font-size: 0.95rem;
                    min-height: 120px;
                    resize: vertical;
                    transition: border-color 0.2s;
                }

                .form-group textarea:focus {
                    outline: none;
                    border-color: #58a6ff;
                }

                .form-group select {
                    background: #0d1117;
                    border: 1px solid #30363d;
                    border-radius: 8px;
                    color: #f0f6fc;
                    padding: 12px;
                    font-family: inherit;
                    font-size: 0.95rem;
                    cursor: pointer;
                    transition: border-color 0.2s;
                }

                .form-group select:focus {
                    outline: none;
                    border-color: #58a6ff;
                }

                .form-help {
                    font-size: 0.8rem;
                    color: #8b949e;
                }

                .modal-loading {
                    padding: 4rem;
                    text-align: center;
                    color: #8b949e;
                }

                .modal-footer {
                    padding: 1.5rem;
                    border-top: 1px solid #30363d;
                    display: flex;
                    flex-direction: row-reverse;
                    gap: 12px;
                }

                .save-btn {
                    padding: 0.75rem 1.5rem;
                    border-radius: 8px;
                    border: none;
                    background: #238636;
                    color: white;
                    font-weight: 600;
                    font-size: 0.95rem;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    transition: all 0.2s;
                }

                .save-btn:hover:not(:disabled) {
                    background: #2ea043;
                }

                .save-btn:disabled {
                    opacity: 0.6;
                    cursor: not-allowed;
                }

                .save-btn.success {
                    background: #238636;
                }

                .save-btn.error {
                    background: #da3633;
                }

                .cancel-btn {
                    padding: 0.75rem 1.5rem;
                    border-radius: 8px;
                    border: 1px solid #30363d;
                    background: transparent;
                    color: #c9d1d9;
                    font-weight: 500;
                    cursor: pointer;
                    transition: all 0.2s;
                }

                .cancel-btn:hover {
                    background: rgba(255, 255, 255, 0.05);
                    border-color: #8b949e;
                }

                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }

                @keyframes slideUp {
                    from { transform: translateY(20px); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }
            `}</style>
        </div>
    );
}
