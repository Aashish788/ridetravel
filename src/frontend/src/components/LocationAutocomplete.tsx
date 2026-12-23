import {
  type PlaceSuggestion,
  type PlacesSessionToken,
  type TextRange,
  createPlacesSessionToken,
  fetchPlaceSuggestions,
} from "@/lib/places";
import { cn } from "@/lib/utils";
import { Loader2, MapPin, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

const DEBOUNCE_MS = 220;
const PANEL_MIN_WIDTH = 320;
const VIEWPORT_GUTTER = 8;

type Status = "idle" | "loading" | "ready" | "unavailable";

export interface LocationAutocompleteProps {
  value: string;
  onChange: (text: string) => void;
  onSelect?: (suggestion: PlaceSuggestion) => void;
  id?: string;
  name?: string;
  placeholder?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "data-ocid"?: string;
  className?: string;
  inputClassName?: string;
  icon?: ReactNode;
  disabled?: boolean;
  /** "pill": plain borderless input for the hero search; "field": shadcn Input look. */
  variant?: "pill" | "field";
}

const variantInput = {
  pill: "h-full w-full min-w-0 border-0 bg-transparent p-0 text-base text-foreground outline-none placeholder:text-muted-foreground/80",
  field:
    "h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3.5 text-base text-foreground shadow-xs outline-none transition-[color,box-shadow,border-color] duration-200 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20 md:text-sm",
};

function Highlighted({ text, ranges }: { text: string; ranges: TextRange[] }) {
  const parts: { key: string; text: string; match: boolean }[] = [];
  let cursor = 0;
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    const start = Math.max(r.start, cursor);
    const end = Math.min(r.end, text.length);
    if (end <= start) continue;
    if (start > cursor)
      parts.push({
        key: `t${cursor}`,
        text: text.slice(cursor, start),
        match: false,
      });
    parts.push({ key: `m${start}`, text: text.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < text.length)
    parts.push({ key: `t${cursor}`, text: text.slice(cursor), match: false });
  return (
    <>
      {parts.map((p) =>
        p.match ? (
          <span key={p.key} className="text-primary">
            {p.text}
          </span>
        ) : (
          <span key={p.key}>{p.text}</span>
        ),
      )}
    </>
  );
}

export function LocationAutocomplete({
  value,
  onChange,
  onSelect,
  id,
  name,
  placeholder,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  "data-ocid": dataOcid,
  className,
  inputClassName,
  icon,
  disabled,
  variant = "field",
}: LocationAutocompleteProps) {
  const listboxId = useId();
  const reduceMotion = useReducedMotion();
  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const requestRef = useRef(0);
  const tokenRef = useRef<PlacesSessionToken | null>(null);

  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});

  const visible =
    open &&
    !disabled &&
    value.trim().length > 0 &&
    (status === "ready" || (status === "loading" && suggestions.length > 0));
  const clearOcid = dataOcid
    ? `${dataOcid.replace(/\.[^.]+$/, "")}.clear_button`
    : "location.clear_button";

  const close = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, []);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  async function runFetch(query: string) {
    const requestId = ++requestRef.current;
    if (!tokenRef.current) tokenRef.current = await createPlacesSessionToken();
    const result = await fetchPlaceSuggestions(query, tokenRef.current);
    if (requestId !== requestRef.current) return; // stale response
    if (result.status === "unavailable") {
      setStatus("unavailable");
      setSuggestions([]);
      close();
      return;
    }
    setSuggestions(result.suggestions);
    setActiveIndex(-1);
    setStatus("ready");
  }

  function handleInput(text: string) {
    onChange(text);
    window.clearTimeout(timerRef.current);
    if (status === "unavailable") return;
    if (text.trim().length === 0) {
      requestRef.current++;
      setSuggestions([]);
      setStatus("idle");
      close();
      return;
    }
    setOpen(true);
    setStatus("loading");
    timerRef.current = window.setTimeout(() => {
      void runFetch(text);
    }, DEBOUNCE_MS);
  }

  function choose(suggestion: PlaceSuggestion) {
    window.clearTimeout(timerRef.current);
    requestRef.current++;
    onChange(suggestion.fullText || suggestion.mainText);
    onSelect?.(suggestion);
    tokenRef.current = null; // new session after a selection
    setSuggestions([]);
    setStatus("idle");
    close();
  }

  function clear() {
    window.clearTimeout(timerRef.current);
    requestRef.current++;
    onChange("");
    setSuggestions([]);
    if (status !== "unavailable") setStatus("idle");
    close();
    inputRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const count = suggestions.length;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (status === "unavailable" || count === 0) return;
      event.preventDefault();
      if (!open) setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((i) =>
        i < 0 && step < 0 ? count - 1 : (i + step + count) % count,
      );
    } else if (event.key === "Enter") {
      if (visible && activeIndex >= 0 && suggestions[activeIndex]) {
        event.preventDefault();
        choose(suggestions[activeIndex]);
      }
    } else if (event.key === "Escape" && visible) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  const reposition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(
      Math.max(rect.width, PANEL_MIN_WIDTH),
      vw - VIEWPORT_GUTTER * 2,
    );
    const left = Math.min(
      Math.max(rect.left, VIEWPORT_GUTTER),
      vw - width - VIEWPORT_GUTTER,
    );
    const top = rect.bottom + (variant === "pill" ? 14 : 8);
    setPanelStyle({
      position: "fixed",
      top,
      left,
      width,
      maxHeight: Math.max(160, Math.min(400, vh - top - VIEWPORT_GUTTER)),
    });
  }, [variant]);

  useLayoutEffect(() => {
    if (!visible) return;
    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [visible, reposition]);

  useEffect(() => {
    if (!visible) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (
        anchorRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      )
        return;
      close();
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [visible, close]);

  useEffect(() => {
    if (activeIndex < 0) return;
    document
      .getElementById(`${listboxId}-opt-${activeIndex}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listboxId]);

  const showClear = value.length > 0 && !disabled;
  const isLoading = status === "loading" && open;

  return (
    <div
      ref={anchorRef}
      className={cn("relative flex w-full min-w-0 items-center", className)}
    >
      {icon ? (
        <span
          className="pointer-events-none absolute left-3.5 flex text-muted-foreground"
          aria-hidden="true"
        >
          {icon}
        </span>
      ) : null}
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="text"
        role="combobox"
        aria-expanded={visible}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={
          visible && activeIndex >= 0
            ? `${listboxId}-opt-${activeIndex}`
            : undefined
        }
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        data-ocid={dataOcid}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder={placeholder}
        disabled={disabled}
        value={value}
        onChange={(e) => handleInput(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (suggestions.length > 0) setOpen(true);
        }}
        onBlur={close}
        className={cn(
          variantInput[variant],
          icon && variant === "field" && "pl-10",
          (showClear || isLoading) && (variant === "field" ? "pr-16" : "pr-14"),
          "disabled:cursor-not-allowed disabled:opacity-50",
          inputClassName,
        )}
      />
      <span
        className={cn(
          "absolute flex items-center gap-1",
          variant === "field" ? "right-2" : "right-0",
        )}
      >
        {isLoading ? (
          <Loader2
            className="size-4 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        ) : null}
        {showClear ? (
          <button
            type="button"
            aria-label="Clear"
            data-ocid={clearOcid}
            onMouseDown={(e) => e.preventDefault()}
            onClick={clear}
            className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-smooth hover:bg-muted hover:text-foreground focus-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </span>
      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {visible ? (
                <motion.div
                  ref={panelRef}
                  style={panelStyle}
                  initial={
                    reduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -4, scale: 0.98 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    reduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -4, scale: 0.98 }
                  }
                  transition={{ duration: 0.16, ease: [0.4, 0, 0.2, 1] }}
                  className="z-[1000] origin-top overflow-y-auto rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-elevated"
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <div
                    id={listboxId}
                    // biome-ignore lint/a11y/useSemanticElements: ARIA combobox popup needs a custom listbox
                    role="listbox"
                    tabIndex={-1}
                    aria-label={ariaLabel ?? placeholder ?? "Place suggestions"}
                    data-ocid="location.suggestions.list"
                    className="flex flex-col gap-0.5"
                  >
                    {suggestions.length === 0 ? (
                      <div
                        aria-live="polite"
                        data-ocid="location.suggestions.empty_state"
                        className="flex items-center gap-3 px-3 py-3 text-sm text-muted-foreground"
                      >
                        <MapPin
                          className="size-4 shrink-0 opacity-60"
                          aria-hidden="true"
                        />
                        No places found
                      </div>
                    ) : (
                      suggestions.map((s, index) => {
                        const active = index === activeIndex;
                        return (
                          <div
                            key={s.placeId}
                            id={`${listboxId}-opt-${index}`}
                            // biome-ignore lint/a11y/useSemanticElements: ARIA combobox option rows hold rich content
                            role="option"
                            aria-selected={active}
                            tabIndex={-1}
                            data-ocid={`location.suggestion.item.${index + 1}`}
                            onMouseEnter={() => setActiveIndex(index)}
                            onClick={() => choose(s)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") choose(s);
                            }}
                            className={cn(
                              "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150",
                              active ? "bg-muted" : "hover:bg-muted/60",
                            )}
                          >
                            <span
                              className={cn(
                                "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-150",
                                active
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-secondary text-muted-foreground",
                              )}
                              aria-hidden="true"
                            >
                              <MapPin className="size-4" />
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate text-[0.95rem] font-semibold text-foreground">
                                <Highlighted
                                  text={s.mainText}
                                  ranges={s.mainTextMatches}
                                />
                              </span>
                              {s.secondaryText ? (
                                <span className="truncate text-sm text-muted-foreground">
                                  {s.secondaryText}
                                </span>
                              ) : null}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}
