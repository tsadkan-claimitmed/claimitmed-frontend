import { Benefit, PolicyOrgSummary } from '../../../core/models';

export function formatOrgAddress(org: PolicyOrgSummary): string {
  const parts = [org.streetAddress, org.city, org.state].filter(Boolean);
  return parts.length ? parts.join(', ') : '—';
}

export function formatEnumLabel(value?: string | null): string {
  if (!value) return '—';
  return value.replaceAll('_', ' ');
}

export function coreCoverModules(benefits: Benefit[]): Benefit[] {
  return benefits.filter((benefit) => benefit.moduleKind === 'CORE');
}

export function addOnCoverModules(benefits: Benefit[]): Benefit[] {
  return benefits.filter((benefit) => benefit.moduleKind === 'ADD_ON');
}
