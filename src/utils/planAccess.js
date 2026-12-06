/**
 * Plan / template access rules (mirror of the server-side checks in server.js).
 * The server is the real gate; these helpers only decide what the UI shows.
 *
 * Plan tiers: Free = 0, Basic = 1, Pro = 2, Enterprise = 3.
 * A template can be used when plan.tier >= template.min_plan_tier.
 */
import DOMPurify from 'dompurify';

const TIER_BY_KEY = { free: 0, basic: 1, pro: 2, enterprise: 3 };

export const PLAN_TIER_OPTIONS = [
  { value: 0, label: 'Free (everyone)' },
  { value: 1, label: 'Basic and above' },
  { value: 2, label: 'Pro and above' },
  { value: 3, label: 'Enterprise only' },
];

export function planTier(plan) {
  if (plan && plan.tier !== undefined && plan.tier !== null) return Number(plan.tier);
  return TIER_BY_KEY[plan?.key_name] ?? 0;
}

export function templateMinTier(template) {
  if (template && template.min_plan_tier !== undefined && template.min_plan_tier !== null) {
    return Number(template.min_plan_tier);
  }
  return template?.is_premium === 1 || template?.is_premium === true ? 2 : 0;
}

export function canUseTemplate(template, subscription, user) {
  if (!template) return true;
  if (user?.role === 'superadmin') return true;
  return planTier(subscription?.plan) >= templateMinTier(template);
}

export function requiredPlanLabel(template) {
  const tier = templateMinTier(template);
  return ['Free', 'Basic', 'Pro', 'Enterprise'][tier] || `Level ${tier}`;
}

// Admin-uploaded template HTML is rendered inside the app, so strip anything executable.
export function sanitizeTemplateHtml(html) {
  return DOMPurify.sanitize(html || '', {
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'base', 'meta', 'link', 'form'],
  });
}

// Template CSS: drop anything that could close the <style> tag or run script.
export function sanitizeTemplateCss(css) {
  return String(css || '')
    .replace(/<\/?\s*style[^>]*>/gi, '')
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript\s*:/gi, '');
}
