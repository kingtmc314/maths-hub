import { useEffect, useRef, useState, useCallback } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  cleanLatex,
  cleanProseText,
  isRawLatexLine,
  parseMixedContent,
  renderLatexToHtml,
  SAFE_KATEX_OPTIONS,
  stripHtmlThenDecodeEntities,
  tokenizeInlineMath,
} from "@/lib/latexPreprocess";

export {
  cleanLatex,
  cleanProseText,
  isRawLatexLine,
  parseMixedContent,
  renderLatexToHtml,
  stripHtmlThenDecodeEntities,
  tokenizeInlineMath,
};

interface LatexRendererProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

export default function LatexRenderer({
  latex,
  displayMode = true,
  className = "",
}: LatexRendererProps) {
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!containerRef.current || !latex) return;

    const cleaned = cleanLatex(latex);

    try {
      katex.render(cleaned, containerRef.current, {
        ...SAFE_KATEX_OPTIONS,
        displayMode,
        throwOnError: false,
        trust: false,
        strict: false,
      });
    } catch {
      if (containerRef.current) {
        containerRef.current.textContent = cleaned;
      }
    }
  }, [latex, displayMode]);

  if (!displayMode) {
    return (
      <span
        ref={containerRef}
        className={`inline-block align-middle mx-0.5 ${className}`}
      />
    );
  }

  return (
    <span
      ref={containerRef}
      className={`block overflow-x-auto max-w-full py-0.5 ${className}`}
    />
  );
}

/* ─── Lightbox Component ─── */
interface LightboxProps {
  images: string[];
  currentIndex: number;
  onClose: () => void;
  onNavigate: (index: number) => void;
  lang: "zh" | "en";
}

function Lightbox({ images, currentIndex, onClose, onNavigate, lang }: LightboxProps) {
  const [scale, setScale] = useState(1);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && currentIndex > 0) onNavigate(currentIndex - 1);
      if (e.key === "ArrowRight" && currentIndex < images.length - 1) onNavigate(currentIndex + 1);
      if (e.key === "+" || e.key === "=") setScale(s => Math.min(s + 0.25, 3));
      if (e.key === "-") setScale(s => Math.max(s - 0.25, 0.5));
    },
    [onClose, onNavigate, currentIndex, images.length]
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleKeyDown]);

  useEffect(() => {
    setScale(1);
  }, [currentIndex]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
        aria-label={lang === "zh" ? "關閉" : "Close"}
      >
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      </button>

      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 bg-white/10 rounded-full px-3 py-1.5">
        <button
          onClick={e => { e.stopPropagation(); setScale(s => Math.max(s - 0.25, 0.5)); }}
          className="p-1 rounded-full hover:bg-white/20 text-white transition-colors"
          aria-label={lang === "zh" ? "縮小" : "Zoom out"}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14"/></svg>
        </button>
        <span className="text-white text-xs font-mono font-medium min-w-[3rem] text-center">
          {Math.round(scale * 100)}%
        </span>
        <button
          onClick={e => { e.stopPropagation(); setScale(s => Math.min(s + 0.25, 3)); }}
          className="p-1 rounded-full hover:bg-white/20 text-white transition-colors"
          aria-label={lang === "zh" ? "放大" : "Zoom in"}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>
        </button>
      </div>

      {images.length > 1 && currentIndex > 0 && (
        <button
          onClick={e => { e.stopPropagation(); onNavigate(currentIndex - 1); }}
          className="absolute left-4 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
          aria-label={lang === "zh" ? "上一張圖解" : "Previous diagram"}
        >
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
      )}
      {images.length > 1 && currentIndex < images.length - 1 && (
        <button
          onClick={e => { e.stopPropagation(); onNavigate(currentIndex + 1); }}
          className="absolute right-4 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
          aria-label={lang === "zh" ? "下一張圖解" : "Next diagram"}
        >
          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
        </button>
      )}

      {images.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 text-white/75 text-xs font-mono font-medium">
          {currentIndex + 1} / {images.length}
        </div>
      )}

      <div
        className="flex items-center justify-center w-full h-full p-12 overflow-auto"
        onClick={e => e.stopPropagation()}
      >
        <img
          src={images[currentIndex]}
          alt={lang === "zh" ? `題解圖解 ${currentIndex + 1}` : `Solution diagram ${currentIndex + 1}`}
          className="max-w-full max-h-full object-contain rounded-lg bg-white shadow-2xl transition-transform duration-200"
          style={{ transform: `scale(${scale})` }}
          draggable={false}
        />
      </div>
    </div>
  );
}

