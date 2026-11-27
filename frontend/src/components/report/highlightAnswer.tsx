"use client";

import React from "react";
import type { Citation } from "@/types/report";

interface HighlightedAnswerTextProps {
  text: string;
  brandAliases: string[];
  competitors: string[];
  citations: Citation[];
}

type SegmentKind = "text" | "brand" | "comp" | "cite";

interface TextSegment {
  kind: SegmentKind;
  value: string;
  citeIndex?: number;
  citeUrl?: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeUrlPattern(url: string): string {
  return url
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");
}

function buildSegments(
  text: string,
  brandAliases: string[],
  competitors: string[],
  citations: Citation[],
): TextSegment[] {
  const tokenMap = new Map<
    string,
    { kind: Exclude<SegmentKind, "text">; citeIndex?: number; citeUrl?: string }
  >();

  // Register brand aliases first so own brand always takes priority.
  for (const alias of brandAliases) {
    const trimmed = alias.trim();
    if (trimmed) {
      tokenMap.set(trimmed.toLowerCase(), { kind: "brand" });
    }
  }

  // Register citations (both path-stripped URL and bare domain).
  citations.forEach((cit, idx) => {
    const num = idx + 1;
    const urlToken = normalizeUrlPattern(cit.url);
    if (urlToken && !tokenMap.has(urlToken.toLowerCase())) {
      tokenMap.set(urlToken.toLowerCase(), {
        kind: "cite",
        citeIndex: num,
        citeUrl: cit.url,
      });
    }
    const domain = cit.domain.trim().replace(/^www\./i, "");
    if (domain && !tokenMap.has(domain.toLowerCase())) {
      tokenMap.set(domain.toLowerCase(), {
        kind: "cite",
        citeIndex: num,
        citeUrl: cit.url,
      });
    }
  });

  // Register competitor names.
  for (const comp of competitors) {
    const trimmed = comp.trim();
    if (trimmed && !tokenMap.has(trimmed.toLowerCase())) {
      tokenMap.set(trimmed.toLowerCase(), { kind: "comp" });
    }
  }

  const rawTokens = Array.from(
    new Set([
      ...brandAliases.map((s) => s.trim()).filter(Boolean),
      ...citations
        .flatMap((c) => [
          normalizeUrlPattern(c.url),
          c.domain.trim().replace(/^www\./i, ""),
        ])
        .filter(Boolean),
      ...competitors.map((s) => s.trim()).filter(Boolean),
    ]),
  ).sort((a, b) => b.length - a.length);

  if (rawTokens.length === 0) {
    return [{ kind: "text", value: text }];
  }

  const pattern = new RegExp(
    `(${rawTokens.map(escapeRegExp).join("|")})`,
    "gi",
  );

  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    const matched = match[0];
    const start = match.index ?? 0;
    if (start > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, start) });
    }
    const meta = tokenMap.get(matched.toLowerCase());
    if (meta) {
      segments.push({
        kind: meta.kind,
        value: matched,
        citeIndex: meta.citeIndex,
        citeUrl: meta.citeUrl,
      });
    } else {
      segments.push({ kind: "text", value: matched });
    }
    lastIndex = start + matched.length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) });
  }

  return segments;
}

export function HighlightedAnswerText({
  text,
  brandAliases,
  competitors,
  citations,
}: HighlightedAnswerTextProps) {
  const segments = React.useMemo(
    () => buildSegments(text, brandAliases, competitors, citations),
    [text, brandAliases, competitors, citations],
  );

  return (
    <p className="leading-[1.75] text-[#2b3550]">
      {segments.map((seg, i) => {
        if (seg.kind === "brand") {
          return <mark key={i}>{seg.value}</mark>;
        }
        if (seg.kind === "comp") {
          return (
            <span
              key={i}
              className="rounded bg-[#EEF0F3] px-1 py-[1px] font-medium text-ink"
            >
              {seg.value}
            </span>
          );
        }
        if (seg.kind === "cite") {
          return (
            <span key={i}>
              {seg.citeUrl ? (
                <a
                  href={seg.citeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ct text-ink no-underline hover:text-cite"
                >
                  {seg.value}
                </a>
              ) : (
                <span className="ct">{seg.value}</span>
              )}
              {seg.citeIndex ? <sup className="c">{seg.citeIndex}</sup> : null}
            </span>
          );
        }
        return <React.Fragment key={i}>{seg.value}</React.Fragment>;
      })}
    </p>
  );
}
