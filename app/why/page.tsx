"use client";

import { useState, useEffect, useRef } from "react";
import { GitFork, MessageCircleQuestion, Wand2, RotateCcw, Edit2, ChevronLeft, ChevronRight } from "lucide-react";

const features = [
    {
        title: "Fork",
        description: "Branch any conversation from any point. Explore different paths without losing context.",
        icon: <GitFork size={24} />
    },
    {
        title: "Clarify",
        description: "Select any part of a message and ask for details. Perfect for deep-diving into complex topics.",
        icon: <MessageCircleQuestion size={24} />
    },
    {
        title: "Refine",
        description: "Polish and iterate on message fragments in-place. Achieve the perfect phrasing effortlessly.",
        icon: <Wand2 size={24} />
    },
    {
        title: "Retry",
        description: "Not happy with the result? Quickly regenerate from any point in the history.",
        icon: <RotateCcw size={24} />
    },
    {
        title: "Edit",
        description: "Take control of the dialogue. Correct the AI or adjust your own messages seamlessly.",
        icon: <Edit2 size={24} />
    }
];

export default function WhyPage() {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [visibleItems, setVisibleItems] = useState(3);
    const [isTransitioning, setIsTransitioning] = useState(true);
    const [displayFeatures, setDisplayFeatures] = useState(features);

    useEffect(() => {
        const handleResize = () => {
            if (window.innerWidth < 640) setVisibleItems(1);
            else if (window.innerWidth < 1024) setVisibleItems(2);
            else setVisibleItems(3);
        };
        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    // For circular carousel, we clone the features
    // [Last 3] [Original] [First 3]
    useEffect(() => {
        const clonesStart = features.slice(-visibleItems);
        const clonesEnd = features.slice(0, visibleItems);
        setDisplayFeatures([...clonesStart, ...features, ...clonesEnd]);
        setCurrentIndex(visibleItems);
    }, [visibleItems]);

    const handleTransitionEnd = () => {
        if (currentIndex === 0) {
            setIsTransitioning(false);
            setCurrentIndex(features.length);
        } else if (currentIndex === displayFeatures.length - visibleItems) {
            setIsTransitioning(false);
            setCurrentIndex(visibleItems);
        }
    };

    useEffect(() => {
        if (!isTransitioning) {
            // Re-enable transitions on next tick
            const timeout = setTimeout(() => setIsTransitioning(true), 10);
            return () => clearTimeout(timeout);
        }
    }, [isTransitioning]);

    const next = () => {
        if (!isTransitioning) return;
        setCurrentIndex(prev => prev + 1);
    };

    const prev = () => {
        if (!isTransitioning) return;
        setCurrentIndex(prev => prev - 1);
    };

    // Auto-play
    useEffect(() => {
        const interval = setInterval(next, 5000);
        return () => clearInterval(interval);
    }, [isTransitioning, currentIndex]);

    const itemWidth = 100 / visibleItems;
    const translateX = -(currentIndex * itemWidth);

    return (
        <main className="why-page">
            <div className="why-container">
                <section className="meme-container">
                    <img
                        src="/assets/meme.png"
                        alt="Yet Another Chat Meme"
                        className="meme-image"
                    />
                </section>

                <section className="carousel-wrapper">
                    <div className="carousel-viewport">
                        <div
                            className="carousel-track"
                            style={{
                                transform: `translateX(${translateX}%)`,
                                transition: isTransitioning ? 'transform 0.6s cubic-bezier(0.23, 1, 0.32, 1)' : 'none'
                            }}
                            onTransitionEnd={handleTransitionEnd}
                        >
                            {displayFeatures.map((feature, idx) => (
                                <div key={idx} className="feature-tile">
                                    <div className="feature-icon">
                                        {feature.icon}
                                    </div>
                                    <h3>{feature.title}</h3>
                                    <p>{feature.description}</p>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="carousel-controls">
                        <button
                            className="carousel-btn"
                            onClick={prev}
                            aria-label="Previous feature"
                        >
                            <ChevronLeft size={20} />
                        </button>

                        <div className="carousel-dots">
                            {features.map((_, idx) => {
                                // Calculate active dot based on features index
                                let adjustedIndex = (currentIndex - visibleItems) % features.length;
                                if (adjustedIndex < 0) adjustedIndex += features.length;
                                return (
                                    <div
                                        key={idx}
                                        className={`dot ${adjustedIndex === idx ? "active" : ""}`}
                                        onClick={() => {
                                            if (!isTransitioning) return;
                                            setCurrentIndex(idx + visibleItems);
                                        }}
                                    />
                                );
                            })}
                        </div>

                        <button
                            className="carousel-btn"
                            onClick={next}
                            aria-label="Next feature"
                        >
                            <ChevronRight size={20} />
                        </button>
                    </div>
                </section>

                <section className="punchline-container">
                    <h2 className="punchline">Stay in control</h2>
                </section>
            </div>
        </main>
    );
}