/* ─── SolutionBlock Component ─── */
interface SolutionBlockProps {
  solutionText: string;
  latexBlocks?: string[];
  solutionImages?: string[];
  showTextWithLatex?: boolean;
}

export function SolutionBlock({
  solutionText,
  latexBlocks = [],
  solutionImages,
  showTextWithLatex = false,
}: SolutionBlockProps) {
  const { lang } = useLanguage();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  const blocks = latexBlocks || [];
  if (!blocks.length && !solutionText && (!solutionImages || !solutionImages.length)) {
    return (
      <p className="text-sm text-muted-foreground italic">
        {lang === "zh" ? "暫無題解" : "No solution available"}
      </p>
    );
  }

  const openLightbox = (index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  const hasLatexBlocks = blocks.length > 0;
  const mixedParts = !hasLatexBlocks || showTextWithLatex
    ? parseMixedContent(solutionText)
    : [];

  return (
    <div className="space-y-3">
      {mixedParts.map((part, idx) => (
        <div key={`mixed-${idx}`} className="py-0.5">
          {part.type === "latex" ? (
            <div className="rounded-lg bg-slate-50/90 border border-slate-200/70 px-3 py-2 overflow-x-auto">
              <LatexRenderer latex={part.content} displayMode={true} />
            </div>
          ) : (
            <p className="text-sm text-slate-700 leading-relaxed">
              {part.tokens.map((tok, tIdx) =>
                tok.type === "inline-latex" ? (
                  <LatexRenderer key={tIdx} latex={tok.content} displayMode={false} />
                ) : (
                  <span key={tIdx}>{tok.content}</span>
                )
              )}
            </p>
          )}
        </div>
      ))}

      {hasLatexBlocks &&
        blocks.map((block, idx) => (
          <div
            key={`block-${idx}`}
            className="rounded-lg bg-slate-50/90 border border-slate-200/70 px-3 py-2 overflow-x-auto"
          >
            <LatexRenderer latex={block} displayMode={true} />
          </div>
        ))}

      {solutionImages && solutionImages.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-200/70">
          <p className="text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5 text-sky-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="m21 15-5-5L5 21" />
            </svg>
            {lang === "zh" ? "圖解" : "Diagram"}
            <span className="text-[11px] font-normal text-slate-400 ml-1">
              {lang === "zh" ? "(點擊放大)" : "(Click to zoom)"}
            </span>
          </p>
          <div className="flex flex-wrap gap-3">
            {solutionImages.map((imgUrl, idx) => (
              <button
                key={idx}
                onClick={() => openLightbox(idx)}
                className="block rounded-lg border border-slate-200 overflow-hidden hover:border-sky-400 hover:shadow-md transition-all duration-200 bg-white cursor-zoom-in group"
              >
                <img
                  src={imgUrl}
                  alt={lang === "zh" ? `題解圖解 ${idx + 1}` : `Solution diagram ${idx + 1}`}
                  className="max-h-52 w-auto object-contain p-2 group-hover:scale-[1.02] transition-transform duration-200"
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {lightboxOpen && solutionImages && solutionImages.length > 0 && (
        <Lightbox
          images={solutionImages}
          currentIndex={lightboxIndex}
          onClose={() => setLightboxOpen(false)}
          onNavigate={setLightboxIndex}
          lang={lang}
        />
      )}
    </div>
  );
}
