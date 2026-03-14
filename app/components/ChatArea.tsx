"use client";

import { useState, useRef, useEffect } from "react";
import { Send, GitFork, MessageCircleQuestion, Trash2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";

type Clarification = {
    id: string;
    fragment: string;
    question: string;
    answer: string;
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
    onFork: (messageId: string) => void;
    onClarify: (messageId: string, fragment: string, question: string) => void;
    onDeleteClarification: (clarificationId: string) => void;
    isSending: boolean;
    clarifyingMsgIds?: Set<string>;
};

export default function ChatArea({
    threadId,
    messages,
    onSendMessage,
    onFork,
    onClarify,
    onDeleteClarification,
    isSending,
    clarifyingMsgIds
}: ChatAreaProps) {
    const [input, setInput] = useState("");
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const [selectedText, setSelectedText] = useState("");
    const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
    const [clarifyMode, setClarifyMode] = useState(false);
    const [clarifyQuestion, setClarifyQuestion] = useState("");
    const [selectedClarification, setSelectedClarification] = useState<Clarification | null>(null);
    const [selectionCoords, setSelectionCoords] = useState<{ top: number; left: number } | null>(null);

    // Auto-scroll to bottom
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, isSending]);

    // Handle text selection for clarifications
    useEffect(() => {
        const handleMouseUp = () => {
            const text = window.getSelection()?.toString();
            if (text && text.trim().length > 0) {
                setSelectedText(text.trim());
                // Find closest message container
                const sel = window.getSelection();
                if (sel && sel.anchorNode && sel.rangeCount > 0) {
                    const el = sel.anchorNode.parentElement?.closest('.message-bubble');
                    if (el) {
                        const messageId = el.getAttribute('data-id');
                        setActiveMessageId(messageId);
                        
                        // Get selection coordinates
                        const range = sel.getRangeAt(0);
                        const rect = range.getBoundingClientRect();
                        setSelectionCoords({
                            top: rect.top + window.scrollY - 10,
                            left: rect.left + window.scrollX + (rect.width / 2)
                        });
                    }
                }
            } else if (!clarifyMode) {
                setSelectedText("");
                setActiveMessageId(null);
                setSelectionCoords(null);
            }
        };
        document.addEventListener("mouseup", handleMouseUp);
        return () => document.removeEventListener("mouseup", handleMouseUp);
    }, [clarifyMode]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (input.trim()) {
            onSendMessage(input);
            setInput("");
        }
    };

    const handleClarifySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (activeMessageId && selectedText && clarifyQuestion.trim()) {
            onClarify(activeMessageId, selectedText, clarifyQuestion);
            setClarifyMode(false);
            setClarifyQuestion("");
            setSelectedText("");
            window.getSelection()?.removeAllRanges();
        }
    };

    const renderMessage = (msg: Message) => {
        let messageContent = msg.content;
        const unplacedClarifications: any[] = [];

        if (msg.clarifications && msg.clarifications.length > 0) {
            msg.clarifications.forEach((c, idx) => {
                const btnHtml = `<button class="clarification-tag-btn inline-ref-btn" data-c-id="${c.id}">[${idx + 1}]</button>`;

                // Attempt to place inline
                if (messageContent.includes(c.fragment)) {
                    messageContent = messageContent.replace(c.fragment, c.fragment + btnHtml);
                } else {
                    const regex = new RegExp(c.fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
                    if (regex.test(messageContent)) {
                        messageContent = messageContent.replace(regex, (match) => match + btnHtml);
                    } else {
                        unplacedClarifications.push({ ...c, index: idx + 1 });
                    }
                }
            });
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
                            setSelectedClarification(clarification);
                        }
                    }
                }}
            >
                <div className="message-bubble" data-id={msg.id}>
                    <div className="message-content markdown-body">
                        <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[rehypeRaw]}
                        >
                            {messageContent}
                        </ReactMarkdown>
                    </div>

                    {/* Actions (Fork, Clarify helper) */}
                    {msg.role === 'assistant' && (
                        <div className="message-actions">
                            <button
                                className="action-btn"
                                onClick={(e) => { e.stopPropagation(); onFork(msg.id); }}
                                title="Fork conversation from here"
                            >
                                <GitFork size={14} /> Fork
                            </button>
                        </div>
                    )}



                    {/* Render Unplaced Clarifications via fallback tags */}
                    {unplacedClarifications.length > 0 && (
                        <div className="clarification-tags">
                            {unplacedClarifications.map((c) => (
                                <button
                                    key={c.id}
                                    className="clarification-tag-btn"
                                    onClick={(e) => { e.stopPropagation(); setSelectedClarification(c as Clarification); }}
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
            <div className="chat-empty-state">
                <div className="welcome-logo">✨</div>
                <h2>Welcome to Minimax Chat</h2>
                <p>Select a thread from the sidebar or start a new conversation.</p>
                <p className="tip">Tip: In an existing chat, you can fork threads or select text to ask inline clarifications!</p>
            </div>
        );
    }

    return (
        <div className="chat-area-layout">
            <div className="chat-area">
                <div className="messages-container">
                    {messages.map(msg => renderMessage(msg))}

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
                        <button type="submit" disabled={!input.trim()} className="send-btn">
                            <Send size={18} />
                        </button>
                    </form>
                </div>
            </div>

            {/* Right Side Panel for Clarifications */}
            {selectedClarification && (
                <div className="clarification-sidebar">
                    <div className="clarification-header">
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                                onClick={() => {
                                    if (confirm("Delete this reference?")) {
                                        onDeleteClarification(selectedClarification.id);
                                        setSelectedClarification(null);
                                    }
                                }}
                                className="delete-btn"
                                title="Delete Reference"
                            >
                                <Trash2 size={16} />
                            </button>
                            <button onClick={() => setSelectedClarification(null)} className="close-btn" title="Close">✕</button>
                        </div>
                        <h3>Reference</h3>
                    </div>
                    <div className="clarification-body">
                        <div className="c-fragment"><strong>Fragment:</strong><br />"{selectedClarification.fragment}"</div>
                        <div className="c-q"><strong>Q:</strong> {selectedClarification.question}</div>
                        <div className="c-a"><strong>A:</strong> {selectedClarification.answer}</div>
                    </div>
                </div>
            )}

            {/* Floating Clarification Button */}
            {selectionCoords && !clarifyMode && (
                <button
                    className="floating-clarify-btn"
                    style={{
                        top: selectionCoords.top,
                        left: selectionCoords.left,
                    }}
                    onClick={(e) => {
                        e.stopPropagation();
                        setClarifyMode(true);
                        setSelectionCoords(null);
                    }}
                >
                    <MessageCircleQuestion size={16} /> Clarify
                </button>
            )}

            {/* Clarification Modal */}
            {clarifyMode && (
                <div className="modal-overlay" onClick={() => { setClarifyMode(false); setClarifyQuestion(""); }}>
                    <div className="modal-content clarification-modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>Clarify Selection</h3>
                            <button className="close-btn" onClick={() => { setClarifyMode(false); setClarifyQuestion(""); }}>✕</button>
                        </div>
                        <div className="modal-body">
                            <div className="clarification-fragment-box">
                                <span className="label">Selected Text:</span>
                                <div className="fragment-text">"{selectedText}"</div>
                            </div>
                            <form onSubmit={handleClarifySubmit} className="modal-form">
                                <div className="form-group">
                                    <label>What would you like to clarify?</label>
                                    <textarea
                                        autoFocus
                                        value={clarifyQuestion}
                                        onChange={(e) => setClarifyQuestion(e.target.value)}
                                        placeholder="Ask a question about this part of the message..."
                                        rows={3}
                                    />
                                </div>
                                <div className="modal-actions">
                                    <button type="button" className="cancel-btn" onClick={() => { setClarifyMode(false); setClarifyQuestion(""); }}>Cancel</button>
                                    <button type="submit" className="submit-btn" disabled={!clarifyQuestion.trim()}>Ask Question</button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
