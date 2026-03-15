"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Settings as SettingsIcon, MessageSquare, Plus, Trash2, Edit2, Save, X } from "lucide-react";

interface Profile {
    id: string;
    name: string;
    baseUrl: string;
    apiKey: string;
    modelName: string;
    systemMessage: string;
}

export default function SettingsPage() {
    const [profiles, setProfiles] = useState<Profile[]>([]);
    const [editingProfile, setEditingProfile] = useState<Partial<Profile> | null>(null);
    const [status, setStatus] = useState<"idle" | "loading" | "saving" | "error">("idle");

    useEffect(() => {
        fetchProfiles();
    }, []);

    const fetchProfiles = async () => {
        setStatus("loading");
        try {
            const res = await fetch("/api/profiles");
            if (res.ok) {
                setProfiles(await res.json());
                setStatus("idle");
            } else {
                setStatus("error");
            }
        } catch {
            setStatus("error");
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingProfile) return;

        setStatus("saving");
        const isNew = !editingProfile.id;
        const url = isNew ? "/api/profiles" : `/api/profiles/${editingProfile.id}`;
        const method = isNew ? "POST" : "PUT";

        try {
            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(editingProfile),
            });
            if (res.ok) {
                setEditingProfile(null);
                fetchProfiles();
            } else {
                setStatus("error");
            }
        } catch {
            setStatus("error");
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Are you sure you want to delete this profile?")) return;
        try {
            const res = await fetch(`/api/profiles/${id}`, { method: "DELETE" });
            if (res.ok) {
                fetchProfiles();
            }
        } catch (e) {
            console.error("Delete failed", e);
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

            <div className="settings-content">
                <div className="profiles-header">
                    <h3>API Profiles</h3>
                    <button className="add-btn" onClick={() => setEditingProfile({
                        name: "",
                        baseUrl: "https://api.minimax.io/anthropic/v1/messages",
                        apiKey: "",
                        modelName: "MiniMax-M2.5-highspeed",
                        systemMessage: "You are a helpful assistant."
                    })}>
                        <Plus size={18} /> New Profile
                    </button>
                </div>

                {editingProfile && (
                    <div className="settings-card editing">
                        <h4>{editingProfile.id ? "Edit Profile" : "Create Profile"}</h4>
                        <form onSubmit={handleSave} className="settings-form">
                            <div className="form-group">
                                <label>Profile Name</label>
                                <input
                                    value={editingProfile.name || ""}
                                    onChange={e => setEditingProfile({ ...editingProfile, name: e.target.value })}
                                    placeholder="e.g. My Fast Model"
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Base URL</label>
                                <input
                                    value={editingProfile.baseUrl || ""}
                                    onChange={e => setEditingProfile({ ...editingProfile, baseUrl: e.target.value })}
                                    placeholder="https://api.minimax.io/anthropic/v1/messages"
                                />
                            </div>
                            <div className="form-group">
                                <label>API Key</label>
                                <input
                                    type="password"
                                    value={editingProfile.apiKey || ""}
                                    onChange={e => setEditingProfile({ ...editingProfile, apiKey: e.target.value })}
                                    placeholder="Enter API Key"
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label>Model Name</label>
                                <input
                                    value={editingProfile.modelName || ""}
                                    onChange={e => setEditingProfile({ ...editingProfile, modelName: e.target.value })}
                                    placeholder="MiniMax-M2.5-highspeed"
                                />
                            </div>
                            <div className="form-group">
                                <label>System Message</label>
                                <textarea
                                    rows={4}
                                    value={editingProfile.systemMessage || ""}
                                    onChange={e => setEditingProfile({ ...editingProfile, systemMessage: e.target.value })}
                                    placeholder="You are a helpful assistant."
                                />
                            </div>
                            <div className="form-actions">
                                <button type="button" className="cancel-btn" onClick={() => setEditingProfile(null)}>
                                    <X size={18} /> Cancel
                                </button>
                                <button type="submit" className="save-btn" disabled={status === "saving"}>
                                    <Save size={18} /> {status === "saving" ? "Saving..." : "Save Profile"}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                <div className="profiles-list">
                    {profiles.map(p => (
                        <div key={p.id} className="profile-item">
                            <div className="profile-info">
                                <strong>{p.name}</strong>
                                <span>{p.modelName}</span>
                            </div>
                            <div className="profile-actions">
                                <button onClick={() => setEditingProfile(p)} title="Edit"><Edit2 size={18} /></button>
                                <button onClick={() => handleDelete(p.id)} title="Delete" className="delete"><Trash2 size={18} /></button>
                            </div>
                        </div>
                    ))}
                    {profiles.length === 0 && status !== "loading" && (
                        <p className="empty-msg">No profiles configured yet. Create one to get started!</p>
                    )}
                </div>
            </div>
        </div>
    );
}
