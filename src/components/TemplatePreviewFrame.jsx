import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Maximize2, X } from 'lucide-react';
import { renderTemplate } from '../utils/templateParser';
import { sanitizeTemplateHtml, sanitizeTemplateCss } from '../utils/planAccess';
import { sampleTemplateData } from '../utils/sampleDocument';

// A4 at 96 DPI
const PAGE_WIDTH = 794;
const PAGE_HEIGHT = 1123;

// Same rules the server enforces on upload (server.js findUnsafeTemplateMarkup)
function findUnsafeMarkup(html) {
  if (/<script\b/i.test(html)) return '<script> tags are not allowed.';
  if (/<(iframe|object|embed|base|meta|link)\b/i.test(html)) return 'iframe/object/embed/base/meta/link tags are not allowed.';
  if (/\son[a-z]+\s*=/i.test(html)) return 'Inline event handlers (onclick=, onerror=, ...) are not allowed.';
  if (/javascript\s*:/i.test(html)) return 'javascript: URLs are not allowed.';
  return null;
}

const resolvePath = (obj, p) => p.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);

// Placeholders the template uses that don't exist in the document data (usually typos)
function findUnknownPlaceholders(html, data) {
  const unknown = new Set();
  const loops = [...html.matchAll(/\{%\s*for\s+(\w+)\s+in\s+([\w.]+)\s*%\}/g)];
  const loopVars = new Map(loops.map(m => [m[1], m[2]]));
  for (const [, , list] of loops) {
    if (!Array.isArray(resolvePath(data, list))) unknown.add(list);
  }
  const knownInLoop = (path) => {
    const [head, ...rest] = path.split('.');
    if (!loopVars.has(head)) return null; // not a loop variable
    const sample = resolvePath(data, loopVars.get(head))?.[0];
    return !sample || rest.length === 0 || resolvePath(sample, rest.join('.')) !== undefined;
  };
  for (const m of html.matchAll(/\{%\s*if\s+([\w.]+)\s*%\}/g)) {
    const inLoop = knownInLoop(m[1]);
    if (inLoop === false || (inLoop === null && resolvePath(data, m[1]) === undefined)) unknown.add(m[1]);
  }
  for (const m of html.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)) {
    const inLoop = knownInLoop(m[1]);
    if (inLoop === false || (inLoop === null && resolvePath(data, m[1]) === undefined)) unknown.add(m[1]);
  }
  return [...unknown];
}

function buildSrcDoc(html, css, data) {
  const body = sanitizeTemplateHtml(renderTemplate(html, data));
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=Poppins:wght@400;500;600;700;800&display=swap">
<style>
  html, body { margin: 0; background: #ffffff; }
  body { padding: 48px; box-sizing: border-box; font-family: Inter, system-ui, sans-serif; color: #0f172a; }
  ${sanitizeTemplateCss(css)}
</style></head><body>${body}</body></html>`;
}

function ScaledPage({ srcDoc, title }) {
  const wrapRef = useRef(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / PAGE_WIDTH)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className="w-full">
      <div className="relative mx-auto overflow-hidden rounded-lg shadow-lg ring-1 ring-slate-200 bg-white"
        style={{ width: PAGE_WIDTH * scale, height: PAGE_HEIGHT * scale }}>
        <iframe
          title={title}
          srcDoc={srcDoc}
          // Empty sandbox: no scripts, no same-origin access, no forms, no popups
          sandbox=""
          className="absolute top-0 left-0 border-0 bg-white"
          style={{ width: PAGE_WIDTH, height: PAGE_HEIGHT, transform: `scale(${scale})`, transformOrigin: 'top left' }}
        />
      </div>
    </div>
  );
}

/**
 * Live preview of an admin-uploaded template (HTML + CSS) with sample invoice data.
 */
export default function TemplatePreviewFrame({ html, css, docType = 'Invoice', title = 'Template preview' }) {
  const [fullscreen, setFullscreen] = useState(false);
  const data = useMemo(() => sampleTemplateData(docType), [docType]);
  const srcDoc = useMemo(() => (html ? buildSrcDoc(html, css, data) : ''), [html, css, data]);
  const unsafe = useMemo(() => (html ? findUnsafeMarkup(html) : null), [html]);
  const unknown = useMemo(() => (html ? findUnknownPlaceholders(html, data) : []), [html, data]);

  if (!html) {
    return (
      <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50 p-6">
        <p className="text-xs font-extrabold text-slate-700">Live preview</p>
        <p className="text-[11px] text-slate-400 font-semibold mt-1 max-w-[240px]">
          Upload template.html (and styles.css) to see how this template will look with sample invoice data.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
          Live preview · sample {String(docType).toLowerCase()}
        </span>
        <button
          type="button"
          onClick={() => setFullscreen(true)}
          className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 hover:text-slate-950 px-2.5 py-1 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" /> Full size
        </button>
      </div>

      {unsafe ? (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>This template will be rejected on save: {unsafe}</span>
        </div>
      ) : unknown.length > 0 ? (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {unknown.length} placeholder{unknown.length > 1 ? 's' : ''} will show blank (possible typo):
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {unknown.slice(0, 12).map(k => (
              <code key={k} className="px-1.5 py-0.5 bg-white border border-amber-200 rounded text-[10px]">{`{{ ${k} }}`}</code>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> All placeholders recognised
        </div>
      )}

      <div className="bg-slate-100 rounded-2xl p-3">
        <ScaledPage srcDoc={srcDoc} title={title} />
      </div>

      {fullscreen && (
        <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex flex-col items-center p-4 sm:p-8 overflow-y-auto"
          onClick={() => setFullscreen(false)}>
          <div className="w-full max-w-[860px] flex justify-between items-center mb-3" onClick={(e) => e.stopPropagation()}>
            <span className="text-white text-xs font-bold">{title} — actual size (A4)</span>
            <button type="button" onClick={() => setFullscreen(false)}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="w-full max-w-[860px]" onClick={(e) => e.stopPropagation()}>
            <ScaledPage srcDoc={srcDoc} title={`${title} (full size)`} />
          </div>
        </div>
      )}
    </div>
  );
}
