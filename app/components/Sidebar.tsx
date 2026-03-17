"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, MessageSquare, ChevronRight, ChevronDown, Trash2, X, Settings } from "lucide-react";
import { Profile } from "@/lib/types";

type Thread = {
    id: string;
    title: string;
    parentId: string | null;
};

type SidebarProps = {
    currentThreadId: string | null;
    onSelectThread: (id: string) => void;
    onNewThread: (profileId: string) => void;
    onDeleteThread: (id: string) => void;
    threads: Thread[];
    profiles: Profile[];
    onClose?: () => void;
    onOpenSettings: () => void;
};

export default function Sidebar({ currentThreadId, onSelectThread, onNewThread, onDeleteThread, threads, profiles, onClose, onOpenSettings }: SidebarProps) {
    // Build a tree structure
    const buildTree = (threadsList: Thread[], parentId: string | null = null): any[] => {
        return threadsList
            .filter((t) => t.parentId === parentId)
            .map((t) => ({
                ...t,
                children: buildTree(threadsList, t.id),
            }));
    };

    const threadTree = buildTree(threads);

    const ThreadNode = ({ node, level, onDeleteThread }: { node: any; level: number; onDeleteThread: (id: string) => void }) => {
        const [expanded, setExpanded] = useState(true);
        const hasChildren = node.children && node.children.length > 0;
        const isSelected = currentThreadId === node.id;

        return (
            <div className="thread-node-container" style={{ paddingLeft: `${level * 12}px` }}>
                <button
                    className={`thread-item ${isSelected ? "selected" : ""}`}
                    onClick={() => onSelectThread(node.id)}
                    aria-current={isSelected ? "true" : undefined}
                    aria-label={`Conversation: ${node.title}`}
                >
                    <div className="thread-item-left">
                        {hasChildren ? (
                            <button
                                className="expand-btn"
                                onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
                                aria-expanded={expanded}
                                aria-label={expanded ? "Collapse sub-threads" : "Expand sub-threads"}
                            >
                                {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                            </button>
                        ) : (
                            <span className="expand-placeholder" aria-hidden="true" />
                        )}
                        <MessageSquare size={16} className="thread-icon" aria-hidden="true" />
                        <span className="thread-title">{node.title}</span>
                    </div>
                    <button
                        className="delete-thread-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm("Are you sure you want to delete this conversation?")) {
                                onDeleteThread(node.id);
                            }
                        }}
                        aria-label={`Delete conversation: ${node.title}`}
                        title="Delete this thread"
                    >
                        <Trash2 size={16} aria-hidden="true" />
                    </button>
                </button>
                {expanded && hasChildren && (
                    <div className="thread-children">
                        {node.children.map((child: any) => (
                            <ThreadNode key={child.id} node={child} level={level + 1} onDeleteThread={onDeleteThread} />
                        ))}
                    </div>
                )}
            </div>
        );
    };

    const [selectedProfileId, setSelectedProfileId] = useState<string>("");

    useEffect(() => {
        if (profiles.length > 0 && !selectedProfileId) {
            setSelectedProfileId(profiles[0].id);
        }
    }, [profiles, selectedProfileId]);

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: '0.5rem' }}>
                    <div className="profile-selector-container" style={{ flex: 1 }}>
                        <label htmlFor="profile-select">Profile:</label>
                        <select
                            id="profile-select"
                            value={selectedProfileId}
                            onChange={(e) => setSelectedProfileId(e.target.value)}
                            className="profile-select"
                        >
                            {profiles.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                        </select>
                    </div>
                    {onClose && (
                        <button onClick={onClose} className="close-sidebar-btn" title="Close Sidebar">
                            <X size={16} />
                        </button>
                    )}
                </div>
                <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                    <button
                        onClick={() => onNewThread(selectedProfileId)}
                        className="new-chat-btn"
                        style={{ flex: 1 }}
                        disabled={!selectedProfileId}
                    >
                        <Plus size={16} />
                        <span>New Chat</span>
                    </button>
                    <button
                        onClick={onOpenSettings}
                        className="sidebar-settings-btn"
                        title="User Settings"
                        aria-label="Open User Settings"
                    >
                        <Settings size={20} />
                    </button>
                </div>
            </div>

            <div className="sidebar-threads">
                {threadTree.length === 0 ? (
                    <div className="empty-threads">No history yet.</div>
                ) : (
                    threadTree.map((node) => <ThreadNode key={node.id} node={node} level={0} onDeleteThread={onDeleteThread} />)
                )}
            </div>

        </aside>
    );
}
