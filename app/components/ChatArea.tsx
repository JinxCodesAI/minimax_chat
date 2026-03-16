"use client";

import { useState, useRef, useEffect } from "react";
import { Send, GitFork, MessageCircleQuestion, Trash2, Plus, Menu, Wand2, Edit2, Check, X, RotateCcw, ArrowUp } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";

// Find the best raw-markdown end position for a fragment, using selectionFraction to disambiguate duplicates
function findBestFragmentEnd(rawContent: string, fragment: string, fraction: number): number {
    const matches: { start: number; end: number }[] = [];

    // Build a markdown-aware regex: allow optional *_~` around each word
    const mdM = '[*_~`]*';
    const words = fragment.split(/\s+/).filter(Boolean);
    if (words.length === 0) return -1;
    const pattern = words.map(w =>
        mdM + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + mdM
    ).join('\\s+');
    const regex = new RegExp(pattern, 'gi');

    let m;
    while ((m = regex.exec(rawContent)) !== null) {
        matches.push({ start: m.index, end: m.index + m[0].length });
        regex.lastIndex = m.index + 1; // allow overlapping
    }

    if (matches.length === 0) return -1;
    if (matches.length === 1) return matches[0].end;

    // Disambiguate: pick match closest to the expected fractional position
    const targetPos = fraction * rawContent.length;
    let best = matches[0];
    let bestDiff = Infinity;
    for (const match of matches) {
        const diff = Math.abs(match.end - targetPos);
        if (diff < bestDiff) { bestDiff = diff; best = match; }
    }
    return best.end;
}

type Clarification = {
    id: string;
    fragment: string;
    question: string;
    answer: string;
    fragmentEnd?: number;
};

type Message = {
    id: string;
    role: string;
    content: string;
    clarifications?: Clarification[];
};

type ChatAreaProps = {
    threadId: string | null;
    messages: Message[];
    onSendMessage: (content: string) => void;
    onNewThread: () => void;
    onFork: (messageId: string) => void;
    onRetry: (messageId: string) => void;
    onClarify: (messageId: string, fragment: string, question: string, fragmentEnd: number) => void;
    onRefine: (messageId: string, fragment: string, guidance: string, fragmentEnd: number) => void;
    onDeleteClarification: (clarificationId: string) => void;
    onEditMessage: (messageId: string, content: string) => void;
    onRemoveOlder: (messageId: string) => void;
    isSending: boolean;
    currentThread: any;
    clarifyingMsgIds?: Set<string>;
    selectedClarification: Clarification | null;
    onSelectClarification: (c: Clarification | null) => void;
    onToggleSidebar: () => void;
};

