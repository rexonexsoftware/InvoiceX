import { useEffect, useRef, useState } from 'react';

export const A4_WIDTH = 794; // A4 at 96 DPI
const A4_HEIGHT = 1123;

/**
 * Lays a document out at true A4 width and scales it down to fit the available width,
 * so a template looks the same in a thumbnail, the builder pane and the full preview.
 * Laying it out in a narrow column instead makes text and tables wrap differently.
 *
 * cropAspect (width / height): show only the top of the page in a box of that shape.
 */
export default function A4Page({ children, maxScale = 1, cropAspect, interactive = false, className = '' }) {
  const wrapRef = useRef(null);
  const pageRef = useRef(null);
  const [scale, setScale] = useState(0);
  const [height, setHeight] = useState(A4_HEIGHT);

  useEffect(() => {
    const wrap = wrapRef.current;
    const page = pageRef.current;
    if (!wrap || !page) return;
    const roWrap = new ResizeObserver(([e]) => setScale(Math.min(maxScale, e.contentRect.width / A4_WIDTH)));
    const roPage = new ResizeObserver(([e]) => setHeight(e.contentRect.height));
    roWrap.observe(wrap);
    roPage.observe(page);
    return () => { roWrap.disconnect(); roPage.disconnect(); };
  }, [maxScale]);

  const boxWidth = A4_WIDTH * scale;
  const boxHeight = cropAspect ? boxWidth / cropAspect : height * scale;

  return (
    <div ref={wrapRef} className="w-full">
      <div className={`relative mx-auto overflow-hidden ${className}`}
        style={{ width: boxWidth, height: boxHeight, visibility: scale ? 'visible' : 'hidden' }}>
        <div ref={pageRef}
          className={`absolute top-0 left-0 ${interactive ? '' : 'pointer-events-none select-none'}`}
          style={{ width: A4_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {children}
        </div>
      </div>
    </div>
  );
}
