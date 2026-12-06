import { useMemo, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import InvoiceMockup from './InvoiceMockup';
import A4Page from './A4Page';
import { DocumentContext, useDocument } from '../context/DocumentContext';
import {
  SAMPLE_COMPANY, SAMPLE_CLIENT, SAMPLE_ITEMS, SAMPLE_NOTES, SAMPLE_TERMS, SAMPLE_SIGNATURE,
  sampleDetails, sampleTotals,
} from '../utils/sampleDocument';

const ZERO_LAYOUT = {
  logo: { x: 0, y: 0 }, header: { x: 0, y: 0 }, company: { x: 0, y: 0 },
  client: { x: 0, y: 0 }, table: { x: 0, y: 0 }, footer: { x: 0, y: 0 },
};

/**
 * Renders a template (built-in or uploaded) exactly as customers see it, using the real
 * InvoiceMockup component with sample data. The override is local to this subtree,
 * so the admin's own working document in the app is not touched.
 */
export function SampleDocument({ templateId, docType }) {
  const parent = useDocument();
  const value = useMemo(() => ({
    ...parent,
    templateId,
    company: SAMPLE_COMPANY,
    client: SAMPLE_CLIENT,
    details: sampleDetails(docType),
    items: SAMPLE_ITEMS,
    totals: sampleTotals(),
    notes: SAMPLE_NOTES,
    terms: SAMPLE_TERMS,
    signature: SAMPLE_SIGNATURE,
    layout: ZERO_LAYOUT,
    styling: { ...parent.styling, bgColor: '#FFFFFF', watermarkText: 'SAMPLE' },
  }), [parent, templateId, docType]);

  return (
    <DocumentContext.Provider value={value}>
      <InvoiceMockup />
    </DocumentContext.Provider>
  );
}

function ScaledDocument({ templateId, docType }) {
  return (
    <A4Page className="rounded-lg shadow-lg ring-1 ring-slate-200 bg-white">
      <div className="doc-light"><SampleDocument templateId={templateId} docType={docType} /></div>
    </A4Page>
  );
}

export default function BuiltInTemplatePreview({ templateId, docType = 'Invoice', title }) {
  const [fullscreen, setFullscreen] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
          Built-in layout · sample {String(docType).toLowerCase()}
        </span>
        <button
          type="button"
          onClick={() => setFullscreen(true)}
          className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 hover:text-slate-950 px-2.5 py-1 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" /> Full size
        </button>
      </div>

      <div className="bg-slate-100 rounded-2xl p-3">
        <ScaledDocument templateId={templateId} docType={docType} />
      </div>

      {fullscreen && (
        <div className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex flex-col items-center p-4 sm:p-8 overflow-y-auto"
          onClick={() => setFullscreen(false)}>
          <div className="w-full max-w-[860px] flex justify-between items-center mb-3" onClick={(e) => e.stopPropagation()}>
            <span className="text-white text-xs font-bold">{title} — actual size</span>
            <button type="button" onClick={() => setFullscreen(false)}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="w-full max-w-[860px]" onClick={(e) => e.stopPropagation()}>
            <ScaledDocument templateId={templateId} docType={docType} />
          </div>
        </div>
      )}
    </div>
  );
}
