import React from 'react';
import { Star } from 'lucide-react';

export default function Testimonials() {
  const reviews = [
    {
      name: 'Rohan Sharma',
      role: 'Freelance UI/UX Designer',
      text: 'INVOICEX has saved me hours of administrative headache every single month. The templates are gorgeous, and converting quotes to active invoices is instant.',
      rating: 5,
      avatarInitials: 'RS',
      avatarColor: 'from-blue-600 to-cyan-500'
    },
    {
      name: 'Sarah Jenkins',
      role: 'Founder, PixelStudio Agency',
      text: 'Our clients have commented on how professional our billing looks now. The GST calculations are fully automated, which makes accounting a total breeze.',
      rating: 5,
      avatarInitials: 'SJ',
      avatarColor: 'from-cyan-500 to-teal-400'
    },
    {
      name: 'Vikram Mehta',
      role: 'Marketing Consultant',
      text: 'I access my invoicing records on my phone while travelling, and print PDFs for corporate audits. The UI is clean, modern, and lightyears ahead of old software.',
      rating: 5,
      avatarInitials: 'VM',
      avatarColor: 'from-purple-600 to-pink-500'
    }
  ];

  return (
    <section id="testimonials" className="w-full py-24 bg-slate-50/50 border-t border-slate-100 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-20">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mb-4">
            Loved by Modern Professionals
          </h2>
          <p className="text-base sm:text-lg text-slate-600">
            Hear from freelancers, agency owners, and consultants who simplified their billing.
          </p>
        </div>

        {/* Reviews Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {reviews.map((rev, idx) => (
            <div
              key={idx}
              className="bg-white p-8 rounded-3xl border border-slate-200/60 hover:shadow-xl hover:border-slate-300 transition-all duration-300 flex flex-col justify-between text-left"
            >
              <div>
                {/* Stars */}
                <div className="flex gap-0.5 text-amber-400 mb-6">
                  {[...Array(rev.rating)].map((_, sidx) => (
                    <Star key={sidx} className="w-3.5 h-3.5 fill-current stroke-0" />
                  ))}
                </div>
                
                {/* Quote Text */}
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed italic mb-8 font-medium">
                  "{rev.text}"
                </p>
              </div>

              {/* Reviewer Details */}
              <div className="flex items-center gap-3 pt-6 border-t border-slate-100">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-white text-xs bg-gradient-to-tr ${rev.avatarColor} shadow-md`}>
                  {rev.avatarInitials}
                </div>
                <div>
                  <h4 className="font-extrabold text-xs text-slate-950">{rev.name}</h4>
                  <p className="text-[10px] font-semibold text-slate-450 uppercase tracking-wider mt-0.5">{rev.role}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
