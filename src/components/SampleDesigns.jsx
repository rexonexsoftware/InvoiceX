import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Paintbrush, ArrowRight } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';

export default function SampleDesigns() {
  const { user } = useDocument();
  const [hoveredCard, setHoveredCard] = useState(null);

  const sampleCards = [
    {
      id: 'inv-tax',
      title: 'Professional Tax Invoice Template',
      tag: 'Tax Invoice',
      image: '/template_tax_invoice.png',
      shadow: 'hover:shadow-blue-500/20',
      transform: 'rotate(-4deg) translateY(10px) translateX(-30px)',
      zIndex: 10,
    },
    {
      id: 'quote-sheet',
      title: 'Modern Quotation Template',
      tag: 'Quotation',
      image: '/template_quotation_sheet.png',
      shadow: 'hover:shadow-cyan-500/20',
      transform: 'rotate(4deg) translateY(-10px) translateX(30px)',
      zIndex: 20,
    },
  ];

  return (
    <section className="w-full py-24 bg-slate-50/30 overflow-hidden relative border-t border-slate-100">
      {/* Background patterns */}
      <div className="absolute inset-0 bg-grid-pattern opacity-40 pointer-events-none z-0"></div>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24 items-center">
          
          {/* Left Column: Overlapping Layered Stack */}
          <div className="relative h-[380px] sm:h-[480px] flex items-center justify-center select-none animate-fadeIn">
            <div className="relative w-[230px] h-[320px] sm:w-[280px] sm:h-[390px]">
              {sampleCards.map((card) => {
                const isHovered = hoveredCard === card.id;
                
                return (
                  <div
                    key={card.id}
                    className="absolute inset-0 transition-all duration-300 ease-out cursor-pointer"
                    style={{
                      transform: isHovered ? 'rotate(0deg) scale(1.08) translateY(-20px)' : card.transform,
                      zIndex: isHovered ? 40 : card.zIndex,
                    }}
                    onMouseEnter={() => setHoveredCard(card.id)}
                    onMouseLeave={() => setHoveredCard(null)}
                  >
                    <div className={`relative w-full h-full bg-white p-1 border border-slate-200/60 rounded-2xl shadow-xl transition-all duration-300 ${card.shadow}`}>
                      {/* Ribbon / Tag Badge */}
                      <div className="absolute top-4 left-4 z-20 px-2.5 py-0.5 rounded-full bg-slate-900/90 text-[8px] font-bold text-white uppercase tracking-wider shadow-md">
                        {card.tag}
                      </div>
                      
                      {/* Image element */}
                      <img
                        src={card.image}
                        alt={card.title}
                        className="w-full h-full object-contain rounded-xl border border-slate-100 bg-white"
                        loading="lazy"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Descriptions & Details */}
          <div className="text-left flex flex-col justify-center">
            
            {/* Tag/Badge */}
            <div className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full text-xs font-semibold bg-brand-cyan/15 text-brand-blue mb-5">
              <Paintbrush className="w-3.5 h-3.5" />
              <span>Premium Document Formats</span>
            </div>

            {/* Title */}
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight leading-tight mb-4">
              Our Signature Billing Templates
            </h2>
            
            {/* Subtext */}
            <p className="text-slate-600 text-sm sm:text-base mb-8 leading-relaxed max-w-xl">
              Preview our beautiful, fully structured templates. These are single-page layouts designed to load fast, print perfectly, and align with global business standards.
            </p>

            {/* List items */}
            <div className="space-y-5 mb-8">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-brand-mint mt-0.5 flex-shrink-0" />
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">Professional Tax Invoices</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Designed to present item tables, CGST/SGST breakdowns, and bank settlement details cleanly on a single page.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-brand-mint mt-0.5 flex-shrink-0" />
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">Business-Winning Quotations</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Include comprehensive scopes of work, estimate summaries, and terms in a polished single-page sheet.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-brand-mint mt-0.5 flex-shrink-0" />
                <div>
                  <h4 className="font-extrabold text-slate-900 text-sm">GST Compliance & Localizations</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Includes company state details, Place of Supply lines, GSTIN entries, and automated Indian totals-in-words features.
                  </p>
                </div>
              </div>
            </div>

            {/* CTA */}
            <div>
              <Link
                to={user ? "/templates" : "/login"}
                className="inline-flex items-center gap-1.5 px-6 py-3.5 rounded-full text-xs font-bold text-white bg-slate-950 hover:bg-brand-blue hover:shadow-lg transition-all cursor-pointer"
              >
                Start Customizing Now
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

          </div>

        </div>
      </div>
    </section>
  );
}
