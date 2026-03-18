"use client";

import { useState, useEffect, useRef } from "react";
import Sidebar from "./components/Sidebar";
import ChatArea from "./components/ChatArea";
import UserSettingsModal from "./components/UserSettingsModal";
import { Trash2, GitFork } from "lucide-react";
import { Profile } from "@/lib/types";

export default function Layout() {
    const [threads, setThreads] = useState<any[]>([]);
    const [currentThreadId, setCurrentThreadId] = useState<string | null>(null);
    const [currentThread, setCurrentThread] = useState<any>(null);
    const [messages, setMessages] = useState<any[]>([]);
    const [sendingThreadIds, setSendingThreadIds] = useState<Set<string>>(new Set());
    const [clarifyingMsgIds, setClarifyingMsgIds] = useState<Set<string>>(new Set());
    const [refiningMsgIds, setRefiningMsgIds] = useState<Set<string>>(new Set());
    const [profiles, setProfiles] = useState<Profile[]>([]);
    const [activePane, setActivePane] = useState<'list' | 'chat' | 'reference'>('chat');
    const [selectedClarification, setSelectedClarification] = useState<any>(null);
    const [touchStart, setTouchStart] = useState<number | null>(null);
    const [touchEnd, setTouchEnd] = useState<number | null>(null);
    const [userId, setUserId] = useState<string | null>(null);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const currentThreadIdRef = useRef<string | null>(null);

    // Update body cursor class when loading state changes
    useEffect(() => {
        const isProcessing = sendingThreadIds.size > 0 || clarifyingMsgIds.size > 0 || refiningMsgIds.size > 0;
        if (isProcessing) {
            document.body.classList.add('processing');
        } else {
            document.body.classList.remove('processing');
        }
        
        // Cleanup on unmount
        return () => {
            document.body.classList.remove('processing');
        };
    }, [sendingThreadIds, clarifyingMsgIds, refiningMsgIds]);

    // Keep ref in sync with state
    useEffect(() => {
        currentThreadIdRef.current = currentThreadId;
    }, [currentThreadId]);

    const fetchThreads = async (uid: string) => {
        const res = await fetch(`/api/threads?userId=${uid}`);
        if (res.ok) {
            setThreads(await res.json());
        }
    };

    const loadThread = async (id: string, uid: string) => {
        setCurrentThreadId(id);
        const res = await fetch(`/api/threads/${id}?userId=${uid}`);
        if (res.ok) {
            const data = await res.json();
            setCurrentThread(data);
            setMessages(data.messages || []);
        }
    };

    const fetchProfiles = async () => {
        const res = await fetch("/api/profiles");
        if (res.ok) {
            setProfiles(await res.json());
        }
    };

    useEffect(() => {
        let uid = localStorage.getItem("userId");
        if (!uid) {
            uid = crypto.randomUUID();
            localStorage.setItem("userId", uid);
        }
        setUserId(uid);
        fetchThreads(uid);
        fetchProfiles();
    }, []);

    const handleNewThread = async (profileId?: string) => {
        if (!userId) return;
        const res = await fetch("/api/threads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title: "New Chat",
                profileId: profileId,
                userId: userId
            }),
        });
        if (res.ok) {
            const newThread = await res.json();
            setThreads([...threads, newThread]);
            loadThread(newThread.id, userId);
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
            // Call Chat API - backend handles persistence
            const res = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ threadId, content }),
            });

            if (res.ok) {
                const data = await res.json();
                
                // Only update UI if still viewing this thread
                if (currentThreadIdRef.current === threadId) {
                    // Replace optimistic user message with saved one (has real ID)
                    // Append assistant message directly
                    const savedUserMsg = data.savedUserMessage;
                    const assistantMsg = data.message;
                    
                    setMessages(prev => 
                        prev.map(m => 
                            m.id === tempUserId 
                                ? { ...savedUserMsg }
                                : m
                        ).concat(assistantMsg)
                    );
                    
                    // Refresh thread list to show updated title (if first message)
                    fetchThreads(userId!);
                }
            } else {
                const errorData = await res.json();
                // If we got savedUserMessage info, we could show retry option
                if (res.status >= 500) {
                    alert("Minimax Error. Please check your API configuration or contact the administrator.");
                } else {
                    alert(errorData.error || "Failed to get response");
                }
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

    const handleRetry = async (messageId: string) => {
        const threadId = currentThreadId;
        if (!threadId) return;

        // Store current messages for rollback on failure
        const previousMessages = [...messages];

        // Find message index and remove all subsequent messages (in memory)
        const msgIndex = messages.findIndex(m => m.id === messageId);
        if (msgIndex === -1) return;

        // Keep messages up to and including the retry message
        const truncatedMessages = messages.slice(0, msgIndex + 1);
        setMessages(truncatedMessages);

        setSendingThreadIds(prev => new Set(prev).add(threadId));

        try {
            const res = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    threadId,
                    retryMessageId: messageId
                })
            });

            if (res.ok) {
                const data = await res.json();
                // Append the new assistant message
                setMessages(prev => [...prev, data.message]);
            } else {
                // On failure: restore original messages
                setMessages(previousMessages);
                const err = await res.json();
                alert(err.error || "Retry failed");
            }
        } catch (e) {
            // On error: restore original messages
            setMessages(previousMessages);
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
        if (!currentThreadId || !userId) return;

        // Find message content to use as title
        const msg = messages.find(m => m.id === messageId);
        const titleSnippet = msg?.content ? msg.content.substring(0, 20) + "..." : "Forked Chat";

        const res = await fetch("/api/threads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title: `Fork: ${titleSnippet}`,
                parentId: currentThreadId,
                forkedFromMsgId: messageId,
                profileId: currentThread?.profileId,
                userId: userId
            }),
        });

        if (res.ok) {
            const newThread = await res.json();
            await fetchThreads(userId);
            await loadThread(newThread.id, userId);
        }
    };

    const handleClarify = async (messageId: string, fragment: string, question: string, fragmentEnd: number) => {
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
                    fragmentEnd,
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

    const handleRefine = async (messageId: string, fragment: string, guidance: string, fragmentEnd: number) => {
        if (!currentThreadId) return;

        const msgIndex = messages.findIndex(m => m.id === messageId);
        if (msgIndex === -1) return;

        const contextMsgsToPass = messages.slice(0, msgIndex + 1);

        // Track this message as having an in-flight refinement
        setRefiningMsgIds(prev => new Set(prev).add(messageId));
        try {
            const res = await fetch("/api/refine", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    targetMsgId: messageId,
                    fragment,
                    guidance,
                    fragmentEnd,
                    contextMessages: contextMsgsToPass
                }),
            });

            if (res.ok) {
                const updatedMessage = await res.json();
                // Update the message in local state
                setMessages(prev => prev.map(m =>
                    m.id === messageId ? updatedMessage : m
                ));
            } else {
                alert("Refinement failed");
            }
        } catch (e) {
            console.error("Failed to refine", e);
            alert("Refinement failed");
        } finally {
            setRefiningMsgIds(prev => {
                const next = new Set(prev);
                next.delete(messageId);
                return next;
            });
        }
    };

    const handleEditMessage = async (messageId: string, content: string) => {
        try {
            const res = await fetch(`/api/messages/${messageId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ content }),
            });

            if (res.ok) {
                const updatedMessage = await res.json();
                setMessages(prev => prev.map(m =>
                    m.id === messageId ? updatedMessage : m
                ));
            } else {
                alert("Failed to update message");
            }
        } catch (e) {
            console.error("Failed to edit message", e);
            alert("Failed to edit message");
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

    const handleRemoveOlder = async (messageId: string) => {
        if (!currentThreadId || !userId) return;
        try {
            const res = await fetch("/api/messages/remove-older", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    threadId: currentThreadId,
                    messageId,
                    userId
                }),
            });

            if (res.ok) {
                // Find message index and remove all preceding messages
                const msgIndex = messages.findIndex(m => m.id === messageId);
                if (msgIndex !== -1) {
                    setMessages(messages.slice(msgIndex));
                }
            } else {
                const err = await res.json();
                alert(err.error || "Failed to remove older messages");
            }
        } catch (e) {
            console.error("Failed to remove older messages", e);
            alert("Failed to remove older messages");
        }
    };

    const handleDeleteThread = async (id: string) => {
        if (!userId) return;
        try {
            const res = await fetch(`/api/threads/${id}?userId=${userId}`, {
                method: 'DELETE'
            });
            if (res.ok) {
                if (currentThreadId === id) {
                    setCurrentThreadId(null);
                    setCurrentThread(null);
                    setMessages([]);
                }
                await fetchThreads(userId);
            }
        } catch (e) {
            console.error("Failed to delete thread", e);
        }
    };    const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
        const checkMobile = () => setIsMobile(window.innerWidth <= 768);
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    return (
        <div className={`main-layout ${activePane}-active`}>
            <div 
                className={`sidebar-pane ${activePane === 'list' ? 'active' : ''}`}
                inert={(isMobile && activePane !== 'list') ? true : undefined}
            >
                <Sidebar
                    currentThreadId={currentThreadId}
                    onSelectThread={(id) => {
                        if (userId) loadThread(id, userId);
                        setActivePane('chat');
                    }}
                    onNewThread={(pid) => {
                        handleNewThread(pid);
                        setActivePane('chat');
                    }}
                    onDeleteThread={handleDeleteThread}
                    threads={threads}
                    profiles={profiles}
                    onClose={() => setActivePane('chat')}
                    onOpenSettings={() => setIsSettingsOpen(true)}
                />
            </div>
            
            <div 
                className={`chat-pane ${activePane === 'chat' ? 'active' : ''}`}
                inert={(isMobile && activePane !== 'chat') ? true : undefined}
            >
                {activePane === 'list' && (
                    <div className="mobile-overlay" onClick={() => setActivePane('chat')} />
                )}
                <ChatArea
                    threadId={currentThreadId}
                    currentThread={currentThread}
                    messages={messages}
                    onSendMessage={handleSendMessage}
                    onNewThread={() => handleNewThread()}
                    onFork={handleFork}
                    onRetry={handleRetry}
                    onClarify={handleClarify}
                    onRefine={handleRefine}
                    onDeleteClarification={handleDeleteClarification}
                    onEditMessage={handleEditMessage}
                    onRemoveOlder={handleRemoveOlder}
                    isSending={sendingThreadIds.has(currentThreadId ?? '')}
                    clarifyingMsgIds={new Set([...Array.from(clarifyingMsgIds), ...Array.from(refiningMsgIds)])}
                    selectedClarification={selectedClarification}
                    onSelectClarification={(c) => {
                        setSelectedClarification(c);
                        if (c) setActivePane('reference');
                    }}
                    onToggleSidebar={() => setActivePane('list')}
                />
            </div>
 
            {selectedClarification && (
                <div 
                    className={`reference-pane ${activePane === 'reference' ? 'active' : ''}`}
                    inert={(isMobile && activePane !== 'reference') ? true : undefined}
                >
                    <div className="clarification-sidebar">
                        <div className="clarification-header">
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                    onClick={() => {
                                        if (confirm("Delete this reference?")) {
                                            handleDeleteClarification(selectedClarification.id);
                                            setSelectedClarification(null);
                                            setActivePane('chat');
                                        }
                                    }}
                                    className="delete-btn"
                                    title="Delete Reference"
                                    aria-label="Delete reference"
                                >
                                    <Trash2 size={16} aria-hidden="true" />
                                </button>
                                <button 
                                    onClick={() => {
                                        setSelectedClarification(null);
                                        setActivePane('chat');
                                    }} 
                                    className="close-btn" 
                                    title="Close"
                                    aria-label="Close reference sidebar"
                                >
                                    ✕
                                </button>
                            </div>
                            <h3>Reference</h3>
                        </div>
                        <div className="clarification-body">
                            <div className="c-fragment"><strong>Fragment:</strong><br />"{selectedClarification.fragment}"</div>
                            <div className="c-q"><strong>Q:</strong> {selectedClarification.question}</div>
                            <div className="c-a"><strong>A:</strong> {selectedClarification.answer}</div>
                        </div>
                    </div>
                </div>
            )}

            {userId && (
                <UserSettingsModal
                    userId={userId}
                    isOpen={isSettingsOpen}
                    onClose={() => setIsSettingsOpen(false)}
                />
            )}
        </div>
    );
}
