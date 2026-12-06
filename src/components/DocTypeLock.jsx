import { useNavigate } from 'react-router-dom';

/**
 * The document type comes from the chosen template (invoice templates make invoices,
 * quotation templates make quotations), so it is shown read-only here. To switch type,
 * the user picks a template of the other kind; the link opens the matching tab.
 */
export default function DocTypeLock({ docType, compact = false }) {
  const navigate = useNavigate();
  const isQuote = docType === 'quotation';

  const changeTemplate = () => {
    localStorage.setItem('invoicex_category_filter', isQuote ? 'Quotation' : 'Invoice');
    localStorage.setItem('invoicex_keep_document', '1'); // switching design, not starting over
    navigate('/templates');
  };

  return (
    <div className={`flex items-center justify-between gap-2 border border-slate-200 bg-slate-50/50 ${compact ? 'px-2 py-1.5 rounded-lg' : 'px-3 py-2 rounded-xl'}`}
      title="The document type is set by the template. Choose a different template to change it.">
      <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${isQuote ? 'text-violet-700' : 'text-blue-700'}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${isQuote ? 'bg-violet-500' : 'bg-blue-500'}`} />
        {isQuote ? 'Quotation' : 'Invoice'}
      </span>
      <button type="button" onClick={changeTemplate}
        className="text-[10px] font-bold text-slate-500 hover:text-slate-900 underline underline-offset-2 cursor-pointer whitespace-nowrap">
        Change template
      </button>
    </div>
  );
}
