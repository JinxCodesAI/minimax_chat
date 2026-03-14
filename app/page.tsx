"use client";

import { useState, useEffect, useRef } from "react";
import Sidebar from "./components/Sidebar";
import ChatArea from "./components/ChatArea";

export default function Layout() {
    const [threads, setThreads] = useState<any[]>([]);
    const [currentThreadId, setCurrentThreadId] = useState<string | null>(null);
    const [messages, setMessages] = useState<any[]>([]);
    const [sendingThreadIds, setSendingThreadIds] = useState<Set<string>>(new Set());
    const [clarifyingMsgIds, setClarifyingMsgIds] = useState<Set<string>>(new Set());
    const currentThreadIdRef = useRef<string | null>(null);

    // Keep ref in sync with state
    useEffect(() => {
        currentThreadIdRef.current = currentThreadId;
    }, [currentThreadId]);

    const fetchThreads = async () => {
        const res = await fetch("/api/threads");
        if (res.ok) {
            setThreads(await res.json());
        }
    };

    const loadThread = async (id: string) => {
        setCurrentThreadId(id);
        const res = await fetch(`/api/threads/${id}`);
        if (res.ok) {
            const data = await res.json();
            setMessages(data.messages || []);
        }
    };

    useEffect(() => {
        fetchThreads();
    }, []);

    const handleNewThread = async () => {
        const res = await fetch("/api/threads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "New Chat" }),
        });
        if (res.ok) {
            const newThread = await res.json();
            setThreads([...threads, newThread]);
            loadThread(newThread.id);
        }
    };

    const handleSendMessage = async (content: string) => {
        const threadId = currentThreadId;
        if (!threadId) return;

        // Optimistic: add user message to UI
        const tempUserId = Date.now().toString();
        const newUserMsg = { id: tempUserId, role: "user", content };
        setMessages((prev) => [...prev, newUserMsg]);

        // Track this thread as having an in-flight send
        setSendingThreadIds(prev => new Set(prev).add(threadId));

        try {
            // Save user message to DB
            await fetch("/api/messages", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ threadId, role: "user", content }),
            });

            // Prepare context for AI
            const allMsgs = [...messages, newUserMsg].map(m => ({
                role: m.role,
                content: m.content
            }));

            // Call Chat API
            const res = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ messages: allMsgs, threadId }),
            });

            if (res.ok) {
                const data = await res.json();
                const aiContent = data.message.content;

                // Save AI message to DB (always — correctness)
                await fetch("/api/messages", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ threadId, role: "assistant", content: aiContent }),
                });

                // Only update UI if still viewing this thread
                if (currentThreadIdRef.current === threadId) {
                    loadThread(threadId);
                }
            } else {
                alert("Minimax Error. Ensure your API key is configured in Settings.");
            }
        } catch (e) {
            console.error(e);
        } finally {
            setSendingThreadIds(prev => {
                const next = new Set(prev);
                next.delete(threadId);
                return next;
            });
        }
    };

    const handleFork = async (messageId: string) => {
        if (!currentThreadId) return;

        // Find message content to use as title
        const msg = messages.find(m => m.id === messageId);
        const titleSnippet = msg?.content ? msg.content.substring(0, 20) + "..." : "Forked Chat";

        const res = await fetch("/api/threads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title: `Fork: ${titleSnippet}`,
                parentId: currentThreadId,
                forkedFromMsgId: messageId
            }),
        });

        if (res.ok) {
            const newThread = await res.json();
            await fetchThreads();
            await loadThread(newThread.id);
        }
    };

    const handleClarify = async (messageId: string, fragment: string, question: string) => {
        if (!currentThreadId) return;

        const msgIndex = messages.findIndex(m => m.id === messageId);
        if (msgIndex === -1) return;

        const contextMsgsToPass = messages.slice(0, msgIndex + 1);

        // Track this message as having an in-flight clarification
        setClarifyingMsgIds(prev => new Set(prev).add(messageId));
        try {
            const res = await fetch("/api/clarify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    targetMsgId: messageId,
                    fragment,
                    question,
                    contextMessages: contextMsgsToPass
                }),
            });

            if (res.ok) {
                const clarification = await res.json();
                // Optimistic merge: append the new clarification into local state (UX only)
                setMessages(prev => prev.map(m =>
                    m.id === messageId
                        ? { ...m, clarifications: [...(m.clarifications || []), clarification] }
                        : m
                ));
            }
        } catch (e) {
            console.error("Failed to clarify", e);
        } finally {
            setClarifyingMsgIds(prev => {
                const next = new Set(prev);
                next.delete(messageId);
                return next;
            });
        }
    };

    const handleDeleteClarification = async (clarificationId: string) => {
        try {
            const res = await fetch(`/api/clarify/${clarificationId}`, {
                method: 'DELETE'
            });

            if (res.ok) {
                setMessages(prev => prev.map(m => ({
                    ...m,
                    clarifications: m.clarifications?.filter((c: any) => c.id !== clarificationId)
                })));
            }
        } catch (e) {
            console.error("Failed to delete clarification", e);
        }
    };

    const handleDeleteThread = async (id: string) => {
        try {
            const res = await fetch(`/api/threads/${id}`, {
                method: 'DELETE'
            });
            if (res.ok) {
                if (currentThreadId === id) {
                    setCurrentThreadId(null);
                    setMessages([]);
                }
                await fetchThreads();
            }
        } catch (e) {
            console.error("Failed to delete thread", e);
        }
    };

    return (
        <div className="main-layout">
            <Sidebar
                currentThreadId={currentThreadId}
                onSelectThread={loadThread}
                onNewThread={handleNewThread}
                onDeleteThread={handleDeleteThread}
                threads={threads}
            />
            <div style={{ flex: 1 }}>
                <ChatArea
                    threadId={currentThreadId}
                    messages={messages}
                    onSendMessage={handleSendMessage}
                    onFork={handleFork}
                    onClarify={handleClarify}
                    onDeleteClarification={handleDeleteClarification}
                    isSending={sendingThreadIds.has(currentThreadId ?? '')}
                    clarifyingMsgIds={clarifyingMsgIds}
                />
            </div>
        </div>
    );
}
