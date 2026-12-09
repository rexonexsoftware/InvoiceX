import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState(null);

  const faqs = [
    {
      question: 'Can I create quotations?',
      answer: 'Yes! INVOICEX allows you to create professional price quotations and estimates, and convert them directly into invoices with a single click when the deal is closed.'
    },
    {
      question: 'Can I download PDF?',
      answer: 'Yes. Every template downloads as a print-ready A4 PDF. You can also download an image, Word or Excel version. The number of downloads every 30 days depends on your plan.'
    },
    {
      question: 'Does it support GST?',
      answer: 'Yes, full GST support is built-in. You can toggle CGST, SGST, IGST calculations, discount percentages, and add formal itemized tax summaries to compliant invoice templates.'
    },
    {
      question: 'Is there a free plan?',
      answer: 'Yes. Every new account starts on the Free plan, with no card needed. You can create invoices and quotations (the Free plan storage holds thousands), use the free templates, and download a limited number of documents every 30 days. Upgrade any time for more downloads and premium templates; see Pricing above.'
    },
    {
      question: 'Can I share invoices with clients?',
      answer: 'Yes. Download the document as a PDF (or image, Word or Excel) and send it to your client by email, WhatsApp or any other way you like.'
    }
  ];

  const handleToggle = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <section id="faq" className="w-full py-24 bg-slate-50/50 border-t border-slate-100 transition-colors">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mb-4">
            Frequently Asked Questions
          </h2>
          <p className="text-base sm:text-lg text-slate-600">
            Have questions about INVOICEX? Here are some quick answers.
          </p>
        </div>

        {/* Accordions */}
        <div className="space-y-4">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-slate-200/60 overflow-hidden transition-all duration-300 shadow-sm"
              >
                <button
                  onClick={() => handleToggle(idx)}
                  className="w-full flex justify-between items-center p-5 sm:p-6 text-left font-extrabold text-slate-950 text-sm sm:text-base focus:outline-none cursor-pointer"
                >
                  <span>{faq.question}</span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${isOpen ? 'rotate-180 text-brand-blue' : ''}`} />
                </button>
                
                {/* Accordion body with transition */}
                <div
                  className={`transition-all duration-300 ease-in-out overflow-hidden ${
                    isOpen ? 'max-h-40 border-t border-slate-100' : 'max-h-0'
                  }`}
                >
                  <p className="p-5 sm:p-6 text-xs sm:text-sm text-slate-600 leading-relaxed text-left font-medium bg-slate-50/20">
                    {faq.answer}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
}