export default function ChatArea({
    threadId,
    messages,
    onSendMessage,
    onNewThread,
    onFork,
    onRetry,
    onClarify,
    onRefine,
    onDeleteClarification,
    onEditMessage,
    onRemoveOlder,
    isSending,
    currentThread,
    clarifyingMsgIds,
    selectedClarification,
    onSelectClarification,
    onToggleSidebar,
}: ChatAreaProps) {
    const [input, setInput] = useState("");
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const [selectedText, setSelectedText] = useState("");
    const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
    const [selectionMode, setSelectionMode] = useState<"clarify" | "refine" | null>(null);
    const [selectionInput, setSelectionInput] = useState("");
    const [selectionCoords, setSelectionCoords] = useState<{ top: number; left: number } | null>(null);
    const [selectionFraction, setSelectionFraction] = useState(0);
    const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
    const [editContent, setEditContent] = useState("");
    const editTextareaRef = useRef<HTMLTextAreaElement>(null);
    const [removingOlderMsgId, setRemovingOlderMsgId] = useState<string | null>(null);

    // Auto-resize textarea
    useEffect(() => {
        if (editingMessageId && editTextareaRef.current) {
            editTextareaRef.current.style.height = 'auto';
            editTextareaRef.current.style.height = editTextareaRef.current.scrollHeight + 'px';
        }
    }, [editContent, editingMessageId]);

    // Auto-scroll to bottom
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, isSending]);

    // Handle text selection for clarifications
    useEffect(() => {
        const handleSelection = () => {
            const sel = window.getSelection();
            const text = sel?.toString();

            if (text && text.trim().length > 0) {
                // Ignore selection if inside an input or textarea
                if (sel?.anchorNode?.parentElement?.closest('input, textarea')) return;

                setSelectedText(text.trim());
                // Find closest message container
                if (sel && sel.anchorNode && sel.rangeCount > 0) {
                    const el = sel.anchorNode.parentElement?.closest('.message-bubble');
                    if (el) {
                        const messageId = el.getAttribute('data-id');
                        setActiveMessageId(messageId);

                        const range = sel.getRangeAt(0);
                        const rect = range.getBoundingClientRect();

                        // Use a small delay for touch devices to ensure the selection is finalized
                        setSelectionCoords({
                            top: rect.top + window.scrollY - 15,
                            left: rect.left + window.scrollX + (rect.width / 2)
                        });

                        // Compute selection fraction for position disambiguation
                        try {
                            const msgContentEl = el.querySelector('.message-content');
                            if (msgContentEl) {
                                const preRange = document.createRange();
                                preRange.selectNodeContents(msgContentEl);
                                preRange.setEnd(range.endContainer, range.endOffset);
                                const textBefore = preRange.toString();
                                const fullText = msgContentEl.textContent || '';
                                setSelectionFraction(fullText.length > 0 ? textBefore.length / fullText.length : 0);
                            }
                        } catch (e) {
                            setSelectionFraction(0);
                        }
                    }
                }
            } else if (!selectionMode) {
                setSelectedText("");
                setActiveMessageId(null);
                setSelectionCoords(null);
            }
        };

        document.addEventListener("mouseup", handleSelection);
        document.addEventListener("touchend", handleSelection);
        return () => {
            document.removeEventListener("mouseup", handleSelection);
            document.removeEventListener("touchend", handleSelection);
        };
    }, [selectionMode]);

    // Focus trapping for modals
    useEffect(() => {
        if (!selectionMode) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setSelectionMode(null);
                setSelectionInput("");
                return;
            }

            if (e.key === 'Tab') {
                const modal = document.querySelector('.selection-modal');
                if (!modal) return;

                const focusableElements = modal.querySelectorAll('button, textarea, input, [tabindex="0"]');
                const firstElement = focusableElements[0] as HTMLElement;
                const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

                if (e.shiftKey) {
                    if (document.activeElement === firstElement) {
                        lastElement.focus();
                        e.preventDefault();
                    }
                } else {
                    if (document.activeElement === lastElement) {
                        firstElement.focus();
                        e.preventDefault();
                    }
                }
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [selectionMode]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (input.trim()) {
            onSendMessage(input);
            setInput("");
        }
    };

    const handleSelectionSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (activeMessageId && selectedText && selectionInput.trim()) {
            const msg = messages.find(m => m.id === activeMessageId);
            // For clarify we need fragmentEnd. For refine, the LLM will determine unique markers.
            const fragmentEnd = msg ? findBestFragmentEnd(msg.content, selectedText, selectionFraction) : -1;
            const end = fragmentEnd >= 0 ? fragmentEnd : 0;

            if (selectionMode === "clarify") {
                onClarify(activeMessageId, selectedText, selectionInput, end);
            } else if (selectionMode === "refine") {
                onRefine(activeMessageId, selectedText, selectionInput, end);
            }

            setSelectionMode(null);
            setSelectionInput("");
            setSelectedText("");
            window.getSelection()?.removeAllRanges();
        }
    };

    const handleStartEdit = (msg: Message) => {
        setEditingMessageId(msg.id);
        setEditContent(msg.content);
    };

    const handleCancelEdit = () => {
        setEditingMessageId(null);
        setEditContent("");
    };

    const handleConfirmEdit = (messageId: string) => {
        if (editContent.trim()) {
            onEditMessage(messageId, editContent);
        }
        setEditingMessageId(null);
        setEditContent("");
    };

    const renderMessage = (msg: Message, index: number) => {
        let messageContent = msg.content;
        const unplacedClarifications: any[] = [];

        if (msg.clarifications && msg.clarifications.length > 0) {
            // Separate positioned vs unpositioned clarifications
            const positioned: { c: Clarification; idx: number }[] = [];
            msg.clarifications.forEach((c, idx) => {
                if (c.fragmentEnd != null && c.fragmentEnd >= 0) {
                    positioned.push({ c, idx: idx + 1 });
                } else {
                    unplacedClarifications.push({ ...c, index: idx + 1 });
                }
            });

            // Sort by position descending so insertions don't shift earlier positions
            positioned.sort((a, b) => b.c.fragmentEnd! - a.c.fragmentEnd!);
            for (const { c, idx } of positioned) {
                const btnHtml = `<button class="clarification-tag-btn inline-ref-btn" data-c-id="${c.id}">[${idx}]</button>`;
                let pos = c.fragmentEnd!;
                // Skip past any closing markdown markers at this position
                while (pos < messageContent.length && '*_~`'.includes(messageContent[pos])) pos++;
                messageContent = messageContent.slice(0, pos) + btnHtml + messageContent.slice(pos);
            }
        }

        return (
            <div
                key={msg.id}
                className={`message-wrapper ${msg.role}`}
                onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.classList.contains('inline-ref-btn')) {
                        const cid = target.getAttribute('data-c-id');
                        const clarification = msg.clarifications?.find(c => c.id === cid);
                        if (clarification) {
                            onSelectClarification(clarification);
                        }
                    }
                }}
            >
                <div className="message-bubble" data-id={msg.id}>
                    <div className="message-content markdown-body">
                        {editingMessageId === msg.id ? (
                            <div className={`edit-container ${msg.role}`}>
                                <textarea
                                    ref={editTextareaRef}
                                    className="edit-textarea"
                                    value={editContent}
                                    onChange={(e) => setEditContent(e.target.value)}
                                    autoFocus
                                />
                                <div className="edit-actions">
                                    <button
                                        className="edit-action-btn confirm"
                                        onClick={() => handleConfirmEdit(msg.id)}
                                        title="Confirm"
                                    >
                                        <Check size={16} />
                                    </button>
                                    <button
                                        className="edit-action-btn cancel"
                                        onClick={handleCancelEdit}
                                        title="Cancel"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                rehypePlugins={[rehypeRaw]}
                            >
                                {messageContent}
                            </ReactMarkdown>
                        )}
                    </div>

                    {/* Actions (Fork, Clarify helper, Edit, Retry) */}
                    {!editingMessageId && (
                        <div className="message-actions">
                            <button
                                className="action-btn edit-btn"
                                onClick={(e) => { e.stopPropagation(); handleStartEdit(msg); }}
                                title="Edit message"
                            >
                                <Edit2 size={16} aria-hidden="true" /> Edit
                            </button>
                            {msg.role === 'user' && (
                                <button
                                    className="action-btn"
                                    onClick={(e) => { e.stopPropagation(); onRetry(msg.id); }}
                                    aria-label={`Retry from message: ${msg.content.substring(0, 30)}...`}
                                    title="Retry from this message"
                                >
                                    <RotateCcw size={16} aria-hidden="true" /> Retry
                                </button>
                            )}
                            {msg.role === 'user' && index > 0 && (
                                <button
                                    className="action-btn"
                                    onClick={(e) => { e.stopPropagation(); setRemovingOlderMsgId(msg.id); }}
                                    title="Remove older messages"
                                >
                                    <ArrowUp size={16} aria-hidden="true" /> Remove older
                                </button>
                            )}
                            {msg.role === 'assistant' && (
                                <button
                                    className="action-btn"
                                    onClick={(e) => { e.stopPropagation(); onFork(msg.id); }}
                                    aria-label={`Fork conversation from message: ${msg.content.substring(0, 30)}...`}
                                    title="Fork conversation from here"
                                >
                                    <GitFork size={16} aria-hidden="true" /> Fork
                                </button>
                            )}
                        </div>
                    )}



                    {/* Render Unplaced Clarifications via fallback tags */}
                    {unplacedClarifications.length > 0 && (
                        <div className="clarification-tags">
                            {unplacedClarifications.map((c) => (
                                <button
                                    key={c.id}
                                    className="clarification-tag-btn"
                                    onClick={(e) => { e.stopPropagation(); onSelectClarification(c as Clarification); }}
                                    title="View Clarification"
                                >
                                    [{c.index}]
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Loading state for clarification */}
                    {clarifyingMsgIds?.has(msg.id) && (
                        <div className="clarification-generating">
                            <span className="dot"></span><span className="dot"></span><span className="dot"></span>
                            <span style={{ marginLeft: "8px", fontSize: "0.8rem", color: "var(--text-muted)" }}>Generating reference...</span>
                        </div>
                    )}
                </div>
            </div>
        );
    };

    if (!threadId) {
        return (
            <div className="chat-area-layout">
                <div className="chat-area">
                    <header className="mobile-chat-header">
                        <button onClick={onToggleSidebar} className="menu-btn" aria-label="Open Sidebar" title="Open Sidebar">
                            <Menu size={24} aria-hidden="true" />
                        </button>
                        <h1>Yet Another Chat</h1>
                        <div style={{ display: 'flex' }}>
                            <button onClick={onNewThread} className="new-chat-shortcut-btn" aria-label="Start New Chat" title="New Chat">
                                <Plus size={16} aria-hidden="true" />
                            </button>
                        </div>
                    </header>
                    <div className="chat-empty-state">
                        <div className="welcome-logo">✨</div>
                        <h2>Welcome to Yet Another Chat</h2>
                        <p>Select a thread from the sidebar or start a new conversation.</p>
                        <p className="tip">Tip: In an existing chat, you can fork threads or select text to ask inline clarifications!</p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="chat-area-layout">
            <div className={`chat-area ${selectedClarification ? 'has-sidebar' : ''}`}>
                <header className="mobile-chat-header">
                    <button onClick={onToggleSidebar} className="menu-btn" aria-label="Open Sidebar" title="Open Sidebar">
                        <Menu size={24} aria-hidden="true" />
                    </button>
                    <h1>{messages.find(m => m.role === 'user')?.content.substring(0, 20) || 'New Chat'}</h1>
                    <div style={{ display: 'flex' }}>
                        <button onClick={onNewThread} className="new-chat-shortcut-btn" aria-label="Start New Chat" title="New Chat">
                            <Plus size={16} aria-hidden="true" />
                        </button>
                        {selectedClarification && (
                            <button onClick={() => onSelectClarification(selectedClarification)} className="info-btn active" aria-label="View selected reference" title="View selected reference">
                                <MessageCircleQuestion size={16} aria-hidden="true" />
                            </button>
                        )}
                    </div>
                </header>
                <div className="messages-container" role="log" aria-label="Chat messages" aria-live="polite">
                    {messages.map((msg, idx) => renderMessage(msg, idx))}

                    {isSending && (
                        <div className="message-wrapper assistant loading">
                            <div className="message-bubble">
                                <span className="dot"></span>
                                <span className="dot"></span>
                                <span className="dot"></span>
                            </div>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>

                <div className="chat-input-container">
                    <form onSubmit={handleSubmit} className="chat-input-form">
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Type your message..."
                        />
                        <button type="submit" disabled={!input.trim()} className="send-btn" aria-label="Send message">
                            <Send size={16} aria-hidden="true" />
                        </button>
                    </form>
                </div>
            </div>

            {/* Right Side Panel for Clarifications removed - now handled in Layout */}

            {/* Floating Selection Menu */}
            {selectionCoords && !selectionMode && (
                <div
                    className="floating-selection-menu"
                    style={{
                        top: selectionCoords.top,
                        left: selectionCoords.left,
                    }}
                >
                    <button
                        className="floating-menu-btn clarify-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            setSelectionMode("clarify");
                        }}
                    >
                        <MessageCircleQuestion size={16} /> Clarify
                    </button>
                    <div className="menu-divider"></div>
                    <button
                        className="floating-menu-btn refine-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            setSelectionMode("refine");
                        }}
                    >
                        <Wand2 size={16} /> Refine
                    </button>
                </div>
            )}

            {/* Selection Modal (Clarify or Refine) */}
            {selectionMode && (
                <div className="modal-overlay" onClick={() => { setSelectionMode(null); setSelectionInput(""); }}>
                    <div className="modal-content selection-modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>{selectionMode === "clarify" ? "Clarify Selection" : "Refine Selection"}</h3>
                            <button className="close-btn" onClick={() => { setSelectionMode(null); setSelectionInput(""); }}>✕</button>
                        </div>
                        <div className="modal-body">
                            <div className="selection-fragment-box">
                                <span className="label">Selected Text:</span>
                                <div className="fragment-text">"{selectedText}"</div>
                            </div>
                            <form onSubmit={handleSelectionSubmit} className="modal-form">
                                <div className="form-group">
                                    <label>
                                        {selectionMode === "clarify"
                                            ? "What would you like to clarify?"
                                            : "How should I improve this?"}
                                    </label>
                                    <textarea
                                        autoFocus
                                        value={selectionInput}
                                        onChange={(e) => setSelectionInput(e.target.value)}
                                        placeholder={selectionMode === "clarify"
                                            ? "Ask a question about this part..."
                                            : "E.g. make it more formal, simpler..."}
                                        rows={3}
                                    />
                                </div>
                                <div className="modal-actions">
                                    <button type="button" className="cancel-btn" onClick={() => { setSelectionMode(null); setSelectionInput(""); }}>Cancel</button>
                                    <button
                                        type="submit"
                                        className={`submit-btn ${selectionMode}-btn`}
                                        disabled={!selectionInput.trim()}
                                    >
                                        {selectionMode === "clarify" ? "Ask Question" : "Refine"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Remove Older Confirmation Modal */}
            {removingOlderMsgId && (
                <div className="modal-overlay" onClick={() => setRemovingOlderMsgId(null)}>
                    <div className="modal-content selection-modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>Confirm Deletion</h3>
                            <button className="close-btn" onClick={() => setRemovingOlderMsgId(null)}>✕</button>
                        </div>
                        <div className="modal-body">
                            <p style={{ marginBottom: '16px' }}>
                                This operation will delete old messages and can't be reversed.
                                {currentThread?.parentId
                                    ? " This change will affect only this fork."
                                    : " Consider forking before proceeding."}
                            </p>
                            <div className="modal-actions">
                                <button type="button" className="cancel-btn" onClick={() => setRemovingOlderMsgId(null)}>Cancel</button>
                                <button
                                    type="button"
                                    className="submit-btn clarify-btn"
                                    onClick={() => {
                                        onRemoveOlder(removingOlderMsgId);
                                        setRemovingOlderMsgId(null);
                                    }}
                                >
                                    Confirm
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
