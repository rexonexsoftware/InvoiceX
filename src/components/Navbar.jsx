import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import { goToSection } from '../utils/sections';
import { getViewAs, endViewAs } from '../utils/viewAs';
import { Menu, X, ArrowRight, LogOut, User, LayoutDashboard, FileText, Sun, Moon, Users, Package, Eye } from 'lucide-react';

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, theme, toggleTheme, storageFull, setStorageFull } = useDocument();
  const viewAs = getViewAs();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const hideNavbar = window.location.href.includes('hide-nav');
  if (hideNavbar) return null;

  const isEditorPage = location.pathname.includes('/builder') || 
                       location.pathname.includes('/template-builder') || 
                       location.pathname === '/preview' || 
                       location.pathname === '/customize';

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // Logged-in pages have more links, so they switch to the menu button on tablets too
  const wide = user && !isEditorPage;
  const navLinks = user 
    ? [
        { name: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { name: 'Templates', path: '/templates', icon: <FileText className="w-4 h-4" /> },
        { name: 'Customers', path: '/customers', icon: <Users className="w-4 h-4" /> },
        { name: 'Products', path: '/products', icon: <Package className="w-4 h-4" /> },
        ...(user.role === 'superadmin' ? [{ name: 'Admin Panel', path: '/admin', icon: <User className="w-4 h-4" /> }] : [])
      ]
    : [];

  const guestNavLinks = [
    { name: 'Features', section: 'features', isAnchor: true },
    { name: 'Templates', path: '/login', isAnchor: false },
    { name: 'Pricing', section: 'pricing', isAnchor: true },
    { name: 'FAQ', section: 'faq', isAnchor: true }
  ];

  return (
    <nav className="sticky top-0 z-50 w-full glassmorphism transition-all duration-300 border-b border-slate-200/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">
          
          {/* Left: Brand Logo */}
          <div className="flex-shrink-0 flex items-center">
            <Link to={user ? "/dashboard" : "/"} className="flex items-center group">
              {/* Dark mode uses the version with the black parts in white */}
              <img src="/logo-full.png" alt="INVOICEX - Digital Invoicing Partner"
                className="dark:hidden h-10 sm:h-11 lg:h-14 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]" />
              <img src="/logo-full-light.png" alt="INVOICEX - Digital Invoicing Partner"
                className="hidden dark:block h-10 sm:h-11 lg:h-14 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]" />
            </Link>
          </div>

          {/* Center: Nav links (Desktop) */}
          {!isEditorPage && (
            <div className={`hidden ${wide ? 'xl:flex' : 'md:flex'} items-center gap-4 lg:gap-8`}>
              {user ? (
                // Logged in links
                navLinks.map((link) => (
                  <Link
                    key={link.name}
                    to={link.path}
                    className="text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors duration-200 flex items-center gap-1.5 relative group whitespace-nowrap"
                  >
                    <span className="hidden xl:inline-flex">{link.icon}</span>
                    {link.name}
                    <span className="absolute left-0 right-0 bottom-[-4px] h-[2px] bg-gradient-to-r from-brand-blue to-brand-cyan scale-x-0 group-hover:scale-x-100 transition-transform origin-left duration-300"></span>
                  </Link>
                ))
              ) : (
                // Landing page anchor links
                guestNavLinks.map((link) => (
                  link.isAnchor ? (
                    <a
                      key={link.name}
                      href={`#/`}
                      onClick={(e) => { e.preventDefault(); goToSection(navigate, link.section); }}
                      className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors duration-200 relative group"
                    >
                      {link.name}
                      <span className="absolute left-0 right-0 bottom-[-4px] h-[2px] bg-gradient-to-r from-brand-blue to-brand-cyan scale-x-0 group-hover:scale-x-100 transition-transform origin-left duration-300"></span>
                    </a>
                  ) : (
                    <Link
                      key={link.name}
                      to={link.path}
                      className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors duration-200 relative group"
                    >
                      {link.name}
                      <span className="absolute left-0 right-0 bottom-[-4px] h-[2px] bg-gradient-to-r from-brand-blue to-brand-cyan scale-x-0 group-hover:scale-x-100 transition-transform origin-left duration-300"></span>
                    </Link>
                  )
                ))
              )}
            </div>
          )}

          {/* Right: Actions (Desktop) */}
          <div className={`hidden ${wide ? 'xl:flex' : 'md:flex'} items-center gap-2 lg:gap-4 shrink-0`}>
            {/* Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className="p-2 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors text-slate-500 dark:text-slate-400 cursor-pointer"
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />}
            </button>

            {isEditorPage ? (
              // Inside Builder/Preview/Customize Workspace
              <div className="flex items-center gap-4">
                <Link
                  to="/dashboard"
                  className="text-xs font-bold text-slate-600 hover:text-slate-950 flex items-center gap-1.5 px-4 py-2 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Exit to Dashboard
                </Link>
                <div className="h-4 w-[1px] bg-slate-200"></div>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-slate-950 flex items-center justify-center text-xs text-white font-extrabold select-none">
                    {user?.name ? user.name[0].toUpperCase() : 'U'}
                  </div>
                  <span className="text-xs font-bold text-slate-800">{user?.name || 'User'}</span>
                </div>
              </div>
            ) : user ? (
              // Logged in (Standard page)
              <div className="flex items-center gap-4">
                <Link
                  to="/account"
                  title="My account: plan, usage and settings"
                  className={`flex items-center gap-2 px-3.5 py-1.5 border rounded-2xl select-none transition-colors ${location.pathname === '/account' ? 'bg-slate-100 border-slate-400' : 'bg-slate-50 border-slate-200 hover:border-slate-400'}`}
                >
                  <div className="w-6 h-6 rounded-full bg-slate-950 flex items-center justify-center text-[10px] text-white font-extrabold">
                    {user.name ? user.name[0].toUpperCase() : 'U'}
                  </div>
                  <span className="text-xs font-bold text-slate-800">{user.name}</span>
                </Link>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-full text-xs font-bold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Logout
                </button>
              </div>
            ) : (
              // Guest view (Landing page)
              <Link
                to="/login"
                className="relative inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-sm font-bold text-white bg-slate-950 overflow-hidden group shadow-lg shadow-slate-950/10 hover:shadow-brand-blue/25 transition-all duration-300 active:scale-98 cursor-pointer"
              >
                <span className="absolute inset-0 w-full h-full bg-gradient-to-r from-brand-blue via-brand-cyan to-brand-mint opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-0"></span>
                <span className="relative z-10 flex items-center gap-1 group-hover:text-white whitespace-nowrap">
                  Get Started <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </span>
              </Link>
            )}
          </div>

          {/* Mobile controls */}
          <div className={`flex items-center gap-2 ${wide ? 'xl:hidden' : 'md:hidden'}`}>
            {/* Theme Toggle Button (Mobile) */}
            <button
              onClick={toggleTheme}
              className="p-2 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors text-slate-500 dark:text-slate-400 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-5 h-5 text-amber-500" /> : <Moon className="w-5 h-5 text-indigo-500" />}
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400 transition-all duration-200"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className={`${wide ? 'xl:hidden' : 'md:hidden'} glassmorphism border-t border-slate-200/50 px-4 pt-2 pb-6 flex flex-col gap-4 animate-fadeIn text-left`}>
          {isEditorPage ? (
            <div className="flex flex-col gap-3 pt-2">
              <div className="flex items-center gap-2 py-2 px-3 border border-slate-100 rounded-xl bg-slate-50">
                <div className="w-8 h-8 rounded-full bg-slate-950 flex items-center justify-center text-xs text-white font-extrabold">
                  {user?.name ? user.name[0].toUpperCase() : 'U'}
                </div>
                <span className="text-sm font-bold text-slate-800">{user?.name || 'User'}</span>
              </div>
              <Link
                to="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="text-center font-bold text-slate-700 border border-slate-200 py-2 rounded-full hover:bg-slate-50"
              >
                Exit to Dashboard
              </Link>
            </div>
          ) : user ? (
            <>
              {navLinks.map((link) => (
                <Link
                  key={link.name}
                  to={link.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-base font-semibold text-slate-600 hover:text-slate-900 py-2 border-b border-slate-100 flex items-center gap-2"
                >
                  {link.icon}
                  {link.name}
                </Link>
              ))}
              <div className="flex flex-col gap-3 pt-3">
                <Link
                  to="/account"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 py-2 px-3 border border-slate-100 rounded-xl bg-slate-50"
                >
                  <div className="w-8 h-8 rounded-full bg-slate-950 flex items-center justify-center text-xs text-white font-extrabold">
                    {user.name ? user.name[0].toUpperCase() : 'U'}
                  </div>
                  <span className="text-sm font-bold text-slate-800">{user.name}</span>
                  <span className="ml-auto text-[11px] font-bold text-slate-500">My account</span>
                </Link>
                <button
                  onClick={() => { setMobileMenuOpen(false); handleLogout(); }}
                  className="text-center font-bold text-slate-755 bg-slate-100 hover:bg-slate-200 py-2 rounded-full"
                >
                  Logout
                </button>
              </div>
            </>
          ) : (
            <>
              {guestNavLinks.map((link) => (
                link.isAnchor ? (
                  <a
                    key={link.name}
                    href={`#/`}
                    onClick={(e) => { e.preventDefault(); setMobileMenuOpen(false); goToSection(navigate, link.section); }}
                    className="text-base font-semibold text-slate-600 hover:text-slate-900 py-2 border-b border-slate-100"
                  >
                    {link.name}
                  </a>
                ) : (
                  <Link
                    key={link.name}
                    to={link.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-base font-semibold text-slate-600 hover:text-slate-900 py-2 border-b border-slate-100"
                  >
                    {link.name}
                  </Link>
                )
              ))}
              <div className="flex flex-col gap-3 pt-3">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center font-bold text-slate-700 hover:text-slate-950 py-2 border border-slate-200 rounded-full"
                >
                  Login
                </Link>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center font-bold text-white bg-gradient-to-r from-brand-blue via-brand-cyan to-brand-mint py-2.5 rounded-full shadow-lg shadow-brand-blue/20 animate-fadeIn"
                >
                  Get Started
                </Link>
              </div>
            </>
          )}
        </div>
      )}
      {user && viewAs && (
        <div className="w-full bg-violet-700 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
            <Eye className="w-4 h-4 shrink-0" />
            <span className="flex-1 min-w-[200px]">
              Support view: you are seeing <strong>{viewAs.name}</strong> ({viewAs.email}) as they see it. Read-only; ends at {new Date(viewAs.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
            </span>
            <button type="button" onClick={endViewAs} className="px-3 py-1 rounded-lg bg-white text-violet-800 font-bold hover:bg-violet-50 cursor-pointer">Back to admin</button>
          </div>
        </div>
      )}
      {user && storageFull && (
        <div className="w-full bg-amber-50 border-t border-amber-200 text-amber-900">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
            <span className="flex-1 min-w-[200px]">{storageFull} Unsaved changes are kept on this device for now.</span>
            <Link to="/account?tab=overview" className="font-bold underline underline-offset-2 hover:text-amber-950">See storage</Link>
            <button type="button" onClick={() => setStorageFull(null)} className="p-1 rounded hover:bg-amber-100 cursor-pointer" aria-label="Dismiss">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </nav>
  );
}
