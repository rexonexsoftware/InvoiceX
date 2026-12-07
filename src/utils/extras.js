// Shared by the admin extras editor (coupon rewards and per-customer grants)

export const EXTRA_TYPE_OPTIONS = [
  { value: 'extra_downloads', label: 'Extra downloads' },
  { value: 'template', label: 'One template' },
  { value: 'template_tier', label: 'Template level' },
  { value: 'plan_days', label: 'Extra plan days' },
];

export const emptyReward = () => ({ type: 'extra_downloads', amount: 10, template_id: '', duration_days: '' });

// Turn the editor's form values into what the API expects
export function rewardToPayload(r) {
  return {
    type: r.type,
    amount: r.type === 'template' ? null : Number(r.amount),
    template_id: r.type === 'template' ? r.template_id : null,
    duration_days: r.type === 'plan_days' || r.duration_days === '' ? null : Number(r.duration_days),
  };
}

