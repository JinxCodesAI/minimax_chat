"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, MessageSquare, Settings as SettingsIcon, ChevronRight, ChevronDown, Trash2 } from "lucide-react";

type Thread = {
    id: string;
    title: string;
    parentId: string | null;
};

type SidebarProps = {
    currentThreadId: string | null;
    onSelectThread: (id: string) => void;
    onNewThread: () => void;
    onDeleteThread: (id: string) => void;
    threads: Thread[];
};

export default function Sidebar({ currentThreadId, onSelectThread, onNewThread, onDeleteThread, threads }: SidebarProps) {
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
                <div
                    className={`thread-item ${isSelected ? "selected" : ""}`}
                    onClick={() => onSelectThread(node.id)}
                >
                    <div className="thread-item-left">
                        {hasChildren ? (
                            <button
                                className="expand-btn"
                                onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
                            >
                                {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </button>
                        ) : (
                            <span className="expand-placeholder" />
                        )}
                        <MessageSquare size={16} className="thread-icon" />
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
                        title="Delete this thread"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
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

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <button onClick={onNewThread} className="new-chat-btn">
                    <Plus size={18} />
                    <span>New Chat</span>
                </button>
            </div>

            <div className="sidebar-threads">
                {threadTree.length === 0 ? (
                    <div className="empty-threads">No history yet.</div>
                ) : (
                    threadTree.map((node) => <ThreadNode key={node.id} node={node} level={0} onDeleteThread={onDeleteThread} />)
                )}
            </div>

            <div className="sidebar-footer">
                <Link href="/settings" className="settings-link">
                    <SettingsIcon size={18} />
                    <span>Settings</span>
                </Link>
            </div>
        </aside>
    );
}
