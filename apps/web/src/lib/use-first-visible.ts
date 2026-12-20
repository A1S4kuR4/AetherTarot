"use client";

import { useEffect, useRef } from "react";

// A mounted element may still be below the fold, inside a scroller, or on a
// background tab. Report only once the actual paragraph/card has painted.
export function useFirstVisible<T extends HTMLElement>(
  id: string | null,
  report: (id: string) => void,
) {
  const ref = useRef<T>(null);
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!ref.current || !id || sent.current === id || typeof IntersectionObserver === "undefined") return;
    const element = ref.current;

    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (!entry?.isIntersecting || entry.intersectionRatio <= 0) return;
      const check = () => {
        if (document.visibilityState !== "visible" || !element.isConnected || sent.current === id) return;
        // Wait for the entrance animation, including opacity on a parent.
        if (element.checkVisibility && !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
          frame = requestAnimationFrame(check);
          return;
        }
        sent.current = id;
        observer.disconnect();
        report(id);
      };
      frame = requestAnimationFrame(check);
    }, { threshold: [0, 0.01] });

    function observe() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      if (document.visibilityState === "visible" && sent.current !== id) observer.observe(element);
    }

    observe();
    document.addEventListener("visibilitychange", observe);
    return () => {
      document.removeEventListener("visibilitychange", observe);
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [id, report]);
  return ref;
}
