/**
 * The page guide: an information button that opens a modal explaining everything on the page it belongs to.
 * One button goes in each page header. The modal is a real dialog: Escape or the backdrop closes it, Tab stays
 * inside it, the page behind does not scroll, and focus returns to the button when it closes.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Info, X } from "lucide-react";
import { cx } from "./ui";

export interface GuideSection {
  heading: string;
  /** A sentence or a few short paragraphs about this part of the page. */
  body: ReactNode;
}

export interface PageGuide {
  /** The page name, shown as the title of the guide. */
  title: string;
  /** One sentence saying what the page is for. */
  intro: string;
  sections: GuideSection[];
}

/** The small information button for a page header. Click it to open the page's guide. */
export function PageInfo({ guide, className }: { guide: PageGuide; className?: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`About the ${guide.title} page`}
        aria-haspopup="dialog"
        title="How this page works"
        className={cx(
          "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[6px] bg-inset px-2.5 text-[12px] font-semibold text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
          className,
        )}
      >
        <Info className="size-4" strokeWidth={1.9} />
        <span className="hidden sm:inline">Guide</span>
      </button>
      {open ? <PageInfoModal guide={guide} onClose={close} /> : null}
    </>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function PageInfoModal({ guide, onClose }: { guide: PageGuide; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const nodes = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialogRef.current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialogRef.current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6">
      <div aria-hidden onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-[2px] animate-fade-in" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="page-info-title"
        className="sp-panel relative z-10 flex max-h-[88dvh] w-full max-w-[620px] animate-fade-in flex-col overflow-hidden rounded-t-[14px] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)] sm:max-h-[84dvh] sm:rounded-[10px]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-7 sm:py-6">
          <div className="min-w-0">
            <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-subtle">Page guide</p>
            <h2 id="page-info-title" className="mt-1.5 text-[20px] font-semibold leading-tight tracking-[-0.03em] text-fg sm:text-[24px]">
              {guide.title}
            </h2>
            <p className="mt-2 max-w-[56ch] text-[12.5px] leading-relaxed text-muted">{guide.intro}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close the page guide"
            className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-5 py-1 sm:px-7">
          {guide.sections.map((section) => (
            <section key={section.heading} className="border-t border-line py-4 first:border-t-0 sm:py-5">
              <h3 className="text-[13.5px] font-semibold tracking-[-0.01em] text-fg">{section.heading}</h3>
              <div className="mt-1.5 space-y-2 text-[12.5px] leading-relaxed text-muted">{section.body}</div>
            </section>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3.5 sm:px-7">
          <p className="text-[11px] leading-snug text-subtle">Independent Atlas Earth tool. Not affiliated with Atlas Reality.</p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 shrink-0 items-center rounded-[6px] bg-gold px-3.5 text-[12px] font-semibold text-on-tone shadow-[0_10px_24px_-14px_var(--c-gold)] transition-all duration-150 hover:brightness-[1.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:scale-[0.98]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
