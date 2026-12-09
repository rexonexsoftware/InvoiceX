import { useEffect, useRef, useState } from 'react';

// The document is laid out on an A4-shaped page 662 px wide (A4 proportions, 297/210), exactly as it is
// printed / exported, then scaled to the space on screen. 662 px (not the 794 px of A4 at 96 dpi) makes
// all text print about 20% larger: small labels come out around 9-10 pt on paper.
const A4_WIDTH = 662;
const A4_HEIGHT = Math.round(A4_WIDTH * 297 / 210);

export default function A4Page({ children, maxScale = 1.55 }) {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const [box, setBox] = useState({ scale: 1, height: A4_HEIGHT, offset: 0 });

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return undefined;
    const update = () => {
      const scale = Math.min(maxScale, outer.clientWidth / A4_WIDTH);
      setBox({ scale, height: inner.offsetHeight, offset: Math.max(0, (outer.clientWidth - A4_WIDTH * scale) / 2) });
    };
    const ro = new ResizeObserver(update);
    ro.observe(outer);
    ro.observe(inner);
    update();
    return () => ro.disconnect();
  }, [maxScale]);

  return (
    <div ref={outerRef} className="w-full print:!h-auto" style={{ height: box.height * box.scale }}>
      {/* the document fills at least one full A4 page */}
      <style>{'[data-a4-scaler] > * { flex: 1 0 auto; }'}</style>
      <div
        ref={innerRef}
        data-a4-scaler=""
        className="print:!transform-none print:!ml-0"
        style={{
          width: A4_WIDTH, minHeight: A4_HEIGHT, display: 'flex', flexDirection: 'column',
          transform: `scale(${box.scale})`, transformOrigin: 'top left', marginLeft: box.offset,
        }}
      >
        {children}
      </div>
    </div>
  );
}
