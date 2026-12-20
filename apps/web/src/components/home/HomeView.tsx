"use client";

import { useCallback, useEffect, useRef, useState, type WheelEvent } from "react";

import IntroSection from "./sections/IntroSection";
import KnowledgeSection from "./sections/KnowledgeSection";
import MindsetSection from "./sections/MindsetSection";
import FinalGateSection from "./sections/FinalGateSection";
import PaginationDots from "./PaginationDots";

const SNAP_VIEWPORT = "(min-width: 1024px) and (min-height: 860px)";

interface HomeViewProps {
  anonymousDailyReadingLimit: number;
  icpNumber: string | null;
}

export default function HomeView({ anonymousDailyReadingLimit, icpNumber }: HomeViewProps) {
  const [activeSection, setActiveSection] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const wheelLockRef = useRef(false);

  const getSections = useCallback(() => {
    return containerRef.current?.querySelectorAll<HTMLElement>(
      ":scope > .scroll-snap-section",
    );
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(media.matches);

    update();
    media.addEventListener("change", update);

    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const index = Number(entry.target.getAttribute("data-index"));
            setActiveSection(index);
          }
        });
      },
      { 
        threshold: 0.5,
        rootMargin: "-64px 0px 0px 0px",
      },
    );

    const sections = getSections();
    sections?.forEach((section) => observer.observe(section));

    return () => observer.disconnect();
  }, [getSections]);

  const scrollToSection = useCallback(
    (index: number) => {
      const container = containerRef.current;
      const sections = getSections();

      if (!container || !sections?.[index]) {
        return;
      }

      if (window.matchMedia(SNAP_VIEWPORT).matches) {
        const targetTop = sections[index].offsetTop;
        container.scrollTo({
          top: targetTop,
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
      } else {
        const rect = sections[index].getBoundingClientRect();
        const absoluteTop = rect.top + window.scrollY;
        const topBarHeight = 64;
        window.scrollTo({
          top: absoluteTop - topBarHeight,
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
      }

      setActiveSection(index);
    },
    [getSections, prefersReducedMotion],
  );

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaY) < 8 || event.ctrlKey || !window.matchMedia(SNAP_VIEWPORT).matches) {
      return;
    }

    event.preventDefault();

    if (wheelLockRef.current) {
      return;
    }

    const sections = getSections();
    const total = sections?.length ?? 0;
    const nextIndex = Math.max(
      0,
      Math.min(total - 1, activeSection + (event.deltaY > 0 ? 1 : -1)),
    );

    if (nextIndex === activeSection) {
      return;
    }

    wheelLockRef.current = true;
    scrollToSection(nextIndex);
    window.setTimeout(() => {
      wheelLockRef.current = false;
    }, prefersReducedMotion ? 100 : 700);
  };

  return (
    <div className="relative bg-paper viewport-workspace">
      {/* Pagination Dots */}
      <PaginationDots 
        total={4} 
        active={activeSection} 
        onChange={scrollToSection} 
      />

      {/* Snap Scroll Container */}
      <div 
        ref={containerRef}
        data-testid="home-snap-container"
        className="scroll-snap-container hide-scrollbar"
        onWheel={handleWheel}
      >
        {/* Section 0: Intro */}
        <div data-index="0" className="scroll-snap-section">
          <IntroSection anonymousDailyReadingLimit={anonymousDailyReadingLimit} />
        </div>

        {/* Section 1: Knowledge */}
        <div data-index="1" className="scroll-snap-section">
          <KnowledgeSection />
        </div>

        {/* Section 2: Mindset */}
        <div data-index="2" className="scroll-snap-section">
          <MindsetSection />
        </div>

        {/* Section 3: The Fork / Final Gate */}
        <div data-index="3" className="scroll-snap-section">
          <FinalGateSection icpNumber={icpNumber} />
        </div>
      </div>
    </div>
  );
}
