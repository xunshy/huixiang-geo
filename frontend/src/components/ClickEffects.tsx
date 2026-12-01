"use client";

import { useEffect } from "react";

const RIPPLE_TARGETS = ".btn, .tap, [data-ripple]";

/**
 * One delegated pointerdown listener that drops an ink ripple at the press point
 * of any button-like element. No per-component wiring, and it stays off for
 * users who prefer reduced motion.
 */
export function ClickEffects() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    const onPointerDown = (e: PointerEvent) => {
      if (reduce.matches || e.button !== 0) return;
      const target = (e.target as Element | null)?.closest<HTMLElement>(RIPPLE_TARGETS);
      if (!target || target.matches(":disabled, [aria-disabled='true']")) return;

      const rect = target.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 2;
      const ripple = document.createElement("span");
      ripple.className = "ripple";
      ripple.style.width = ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      target.classList.add("has-ripple");
      target.append(ripple);
      ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return null;
}
