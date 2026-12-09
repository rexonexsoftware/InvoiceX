import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import { motion } from 'framer-motion';
import { Mail, Lock, ArrowRight, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, loginGoogle, loginSecondStep, user } = useDocument();
  const [ticket, setTicket] = useState(null); // set when two-factor login asks for a code
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  // Set when the app signed the user out because their session expired
  const [notice] = useState(() => {
    const n = sessionStorage.getItem('invoicex_login_notice') || '';
    sessionStorage.removeItem('invoicex_login_notice');
    return n;
  });

  React.useEffect(() => {
    if (user) {
      navigate('/dashboard');
    }
  }, [user, navigate]);

  React.useEffect(() => {
    // 1. Define callback for Google auth response
    window.handleGoogleLoginCallback = async (response) => {
      try {
        setError('');
        const r = await loginGoogle(response.credential);
        if (r?.twoFactorRequired) { setTicket(r.ticket); return; }
        navigate('/dashboard');
      } catch (err) {
        setError(err.message || 'Google Sign In failed.');
      }
    };

    // 2. Initialize and render Google Sign In button
    const initializeGoogleSignIn = () => {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID || "530350336409-hur88m19opf9oj9ggcl2vfutmhrilpst.apps.googleusercontent.com",
          callback: window.handleGoogleLoginCallback
        });
        const btnParent = document.getElementById("google-signin-btn-container");
        if (btnParent) {
          window.google.accounts.id.renderButton(btnParent, {
            theme: "outline",
            size: "large",
            width: "360",
            text: "signin_with",
            logo_alignment: "center"
          });
        }
      }
    };

    if (window.google?.accounts?.id) {
      initializeGoogleSignIn();
    } else {
      const timer = setTimeout(initializeGoogleSignIn, 500);
      return () => {
        clearTimeout(timer);
        delete window.handleGoogleLoginCallback;
      };
    }

    return () => {
      delete window.handleGoogleLoginCallback;
    };
  }, [loginGoogle, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in all fields.');
      return;
    }
    try {
      setError('');
      const r = await login(email, password);
      if (r?.twoFactorRequired) { setTicket(r.ticket); setPassword(''); return; }
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    }
  };

  const handleCode = async (e) => {
    e.preventDefault();
    if (!code.trim()) { setError('Enter the code from your authenticator app.'); return; }
    setChecking(true);
    try {
      setError('');
      await loginSecondStep(ticket, code);
      navigate('/dashboard');
    } catch (err) {
      if (err.code === 'TICKET_EXPIRED') { setTicket(null); setCode(''); }
      setError(err.message || 'That code is not right.');
    } finally {
      setChecking(false);
    }
  };

  const handleForgotPassword = () => {
    navigate('/forgot-password', { state: { email } });
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col justify-between font-sans">
      <Navbar />

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 gap-10 items-center">
        
        {/* LEFT SIDE: Visual Illustration & Brand Taglines */}
        <div className="hidden lg:flex lg:col-span-6 flex-col justify-center text-left relative bg-slate-900 rounded-[32px] p-12 overflow-hidden h-[540px] text-white shadow-xl">
          {/* Glowing Accents */}
          <div className="absolute top-[-10%] right-[-10%] w-72 h-72 bg-brand-blue/15 rounded-full blur-3xl"></div>
          <div className="absolute bottom-[-15%] left-[-10%] w-80 h-80 bg-brand-cyan/10 rounded-full blur-3xl"></div>

          {/* Floating graphic objects */}
          <div className="absolute top-10 right-10 w-6 h-6 border border-white/10 rounded-lg rotate-45 animate-float"></div>
          <div className="absolute bottom-16 right-16 w-8 h-8 border-2 border-white/5 rounded-full animate-float-delayed"></div>

          <div className="relative z-10 space-y-6">
            <div className="inline-flex items-center gap-1 bg-white/5 border border-white/10 px-3 py-1 rounded-full text-xs font-bold text-brand-cyan">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Digital Billing Hub</span>
            </div>

            <h1 className="text-4xl font-black tracking-tight leading-tight">
              Welcome to INVOICEX
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed font-semibold max-w-md">
              Your Digital Invoice Partner. Simplify estimation, format GST details, cache drafts, and receive client settlements seamlessly.
            </p>

            {/* Simulated mini dashboard item */}
            <div className="pt-6">
              <div className="bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-md max-w-sm shadow-2xl">
                <div className="flex items-center justify-between mb-3 text-xs text-slate-400 font-bold">
                  <span>Acme Corp Settlement</span>
                  <span className="text-brand-mint flex items-center gap-0.5"><TrendingUp className="w-3.5 h-3.5" /> +12.4%</span>
                </div>
                <div className="text-2xl font-black tracking-tight">₹ 45,000.00</div>
                <div className="mt-3 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-brand-mint"></span>
                  <span className="text-[10px] text-slate-450 font-bold uppercase tracking-wider">Paid Invoice #INV-056</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: Authentication Card */}
        <div className="lg:col-span-6 flex items-center justify-center">
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="w-full max-w-[440px] bg-white border border-slate-200 rounded-3xl p-8 sm:p-10 shadow-xl text-left backdrop-blur-xl bg-white/95"
          >
            <div className="text-center mb-8">
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">Welcome Back</h2>
              <p className="text-xs text-slate-500 mt-1.5 font-semibold">Log in to manage your professional invoices</p>
            </div>

            {notice && !error && (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-100 rounded-xl text-[11px] font-bold text-amber-700">
                {notice}
              </div>
            )}
            {error && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-100 rounded-xl text-[11px] font-bold text-rose-600">
                {error}
              </div>
            )}

            {ticket ? (
              <form onSubmit={handleCode} className="space-y-4">
                <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <ShieldCheck className="w-5 h-5 text-brand-blue shrink-0 mt-0.5" />
                  <p className="text-[11px] font-semibold text-slate-600 leading-relaxed">
                    Two-factor login is on. Open your authenticator app and enter the 6-digit code for InvoiceX. Lost your phone? Enter one of your backup codes instead.
                  </p>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Code</label>
                  <input
                    autoFocus
                    inputMode="text"
                    autoComplete="one-time-code"
                    value={code}
                    maxLength={12}
                    onChange={(e) => { setCode(e.target.value); setError(''); }}
                    className="w-full text-center text-lg tracking-[0.4em] font-black px-4 py-3.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white"
                    placeholder="123456"
                  />
                </div>
                <button type="submit" disabled={checking}
                  className="w-full flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-xs font-bold text-white bg-slate-950 hover:bg-brand-blue disabled:opacity-60 cursor-pointer shadow-md transition-all">
                  {checking ? 'Checking…' : 'Verify and sign in'} <ArrowRight className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => { setTicket(null); setCode(''); setError(''); }}
                  className="w-full text-[11px] font-bold text-slate-500 hover:text-slate-900 cursor-pointer">
                  Back to sign in
                </button>
              </form>
            ) : (<>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Email Address</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setError(''); }}
                    className="w-full text-xs pl-11 pr-4 py-3.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors"
                    placeholder="name@company.com"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider">Password</label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-[10px] font-bold text-brand-blue hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(''); }}
                    className="w-full text-xs pl-11 pr-4 py-3.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-xs font-bold text-white bg-slate-950 hover:bg-brand-blue cursor-pointer shadow-md hover:shadow-brand-blue/15 transition-all"
              >
                Sign In with Email
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="relative my-6 text-center">
              <hr className="border-slate-200" />
              <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-3 text-[9px] font-bold text-slate-450 uppercase tracking-wider">Or continue with</span>
            </div>

            </>)}
            <div className={`w-full flex justify-center mb-6 ${ticket ? 'hidden' : ''}`}>
              <div id="google-signin-btn-container"></div>
            </div>

            <p className="text-center text-xs text-slate-500 font-semibold">
              Don't have an account?{' '}
              <Link to="/register" className="font-bold text-brand-blue hover:underline">
                Create an account
              </Link>
            </p>
          </motion.div>
        </div>

      </div>

      <Footer />
    </div>
  );
}
