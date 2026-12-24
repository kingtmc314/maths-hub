import { useMemo, useRef, type ReactNode } from "react";

const COMMANDS =
  "ClrMemory|ClrStat|ClrAll|Lbl|Goto|IfEnd|WhileEnd|While|If|Then|Else|For|To|Step|Next|Break|Stop|Deg|Rad|Gra|Fix|Sci|Norm|Isz|Dsz";
const FUNCTIONS =
  "RanInt#|Ran#|Abs|Int|sin⁻¹|cos⁻¹|tan⁻¹|sin|cos|tan|log|ln|√|π";
const TOKEN_RE = new RegExp(
  `(${COMMANDS}|${FUNCTIONS}|◢|⇒|→|≠|≤|≥|=|<|>|\\?|[A-FXYM]|\\d+(?:\\.\\d+)?)`,
  "g"
);

function colorFor(token: string): string {
  if (new RegExp(`^(?:${COMMANDS})$`).test(token)) return "text-[#8ab4f8]";
  if (new RegExp(`^(?:${FUNCTIONS})$`).test(token)) return "text-[#c9a7eb]";
  if (/^(?:◢|⇒|→|≠|≤|≥|=|<|>|\?)$/.test(token)) return "text-[#f28b82]";
  if (/^[A-FXYM]$/.test(token)) return "text-[#fdd663]";
  if (/^\d/.test(token)) return "text-[#e9e4d8]";
  return "text-[#a8c7a0]";
}

function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of code.matchAll(TOKEN_RE)) {
    const index = match.index ?? 0;
    if (index > last) out.push(<span key={key++}>{code.slice(last, index)}</span>);
    const token = match[0];
    out.push(
      <span key={key++} className={colorFor(token)}>
        {token}
      </span>
    );
    last = index + token.length;
  }
  if (last < code.length) out.push(<span key={key++}>{code.slice(last)}</span>);
  return out;
}

export function CodeEditor({
  value,
  onChange,
  height = 360,
}: {
  value: string;
  onChange: (value: string) => void;
  height?: number;
}) {
  const preRef = useRef<HTMLPreElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const lines = useMemo(() => value.split("\n").length, [value]);
  const highlighted = useMemo(() => highlight(value), [value]);

  return (
    <div className="relative overflow-hidden rounded-lg border border-[#3a3c39] bg-[#202221]">
      <div className="flex items-center justify-between border-b border-[#3a3c39] px-3 py-1.5">
        <span className="flex items-center gap-1.5 font-mono text-[9px] tracking-[0.16em] text-[#9a9a90]">
          <span className="size-1.5 rounded-full bg-[#f28b82]" />
          <span className="size-1.5 rounded-full bg-[#fdd663]" />
          <span className="size-1.5 rounded-full bg-[#81c995]" />
          CASIO BASIC
        </span>
        <span className="font-mono text-[9px] text-[#9a9a90]">{lines} lines</span>
      </div>

      <div className="relative flex" style={{ height }}>
        <div
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-9 select-none border-r border-[#3a3c39] bg-[#1b1d1b] px-1 py-3 text-right font-mono text-[10.5px] leading-6 text-[#6b6d68]"
          aria-hidden
        >
          {Array.from({ length: Math.max(lines, Math.floor(height / 24)) }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>

        <pre
          ref={preRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre py-3 pl-[52px] pr-4 font-mono text-[12.5px] leading-6 text-[#e9e4d8]"
        >
          {highlighted}
          {"\n"}
        </pre>

        <textarea
          ref={taRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={() => {
            if (preRef.current && taRef.current) {
              preRef.current.scrollTop = taRef.current.scrollTop;
              preRef.current.scrollLeft = taRef.current.scrollLeft;
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Tab") {
              e.preventDefault();
              const el = e.currentTarget;
              const start = el.selectionStart;
              const end = el.selectionEnd;
              const next = `${value.slice(0, start)}  ${value.slice(end)}`;
              onChange(next);
              requestAnimationFrame(() => {
                el.selectionStart = el.selectionEnd = start + 2;
              });
            }
          }}
          spellCheck={false}
          wrap="off"
          className="relative z-0 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent py-3 pl-[52px] pr-4 font-mono text-[12.5px] leading-6 text-transparent caret-white outline-none selection:bg-[#4a6a8a]/60"
          aria-label="Casio 程式碼編輯器"
        />
      </div>
    </div>
  );
}
