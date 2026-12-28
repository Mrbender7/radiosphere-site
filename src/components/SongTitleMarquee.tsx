import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { marqueeDistance } from "@/utils/marqueeFit";

/** Only the text moves; the song icon and the surrounding player stay fixed. */
export function SongTitleMarquee({ text, centered = false }: { text: string; centered?: boolean }) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [distance, setDistance] = useState(0);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const content = textRef.current;
    if (!container || !content) return;
    let active = true;
    const parent = container.parentElement;
    // Room offered by the line: the parent minus its other children (icon) and gaps.
    // The window itself can be sized to the text, so its own width proves nothing.
    const availableWidth = () => {
      if (!parent) return container.getBoundingClientRect().width;
      const style = getComputedStyle(parent);
      const gap = parseFloat(style.columnGap) || 0;
      let used = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      let items = 0;
      for (const child of Array.from(parent.children)) {
        items++;
        if (child !== container) used += child.getBoundingClientRect().width;
      }
      return parent.getBoundingClientRect().width - used - gap * Math.max(0, items - 1);
    };
    const measure = () => {
      if (!active) return;
      const next = marqueeDistance(content.getBoundingClientRect().width, availableWidth());
      setDistance(prev => (prev === next ? prev : next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(content);
    if (parent) observer.observe(parent);
    measure();
    void document.fonts.ready.then(measure);
    return () => { active = false; observer.disconnect(); };
  }, [text]);

  const style = distance > 0 ? {
    "--song-scroll-distance": `${distance}px`,
    "--song-scroll-duration": `${distance / 40}s`,
  } as CSSProperties : undefined;

  return (
    <span ref={containerRef} className={`song-title-window block min-w-0 overflow-hidden ${centered ? "max-w-full" : "flex-1"}`} title={text}>
      <span className="sr-only">{text}</span>
      <span key={text} aria-hidden="true" dir="ltr" className={`song-title-track inline-flex w-max items-center whitespace-nowrap ${distance > 0 ? "song-title-scrolling" : ""}`} style={style}>
        <span ref={textRef} dir="auto">{text}</span>
        {distance > 0 && <span className="song-title-repeat ps-6" dir="auto">{text}</span>}
      </span>
    </span>
  );
}