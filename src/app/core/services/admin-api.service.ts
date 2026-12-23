import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ConfigService } from './config.service';
import {
  Benefit,
  CareSettingType,
  MedicalService,
  MedicalServiceCategory,
  Diagnosis,
  CatalogType,
  PlatformRole,
  InsurerBankAccount,
  ProviderServiceFeeRow,
  Insurer,
  InsurerNetworkLink,
  Employer,
  Provider,
  FraudRule,
  FraudRuleCatalogItem,
  AdminDashboardStats,
  AppUser,
} from '../models';

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  private get base(): string {
    return this.config.apiUrl;
  }

  getDashboardStats(): Observable<AdminDashboardStats> {
    return this.http.get<AdminDashboardStats>(`${this.base}/admin/dashboard/stats`);
  }

  // Users
  getUsers(filters?: {
    userType?: string;
    insuranceCompanyId?: string;
    employerId?: string;
    providerId?: string;
  }): Observable<AppUser[]> {
    let params = new HttpParams();
    if (filters?.userType) params = params.set('userType', filters.userType);
    if (filters?.insuranceCompanyId) params = params.set('insuranceCompanyId', filters.insuranceCompanyId);
    if (filters?.employerId) params = params.set('employerId', filters.employerId);
    if (filters?.providerId) params = params.set('providerId', filters.providerId);
    return this.http.get<AppUser[]>(`${this.base}/users`, { params });
  }

  getRoles(): Observable<PlatformRole[]> {
    return this.http.get<PlatformRole[]>(`${this.base}/roles`);
  }

  updateRole(code: string, body: { name?: string }): Observable<PlatformRole> {
    return this.http.patch<PlatformRole>(`${this.base}/roles/${code}`, body);
  }

  createUser(body: {
    phone: string;
    email?: string;
    password: string;
    userType: string;
    insuranceCompanyId?: string;
    insuranceCompanyIds?: string[];
    managesAllInsurers?: boolean;
    employerId?: string;
    providerId?: string;
    nationalId?: string;
  }): Observable<AppUser> {
    return this.http.post<AppUser>(`${this.base}/users`, body);
  }

  updateUser(id: string, body: {
    phone?: string;
    email?: string | null;
    password?: string;
    insuranceCompanyId?: string | null;
    insuranceCompanyIds?: string[];
    managesAllInsurers?: boolean;
    employerId?: string | null;
    providerId?: string | null;
    memberId?: string | null;
  }): Observable<AppUser> {
    return this.http.patch<AppUser>(`${this.base}/users/${id}`, body);
  }

  activateUser(id: string): Observable<AppUser> {
    return this.http.post<AppUser>(`${this.base}/users/${id}/activate`, {});
  }

  deactivateUser(id: string): Observable<AppUser> {
    return this.http.post<AppUser>(`${this.base}/users/${id}/deactivate`, {});
  }

  resetUserPassword(id: string, password: string): Observable<AppUser> {
    return this.http.post<AppUser>(`${this.base}/users/${id}/reset-password`, { password });
  }

  // Benefits
  getBenefits(): Observable<Benefit[]> {
    return this.http.get<Benefit[]>(`${this.base}/benefits`);
  }

  getBenefit(id: string): Observable<Benefit> {
    return this.http.get<Benefit>(`${this.base}/benefits/${id}`);
  }

  createBenefit(body: {
    benefitCode: string;
    name: string;
    description?: string;
    eligibleRelationships?: string;
    eligibleSex?: string;
    conditionsEligibility?: string;
    limitsPayment?: string;
    coveredServices?: string;
    excludedServices?: string;
    careTypeIds?: string[];
  }): Observable<Benefit> {
    return this.http.post<Benefit>(`${this.base}/benefits`, body);
  }

  updateBenefit(id: string, body: {
    name?: string;
    description?: string;
    eligibleRelationships?: string;
    eligibleSex?: string;
    conditionsEligibility?: string;
    limitsPayment?: string;
    coveredServices?: string;
    excludedServices?: string;
    careTypeIds?: string[];
  }): Observable<Benefit> {
    return this.http.patch<Benefit>(`${this.base}/benefits/${id}`, body);
  }

  getCareSettingTypes(): Observable<CareSettingType[]> {
    return this.http.get<CareSettingType[]>(`${this.base}/care-setting-types`);
  }

  createCareSettingType(body: {
    code: string;
    name: string;
    sortOrder?: number;
    active?: boolean;
  }): Observable<CareSettingType> {
    return this.http.post<CareSettingType>(`${this.base}/care-setting-types`, body);
  }

  updateCareSettingType(
    id: string,
    body: { name?: string; sortOrder?: number; active?: boolean },
  ): Observable<CareSettingType> {
    return this.http.patch<CareSettingType>(`${this.base}/care-setting-types/${id}`, body);
  }

  deleteCareSettingType(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/care-setting-types/${id}`);
  }

  // Medical Services
  getMedicalServices(): Observable<MedicalService[]> {
    return this.http.get<MedicalService[]>(`${this.base}/medical-services`);
  }

  getMedicalService(id: string): Observable<MedicalService> {
    return this.http.get<MedicalService>(`${this.base}/medical-services/${id}`);
  }

  getMedicalServiceCategories(): Observable<MedicalServiceCategory[]> {
    return this.http.get<MedicalServiceCategory[]>(`${this.base}/medical-service-categories`);
  }

  createMedicalServiceCategory(body: {
    code: string;
    name: string;
    sortOrder?: number;
    active?: boolean;
  }): Observable<MedicalServiceCategory> {
    return this.http.post<MedicalServiceCategory>(`${this.base}/medical-service-categories`, body);
  }

  updateMedicalServiceCategory(
    id: string,
    body: { name?: string; sortOrder?: number; active?: boolean },
  ): Observable<MedicalServiceCategory> {
    return this.http.patch<MedicalServiceCategory>(`${this.base}/medical-service-categories/${id}`, body);
  }

  createMedicalService(body: {
    serviceCode: string;
    serviceName: string;
    category?: string;
    categoryId?: string;
    genericName?: string;
    strength?: string;
    dosageForm?: string;
    presentation?: string;
    countryCode?: string;
  }): Observable<MedicalService> {
    return this.http.post<MedicalService>(`${this.base}/medical-services`, body);
  }

  updateMedicalService(id: string, body: {
    serviceName?: string;
    category?: string;
    categoryId?: string;
    genericName?: string;
    strength?: string;
    dosageForm?: string;
    presentation?: string;
    countryCode?: string;
  }): Observable<MedicalService> {
    return this.http.patch<MedicalService>(`${this.base}/medical-services/${id}`, body);
  }

  getInsurerBankAccounts(insurerId: string): Observable<InsurerBankAccount[]> {
    return this.http.get<InsurerBankAccount[]>(`${this.base}/insurers/${insurerId}/bank-accounts`);
  }

  getInsurerProviderFees(insurerId: string): Observable<ProviderServiceFeeRow[]> {
    return this.http.get<ProviderServiceFeeRow[]>(`${this.base}/insurers/${insurerId}/provider-service-fees`);
  }

  createProviderServiceFee(body: {
    insuranceCompanyId: string;
    providerId: string;
    medicalServiceId: string;
    agreedRate: number;
    effectiveDate?: string;
    status?: string;
  }): Observable<ProviderServiceFeeRow> {
    return this.http.post<ProviderServiceFeeRow>(`${this.base}/provider-service-fees`, body);
  }

  updateProviderServiceFee(
    id: string,
    body: { agreedRate?: number; effectiveDate?: string; status?: string },
  ): Observable<ProviderServiceFeeRow> {
    return this.http.patch<ProviderServiceFeeRow>(`${this.base}/provider-service-fees/${id}`, body);
  }

  // Diagnoses
  getDiagnoses(): Observable<Diagnosis[]> {
    return this.http.get<Diagnosis[]>(`${this.base}/diagnoses`);
  }

  getDiagnosis(id: string): Observable<Diagnosis> {
    return this.http.get<Diagnosis>(`${this.base}/diagnoses/${id}`);
  }

  createDiagnosis(body: { icd10Code: string; description: string }): Observable<Diagnosis> {
    return this.http.post<Diagnosis>(`${this.base}/diagnoses`, body);
  }

  updateDiagnosis(id: string, body: { description?: string }): Observable<Diagnosis> {
    return this.http.patch<Diagnosis>(`${this.base}/diagnoses/${id}`, body);
  }

  // Insurers
  getInsurers(): Observable<Insurer[]> {
    return this.http.get<Insurer[]>(`${this.base}/insurers`);
  }

  getInsurer(id: string): Observable<Insurer> {
    return this.http.get<Insurer>(`${this.base}/insurers/${id}`);
  }

  createInsurer(body: {
    companyCode: string;
    name: string;
    streetAddress?: string;
    city?: string;
    state?: string;
    contactEmail?: string;
    contactPhone?: string;
  }): Observable<Insurer> {
    return this.http.post<Insurer>(`${this.base}/insurers`, body);
  }

  updateInsurer(id: string, body: {
    name?: string;
    streetAddress?: string;
    city?: string;
    state?: string;
    contactEmail?: string;
    contactPhone?: string;
  }): Observable<Insurer> {
    return this.http.patch<Insurer>(`${this.base}/insurers/${id}`, body);
  }

  activateInsurer(id: string): Observable<Insurer> {
    return this.http.post<Insurer>(`${this.base}/insurers/${id}/activate`, {});
  }

  deactivateInsurer(id: string): Observable<Insurer> {
    return this.http.post<Insurer>(`${this.base}/insurers/${id}/deactivate`, {});
  }

  uploadInsurerLogo(id: string, file: File): Observable<Insurer> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<Insurer>(`${this.base}/insurers/${id}/logo`, formData);
  }

  getInsurerNetwork(insuranceCompanyId: string): Observable<InsurerNetworkLink[]> {
    return this.http.get<InsurerNetworkLink[]>(`${this.base}/insurers/${insuranceCompanyId}/network`);
  }

  linkProviderToNetwork(insuranceCompanyId: string, providerId: string): Observable<InsurerNetworkLink> {
    return this.http.post<InsurerNetworkLink>(`${this.base}/insurers/${insuranceCompanyId}/network`, { providerId });
  }

  activateNetworkProvider(insuranceCompanyId: string, providerId: string): Observable<InsurerNetworkLink> {
    return this.http.post<InsurerNetworkLink>(
      `${this.base}/insurers/${insuranceCompanyId}/network/${providerId}/activate`,
      {},
    );
  }

  deactivateNetworkProvider(insuranceCompanyId: string, providerId: string): Observable<InsurerNetworkLink> {
    return this.http.post<InsurerNetworkLink>(
      `${this.base}/insurers/${insuranceCompanyId}/network/${providerId}/deactivate`,
      {},
    );
  }

  // Employers
  getEmployers(): Observable<Employer[]> {
    return this.http.get<Employer[]>(`${this.base}/employers`);
  }

  getEmployer(id: string): Observable<Employer> {
    return this.http.get<Employer>(`${this.base}/employers/${id}`);
  }

  createEmployer(body: {
    employerCode: string;
    name: string;
    streetAddress?: string;
    city?: string;
    state?: string;
    contactEmail?: string;
    contactPhone?: string;
  }): Observable<Employer> {
    return this.http.post<Employer>(`${this.base}/employers`, body);
  }

  updateEmployer(id: string, body: {
    name?: string;
    streetAddress?: string;
    city?: string;
    state?: string;
    contactEmail?: string;
    contactPhone?: string;
  }): Observable<Employer> {
    return this.http.patch<Employer>(`${this.base}/employers/${id}`, body);
  }

  activateEmployer(id: string): Observable<Employer> {
    return this.http.post<Employer>(`${this.base}/employers/${id}/activate`, {});
  }

  deactivateEmployer(id: string): Observable<Employer> {
    return this.http.post<Employer>(`${this.base}/employers/${id}/deactivate`, {});
  }

  uploadEmployerLogo(id: string, file: File): Observable<Employer> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<Employer>(`${this.base}/employers/${id}/logo`, formData);
  }

  // Providers
  getProviders(): Observable<Provider[]> {
    return this.http.get<Provider[]>(`${this.base}/providers`);
  }

  getProvider(id: string): Observable<Provider> {
    return this.http.get<Provider>(`${this.base}/providers/${id}`);
  }

  getProviderTypes(): Observable<CatalogType[]> {
    return this.http.get<CatalogType[]>(`${this.base}/provider-types`);
  }

  createProviderType(body: {
    code: string;
    name: string;
    sortOrder?: number;
    active?: boolean;
  }): Observable<CatalogType> {
    return this.http.post<CatalogType>(`${this.base}/provider-types`, body);
  }

  updateProviderType(
    id: string,
    body: { name?: string; sortOrder?: number; active?: boolean },
  ): Observable<CatalogType> {
    return this.http.patch<CatalogType>(`${this.base}/provider-types/${id}`, body);
  }

  deleteProviderType(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/provider-types/${id}`);
  }

  createProvider(body: {
    providerCode: string;
    name: string;
    providerType: string;
    streetAddress?: string;
    city?: string;
    state?: string;
    contactEmail?: string;
    contactPhone?: string;
  }): Observable<Provider> {
    return this.http.post<Provider>(`${this.base}/providers`, body);
  }

  updateProvider(id: string, body: {
    name?: string;
    providerType?: string;
    streetAddress?: string;
    city?: string;
    state?: string;
    contactEmail?: string;
    contactPhone?: string;
  }): Observable<Provider> {
    return this.http.patch<Provider>(`${this.base}/providers/${id}`, body);
  }

  activateProvider(id: string): Observable<Provider> {
    return this.http.post<Provider>(`${this.base}/providers/${id}/activate`, {});
  }

  deactivateProvider(id: string): Observable<Provider> {
    return this.http.post<Provider>(`${this.base}/providers/${id}/deactivate`, {});
  }

  // Fraud rules
  getFraudRules(): Observable<FraudRule[]> {
    return this.http.get<FraudRule[]>(`${this.base}/fraud/rules`);
  }

  getFraudRule(id: string): Observable<FraudRule> {
    return this.http.get<FraudRule>(`${this.base}/fraud/rules/${id}`);
  }

  getFraudRuleCatalog(): Observable<FraudRuleCatalogItem[]> {
    return this.http.get<FraudRuleCatalogItem[]>(`${this.base}/fraud/rules/catalog`);
  }

  createFraudRule(body: {
    ruleCode: string;
    ruleName: string;
    entityType: string;
    conditionJson: Record<string, unknown>;
    severity: 'HIGH' | 'MEDIUM' | 'LOW';
    action: 'FLAG';
    isActive?: boolean;
  }): Observable<FraudRule> {
    return this.http.post<FraudRule>(`${this.base}/fraud/rules`, body);
  }

  updateFraudRule(id: string, body: {
    ruleName?: string;
    entityType?: string;
    conditionJson?: Record<string, unknown>;
    severity?: 'HIGH' | 'MEDIUM' | 'LOW';
    action?: 'FLAG';
    isActive?: boolean;
  }): Observable<FraudRule> {
    return this.http.patch<FraudRule>(`${this.base}/fraud/rules/${id}`, body);
  }

  activateFraudRule(id: string): Observable<FraudRule> {
    return this.http.post<FraudRule>(`${this.base}/fraud/rules/${id}/activate`, {});
  }

  deactivateFraudRule(id: string): Observable<FraudRule> {
    return this.http.post<FraudRule>(`${this.base}/fraud/rules/${id}/deactivate`, {});
  }

  deleteFraudRule(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/fraud/rules/${id}`);
  }
}
