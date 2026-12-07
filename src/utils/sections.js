// The app uses hash URLs (/#/dashboard), so a plain "/#pricing" link is read as a route and
// leads nowhere. Use these helpers to reach a landing-page section from anywhere instead.

export function scrollToSection(id) {
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return true;
}

// From the landing page: scroll. From any other page: open the landing page, which scrolls on arrival.
export function goToSection(navigate, id) {
  const onLanding = ['', '#', '#/'].includes(window.location.hash);
  if (onLanding && scrollToSection(id)) return;
  navigate('/', { state: { scrollTo: id } });
}
