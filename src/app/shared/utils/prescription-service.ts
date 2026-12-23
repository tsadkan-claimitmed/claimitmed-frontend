import { COUNTRY_OPTIONS } from '../constants/country-options';

export interface PrescriptionLike {
  serviceName: string;
  serviceCode: string;
  category?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  genericName?: string | null;
  strength?: string | null;
  dosageForm?: string | null;
  presentation?: string | null;
  country?: string | null;
  countryCode?: string | null;
}

export function isPrescriptionService(service: PrescriptionLike): boolean {
  const token = `${service.categoryCode ?? ''} ${service.categoryName ?? ''} ${service.category ?? ''}`.toUpperCase();
  return token.includes('MEDICATION') || token.includes('PRESCRIPTION') || token.includes('PHARMACY');
}

export function countryLabel(code?: string | null): string {
  if (!code) return '';
  return COUNTRY_OPTIONS.find((row) => row.value === code)?.label ?? code;
}

export function prescriptionDetails(service: PrescriptionLike): { label: string; value: string }[] {
  if (!isPrescriptionService(service)) return [];
  const rows: { label: string; value: string }[] = [
    { label: 'Generic name', value: service.serviceName },
    { label: 'Strength', value: service.strength?.trim() ?? '' },
    { label: 'Dosage form', value: service.dosageForm?.trim() ?? '' },
    { label: 'Presentation', value: service.presentation?.trim() ?? '' },
    { label: 'Country', value: countryLabel(service.countryCode ?? service.country) },
    { label: 'Code', value: service.serviceCode },
  ];
  return rows.filter((row) => !!row.value);
}

export function prescriptionSearchText(service: PrescriptionLike): string {
  return [
    service.serviceName,
    service.serviceCode,
    service.strength,
    service.dosageForm,
    service.presentation,
    service.countryCode,
    service.country,
    countryLabel(service.countryCode ?? service.country),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}
