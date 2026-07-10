import React from 'react';
import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import Features from '../components/Features';
import SampleTemplates from '../components/SampleTemplates';
import HowItWorks from '../components/HowItWorks';
import WhyInvoicex from '../components/WhyInvoicex';
import Testimonials from '../components/Testimonials';
import FAQ from '../components/FAQ';
import FinalCTA from '../components/FinalCTA';
import Footer from '../components/Footer';

export default function LandingPage() {
  return (
    <div className="w-full min-h-screen bg-white text-slate-900 transition-colors duration-300 font-sans">
      {/* Background grids */}
      <div className="absolute inset-0 bg-grid-pattern opacity-[0.03] pointer-events-none z-0"></div>
      
      <div className="relative z-10 w-full flex flex-col">
        <Navbar />
        <main className="flex-1 w-full">
          {/* Section 1: Hero */}
          <Hero />
          
          {/* Section 2: Features */}
          <Features />
          
          {/* Section 3: Sample Templates */}
          <SampleTemplates />
          
          {/* Section 4: How It Works */}
          <HowItWorks />
          
          {/* Section 5: Why Choose INVOICEX */}
          <WhyInvoicex />
          
          {/* Section 6: Testimonials */}
          <Testimonials />
          
          {/* Section 7: FAQ */}
          <FAQ />
          
          {/* Section 8: Call To Action */}
          <FinalCTA />
        </main>
        
        {/* Section 9: Footer */}
        <Footer />
      </div>
    </div>
  );
}
