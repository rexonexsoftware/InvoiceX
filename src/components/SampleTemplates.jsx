import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import { FileText, ClipboardCopy, ArrowRight, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function SampleTemplates() {
  const [activeTab, setActiveTab] = useState('invoice'); // 'invoice' | 'quotation'
  const navigate = useNavigate();
  const { setTemplateId, user } = useDocument();

  const handleUseLayout = (templateType) => {
    setTemplateId(templateType === 'invoice' ? 'gst-invoice' : 'professional-quote');
    if (user) {
      navigate('/templates');
    } else {
      navigate('/login');
    }
  };

  return (
    <section id="sample-templates" className="w-full py-24 bg-white relative overflow-hidden border-t border-slate-100">
      {/* Decorative gradient glowing spheres */}
      <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-brand-blue/5 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-brand-cyan/5 rounded-full blur-3xl pointer-events-none"></div>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* Section Heading */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight mb-4">
            Designed for Business Excellence
          </h2>
          <p className="text-slate-500 text-sm sm:text-base mb-8 max-w-xl mx-auto">
            Choose from our pre-formatted layout designs. Each document is optimized for tax compliance, professional presentation, and readability.
          </p>

          {/* Premium Segmented Switcher */}
          <div className="inline-flex p-1 bg-slate-100 rounded-full border border-slate-200/50 shadow-inner relative z-10">
            <button
              onClick={() => setActiveTab('invoice')}
              className={`relative z-10 flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold transition-all duration-300 cursor-pointer ${
                activeTab === 'invoice' ? 'text-slate-950' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {activeTab === 'invoice' && (
                <motion.div
                  layoutId="active-showcase-tab"
                  className="absolute inset-0 bg-white rounded-full shadow-md border border-slate-200/40"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                />
              )}
              <FileText className="w-4 h-4 relative z-20" />
              <span className="relative z-20">Tax Invoices</span>
            </button>
            
            <button
              onClick={() => setActiveTab('quotation')}
              className={`relative z-10 flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold transition-all duration-300 cursor-pointer ${
                activeTab === 'quotation' ? 'text-slate-950' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {activeTab === 'quotation' && (
                <motion.div
                  layoutId="active-showcase-tab"
                  className="absolute inset-0 bg-white rounded-full shadow-md border border-slate-200/40"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                />
              )}
              <ClipboardCopy className="w-4 h-4 relative z-20" />
              <span className="relative z-20">Quotations & Estimates</span>
            </button>
          </div>
        </div>

        {/* Dynamic Display Panel */}
        <AnimatePresence mode="wait">
          {activeTab === 'invoice' ? (
            <motion.div
              key="invoice-showcase"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-center"
            >
              
              {/* Left Column: Sample Invoice Card Preview */}
              <div className="lg:col-span-6 flex flex-col items-center">
                <div className="w-full max-w-[480px]">
                  <div className="flex items-center justify-between px-2 mb-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wider">
                      <FileText className="w-4 h-4 text-brand-blue" />
                      Tax Invoice Design
                    </span>
                    <span className="text-[10px] font-bold bg-blue-50 text-brand-blue px-2 py-0.5 rounded border border-blue-100">INV- 056</span>
                  </div>

                  {/* Invoice A4 Visual Element */}
                  <div 
                    id="sample-tax-invoice"
                    className="w-full text-left bg-white rounded-3xl border border-slate-200 shadow-xl p-5 sm:p-7 flex flex-col justify-between text-[10px] text-slate-700 font-sans aspect-[1/1.3] relative overflow-hidden select-none hover:shadow-2xl transition-all duration-300"
                  >
                    <div className="border border-slate-200/80 p-3 h-full flex flex-col justify-between rounded-xl">
                      {/* Header */}
                      <div className="flex justify-between items-start pb-3 border-b border-slate-200 gap-4">
                        <div className="flex flex-col items-start">
                          <span className="font-black text-base bg-gradient-to-r from-brand-blue via-brand-cyan to-brand-mint bg-clip-text text-transparent tracking-tight">REXONEX</span>
                          <span className="text-[7px] font-bold tracking-widest text-slate-400 -mt-0.5 uppercase">Your Digital Growth Partner</span>
                        </div>
                        <div className="text-right text-[8px] text-slate-500 space-y-0.5 font-medium">
                          <p className="font-extrabold text-slate-800 text-[10px]">REXONEX PRIVATE LIMITED</p>
                          <p>1st Floor 286 ECR Road Puducherry</p>
                          <p>Phone: 9342646491 | Email: rexonexpvtltd@gmail.com</p>
                          <p>State: <span className="font-bold text-slate-850">34-Puducherry</span></p>
                        </div>
                      </div>

                      {/* Billed info */}
                      <div className="grid grid-cols-2 gap-3 py-2.5 text-left border-b border-slate-200">
                        <div className="space-y-0.5">
                          <p className="font-bold text-slate-400 uppercase text-[8px]">Invoice For:</p>
                          <p className="font-extrabold text-slate-950 text-xs">SWAMINATHAN. G</p>
                          <p className="text-slate-500 leading-tight">No. 1, PODHIGAI STREET, VAANOLI NAGAR, PUDUCHERRY 605010.</p>
                          <p>Contact No: <span className="font-bold text-slate-800">9080690899</span></p>
                        </div>
                        <div className="space-y-0.5 text-right">
                          <p className="font-bold text-slate-400 uppercase text-[8px] text-left sm:text-right">GSTIN: <span className="font-extrabold text-slate-900 uppercase">34AAPCR1582C1ZE</span></p>
                          <div className="inline-grid grid-cols-2 gap-x-2 text-[9px] pt-1">
                            <span className="font-bold text-slate-400 text-left">No:</span>
                            <span className="font-bold text-slate-900 text-right">INV- 056</span>
                            <span className="font-semibold text-slate-500 text-left">Date:</span>
                            <span className="font-bold text-slate-900 text-right">25/05/2026</span>
                            <span className="font-semibold text-slate-500 text-left">Supply Place:</span>
                            <span className="font-bold text-slate-900 text-right">34-Puducherry</span>
                          </div>
                        </div>
                      </div>

                      {/* Table */}
                      <div className="flex-1 py-3">
                        <table className="w-full text-left text-[9px] border border-slate-200">
                          <thead>
                            <tr className="bg-slate-900 text-white font-bold text-[8px]">
                              <th className="p-1.5 border-r border-slate-700">#</th>
                              <th className="p-1.5 border-r border-slate-700 w-1/2">Item name</th>
                              <th className="p-1.5 border-r border-slate-700 text-center">HSN</th>
                              <th className="p-1.5 border-r border-slate-700 text-right">Qty</th>
                              <th className="p-1.5 border-r border-slate-700 text-right">Rate(₹)</th>
                              <th className="p-1 text-right">Amount(₹)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            <tr className="hover:bg-slate-550/50">
                              <td className="p-1.5 border-r">1</td>
                              <td className="p-1.5 border-r font-bold text-slate-900">Digital Marketing</td>
                              <td className="p-1.5 border-r text-center text-slate-550">998361</td>
                              <td className="p-1.5 border-r text-right font-bold text-slate-900">1</td>
                              <td className="p-1.5 border-r text-right text-slate-600">₹ 20,000.00</td>
                              <td className="p-1.5 text-right font-bold text-slate-950">₹ 20,000.00</td>
                            </tr>
                            <tr className="bg-slate-50 font-bold text-[8px]">
                              <td className="p-1.5 border-r"></td>
                              <td className="p-1.5 border-r text-slate-500">Total</td>
                              <td className="p-1.5 border-r"></td>
                              <td className="p-1.5 border-r text-right">1</td>
                              <td className="p-1.5 border-r"></td>
                              <td className="p-1.5 text-right">₹ 20,000.00</td>
                            </tr>
                          </tbody>
                        </table>
                        <div className="flex flex-col gap-1 pt-2.5 text-right w-1/2 ml-auto">
                          <div className="flex justify-between font-semibold text-slate-500 text-[9px]">
                            <span>Sub Total:</span>
                            <span className="font-bold text-slate-850">₹ 20,000.00</span>
                          </div>
                          <div className="flex justify-between text-slate-905 font-extrabold text-[10px] border-t pt-0.5">
                            <span>Total Billed:</span>
                            <span className="text-brand-blue">₹ 20,000.00</span>
                          </div>
                        </div>
                      </div>

                      {/* Words */}
                      <div className="border border-slate-200 rounded p-2 bg-slate-50/50 mb-2 text-left">
                        <span className="block font-bold text-slate-400 uppercase text-[7px] mb-0.5">Amount in Words:</span>
                        <span className="text-slate-800 font-bold text-[9px]">Twenty Thousand Rupees only</span>
                      </div>

                      {/* Footer Terms */}
                      <div className="grid grid-cols-12 gap-3 pt-2.5 border-t text-left items-end">
                        <div className="col-span-7 space-y-1">
                          <div>
                            <p className="font-bold text-slate-450 uppercase text-[7px]">Terms:</p>
                            <p className="text-slate-500 text-[8px]">Thanks for doing business with us!</p>
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 text-[8px]">Bank Details:</p>
                            <p className="text-slate-500 text-[7.5px] leading-tight font-medium">
                              Name : <span className="font-bold text-slate-700">UTKARSH SMALL FINANCE BANK</span><br/>
                              A/C : <span className="font-bold text-slate-700">1649020000000876</span><br/>
                              IFSC : <span className="font-bold text-slate-700">UTKS0001649</span>
                            </p>
                          </div>
                        </div>
                        <div className="col-span-5 text-center flex flex-col items-center">
                          <p className="text-[7px] font-bold text-slate-500 uppercase mb-1">For REXONEX PRIVATE LIMITED:</p>
                          <span className="italic font-serif text-xs border-b pb-0.5 px-2 text-slate-700 font-bold">B.M.Vaniyar</span>
                          <p className="text-[7px] font-bold text-slate-400 uppercase mt-0.5">Authorized Signatory</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Title, Description, Bullet Features, Action Button */}
              <div className="lg:col-span-6 text-left flex flex-col justify-center">
                <div className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full text-xs font-semibold bg-brand-blue/10 text-brand-blue mb-5 border border-brand-blue/20">
                  <span>Invoice Format</span>
                </div>

                <h3 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight mb-4">
                  Premium Tax Invoice Template
                </h3>
                <p className="text-slate-600 text-sm sm:text-base mb-8 leading-relaxed max-w-xl">
                  Establish credibility with beautiful, compliance-ready invoices. Our invoice templates structure essential tax elements clearly, helping freelancers and agencies receive client payments faster.
                </p>

                <div className="space-y-4 mb-8">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-brand-mint mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Automated GST Compliance</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Displays GSTIN headers, State codes, CGST/SGST tables, and Place of Supply lines automatically.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-brand-mint mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Dynamic Totals-in-Words</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Converts numerical billed balances to official words (e.g., Rupees Only) dynamically as you edit items.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-brand-mint mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Bank Details & Signature Card</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Includes custom signature boards, corporate bank names, account numbers, and swift IFSC codes.</p>
                    </div>
                  </div>
                </div>

                <div>
                  <button
                    onClick={() => handleUseLayout('invoice')}
                    className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-xs font-bold text-white bg-slate-950 hover:bg-brand-blue hover:shadow-lg transition-all cursor-pointer shadow-md"
                  >
                    Use Invoice Layout
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

            </motion.div>
          ) : (
            <motion.div
              key="quotation-showcase"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-center"
            >
              
              {/* Left Column: Sample Quotation Card Preview */}
              <div className="lg:col-span-6 flex flex-col items-center">
                <div className="w-full max-w-[480px]">
                  <div className="flex items-center justify-between px-2 mb-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wider">
                      <ClipboardCopy className="w-4 h-4 text-brand-cyan" />
                      Quotation Sheet Design
                    </span>
                    <span className="text-[10px] font-bold bg-brand-cyan/10 text-brand-blue px-2 py-0.5 rounded border border-brand-cyan/20">QT- 059</span>
                  </div>

                  {/* Quotation A4 Visual Element */}
                  <div 
                    id="sample-quotation-sheet"
                    className="w-full text-left bg-white rounded-3xl border border-slate-200 shadow-xl p-5 sm:p-7 flex flex-col justify-between text-[10px] text-slate-700 font-sans aspect-[1/1.3] relative overflow-hidden select-none hover:shadow-2xl transition-all duration-300"
                  >
                    {/* Branding wave accents */}
                    <div className="absolute top-0 left-0 right-0 h-3 bg-brand-cyan"></div>
                    <div className="absolute bottom-0 left-0 right-0 h-3 bg-brand-cyan"></div>

                    <div className="h-full flex flex-col justify-between pt-1 pb-1">
                      {/* Header */}
                      <div className="flex justify-between items-start pb-3 border-b border-slate-200 gap-4">
                        <div className="flex flex-col items-start">
                          <span className="font-black text-base text-slate-900 tracking-tight">REXONEX</span>
                          <span className="text-[7px] font-bold tracking-widest text-slate-400 -mt-0.5 uppercase">Your Digital Growth Partner</span>
                        </div>
                        <div className="text-right text-[8px] text-slate-500 font-medium leading-normal">
                          <p className="font-extrabold text-slate-800 text-[10px]">REXONEX PRIVATE LIMITED</p>
                          <p>+91 93426 46491 | info@rexonex.com | www.rexonex.com</p>
                        </div>
                      </div>

                      <div className="text-center font-bold text-slate-800 py-1.5 border-b uppercase tracking-wider text-[9px]">
                        Quotation for Video Editing Service
                      </div>

                      {/* Address block */}
                      <div className="grid grid-cols-12 gap-3 py-2 border-b text-left">
                        <div className="col-span-7 space-y-0.5">
                          <p className="font-bold text-[8px] text-brand-blue uppercase">Estimate Summary details:</p>
                          <div className="grid grid-cols-2 gap-x-1.5 text-[9px] leading-tight">
                            <span className="text-slate-400">Quotation No:</span>
                            <span className="font-bold text-slate-900">059</span>
                            <span className="text-slate-400">Date:</span>
                            <span className="font-bold text-slate-900">17 June 2026</span>
                            <span className="text-slate-400">Service:</span>
                            <span className="font-bold text-slate-900 truncate">Video Editing Service</span>
                          </div>
                        </div>
                        <div className="col-span-5 bg-slate-50 p-2 rounded-lg border border-slate-200 space-y-0.5 text-[8.5px]">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Service Estimate:</span>
                            <span className="font-bold text-slate-800">4,500.05</span>
                          </div>
                          <div className="flex justify-between text-red-500 font-semibold">
                            <span>Less Discount:</span>
                            <span>-262.00</span>
                          </div>
                          <div className="flex justify-between font-semibold">
                            <span className="text-slate-500">GST @ 18%:</span>
                            <span>762.00</span>
                          </div>
                          <hr className="border-slate-200" />
                          <div className="flex justify-between font-extrabold text-slate-950">
                            <span>Grand Total:</span>
                            <span className="text-brand-blue">₹ 5,000.84</span>
                          </div>
                        </div>
                      </div>

                      {/* Cost breakdown table and Scope */}
                      <div className="grid grid-cols-12 gap-3 py-3 items-start">
                        {/* Table */}
                        <div className="col-span-7">
                          <p className="font-bold text-[8px] uppercase tracking-wide text-slate-400 mb-1.5 text-left">Cost Breakdown</p>
                          <table className="w-full text-left text-[8px] border-collapse border border-slate-200">
                            <thead>
                              <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                                <th className="p-1 border-r border-slate-200">Description</th>
                                <th className="p-1 border-r border-slate-200 text-center">Qty</th>
                                <th className="p-1 border-r border-slate-200 text-right">Rate</th>
                                <th className="p-1 text-right">Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 text-[7.5px]">
                              <tr>
                                <td className="p-1 border-r font-medium text-slate-800">
                                  <strong>Video Editing Services</strong>
                                  <p className="text-[7px] text-slate-400 mt-0.5">Professional editing, post-production</p>
                                </td>
                                <td className="p-1 border-r text-center">6</td>
                                <td className="p-1 border-r text-right">750</td>
                                <td className="p-1 text-right font-bold text-slate-900">4,500</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* Scope */}
                        <div className="col-span-5 text-left">
                          <p className="font-bold text-[8px] uppercase tracking-wide text-slate-400 mb-1">Scope of Work</p>
                          <ul className="text-[7.5px] text-slate-500 leading-normal font-semibold list-disc pl-2.5">
                            <li>AI Video Generation</li>
                            <li>Basic color correction</li>
                            <li>Audio sync & overlays</li>
                            <li>Final HD delivery</li>
                          </ul>
                        </div>
                      </div>

                      {/* Amount in words */}
                      <div className="border border-slate-200 rounded p-2 bg-slate-50/50 mb-2 text-left">
                        <span className="block font-bold text-slate-400 uppercase text-[7px] mb-0.5">Amount Payable:</span>
                        <span className="text-slate-900 font-bold text-[9px]">₹5,000/- (Rupees Five Thousand Only)</span>
                      </div>

                      {/* Terms and Prepared Signatory */}
                      <div className="grid grid-cols-12 gap-3 border-t pt-2.5 text-left items-end">
                        <div className="col-span-8 space-y-1">
                          <p className="font-bold text-slate-400 uppercase text-[7px]">Terms & Conditions</p>
                          <ol className="text-[7.5px] text-slate-500 leading-tight list-decimal pl-2.5 font-semibold">
                            <li>GST @ 18% is applicable.</li>
                            <li>Only 3 revisions are included.</li>
                            <li>Quotation validity: 15 days.</li>
                          </ol>
                        </div>

                        <div className="col-span-4 text-center">
                          <p className="text-[7px] font-bold text-slate-500 uppercase mb-1">Prepared By:</p>
                          <span className="italic font-serif text-xs border-b pb-0.5 px-2 text-slate-700 font-bold">Thamaraiselvan</span>
                          <p className="text-[7px] font-bold text-slate-400 uppercase mt-0.5">Sales Executive</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Title, Description, Bullet Features, Action Button */}
              <div className="lg:col-span-6 text-left flex flex-col justify-center">
                <div className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full text-xs font-semibold bg-brand-cyan/15 text-brand-blue mb-5 border border-brand-cyan/20">
                  <span>Quotation Format</span>
                </div>

                <h3 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight mb-4">
                  Premium Quotation & Estimate Sheet
                </h3>
                <p className="text-slate-600 text-sm sm:text-base mb-8 leading-relaxed max-w-xl">
                  Convert prospects into paying clients with high-end, customized estimates. Our quotation layouts are designed to organize project deliverables, itemized rates, and terms professionally on a single page.
                </p>

                <div className="space-y-4 mb-8">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-brand-mint mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Scope of Work Block</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Sells your services with built-in bullet scope checklists mapping deliverables, milestones, and details.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-brand-mint mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Cost Breakdowns & Estimates</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Showcase unit pricing, item lists, sub-totals, and grand totals with clarity.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-brand-mint mt-0.5 flex-shrink-0" />
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-sm">Pre-sales Validity & Sign-off</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Includes quotation expiry dates, terms of engagement, and designated project manager signature fields.</p>
                    </div>
                  </div>
                </div>

                <div>
                  <button
                    onClick={() => handleUseLayout('quotation')}
                    className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-xs font-bold text-white bg-slate-950 hover:bg-brand-blue hover:shadow-lg transition-all cursor-pointer shadow-md"
                  >
                    Use Quotation Layout
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </section>
  );
}
