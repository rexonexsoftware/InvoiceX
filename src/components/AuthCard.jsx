import Navbar from './Navbar';
import Footer from './Footer';

// Centered card used by the password reset and email confirmation pages
export default function AuthCard({ icon, title, subtitle, children }) {
  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col justify-between font-sans">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-14">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-[28px] shadow-sm p-8 text-left">
          {icon && (
            <div className="w-11 h-11 rounded-2xl bg-brand-blue/10 text-brand-blue flex items-center justify-center mb-5">
              {icon}
            </div>
          )}
          <h1 className="text-xl font-black text-slate-950 tracking-tight">{title}</h1>
          {subtitle && <p className="text-xs text-slate-500 font-semibold mt-1.5 leading-relaxed">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export function Notice({ kind = 'info', children }) {
  const cls = {
    ok: 'bg-emerald-50 border-emerald-100 text-emerald-700',
    error: 'bg-rose-50 border-rose-100 text-rose-600',
    info: 'bg-slate-50 border-slate-200 text-slate-600',
  }[kind];
  return <div className={`mb-4 p-3 border rounded-xl text-[11px] font-bold leading-relaxed ${cls}`}>{children}</div>;
}
