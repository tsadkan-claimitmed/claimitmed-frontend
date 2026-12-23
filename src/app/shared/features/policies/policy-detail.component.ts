import { Component, HostListener, Input, OnInit, inject } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { PolicyApiService } from '../../../core/services/policy-api.service';
import { SnackbarService } from '../../../core/services/snackbar.service';
import {
  Benefit,
  MedicalService,
  PolicyCoverageDetailItem,
  PolicyDetail,
  PolicyOrgSummary,
} from '../../../core/models';
import { CoverageLimitModel, CoverageScope, PolicyNetworkType } from '../../../core/models/enums';
import { LoadingSpinnerComponent } from '../../components/loading-spinner/loading-spinner.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { StatusBadgeComponent } from '../../components/status-badge/status-badge.component';
import { formatEnumLabel, formatOrgAddress } from './policy-detail.utils';
import { isPrescriptionService, prescriptionDetails, prescriptionSearchText } from '../../utils/prescription-service';
import {
  PolicyPortal,
  PolicyPortalConfig,
  getPolicyPortalConfig,
  policyPortalFromUserType,
} from './policy-portal.config';

@Component({
  selector: 'app-policy-detail',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    DatePipe,
    CurrencyPipe,
    LoadingSpinnerComponent,
    EmptyStateComponent,
    StatusBadgeComponent,
  ],
  templateUrl: './policy-detail.component.html',
  styleUrl: './policy-detail.component.scss',
})
export class PolicyDetailComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(PolicyApiService);
  private readonly auth = inject(AuthService);
  private readonly snackbar = inject(SnackbarService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  @Input() portal?: PolicyPortal;
  @Input() backPath?: string;

  policy: PolicyDetail | null = null;
  loading = true;
  savingPolicy = false;
  savingCoverage = false;
  addingCoverage = false;
  errorMessage = '';
  portalConfig!: PolicyPortalConfig;
  readonly coverageScopes = [
    CoverageScope.INDIVIDUAL,
    CoverageScope.SPOUSE,
    CoverageScope.CHILD,
    CoverageScope.ALL,
  ];
  readonly coverageLimitModels = [CoverageLimitModel.PER_BENEFIT, CoverageLimitModel.POLICY_WALLET];
  readonly policyNetworkTypes = [
    PolicyNetworkType.IN_NETWORK,
    PolicyNetworkType.OUT_OF_NETWORK,
    PolicyNetworkType.IN_AND_OUT_OF_NETWORK,
  ];
  readonly CoverageLimitModel = CoverageLimitModel;
  activeTab: 'overview' | 'coverage' = 'overview';

  editingPolicy = false;
  confirmPolicySave = false;
  editingCoverage = false;
  confirmCoverageSave = false;
  showAddCoverageForm = false;
  coverageDraft: PolicyCoverageDetailItem[] = [];
  coverageActionLoadingId: string | null = null;
  confirmCoverageAction: 'deactivate' | 'remove' | null = null;
  pendingCoverageRow: PolicyCoverageDetailItem | null = null;
  bulkPreauthByServiceId: Record<string, boolean> = {};
  bulkSelectedServiceIds = new Set<string>();

  benefits: Benefit[] = [];
  medicalServices: MedicalService[] = [];
  catalogsLoaded = false;
  selectedBenefitIds = new Set<string>();
  moduleLimits: Record<string, number | null> = {};
  moduleLimitErrors: Record<string, string> = {};
  coverError = '';
  savingModules = false;
  openBenefitId: string | null = null;
  servicePage: Record<string, number> = {};
  readonly servicePageSize = 8;
  savingRowId: string | null = null;
  pendingSaveRow: PolicyCoverageDetailItem | null = null;
  addModalOpen = false;
  addModalBenefitId: string | null = null;
  addSearch = '';
  addSelectedIds = new Set<string>();
  addPreauthByServiceId: Record<string, boolean> = {};
  addingCoverageFromModal = false;

  policyForm = this.fb.group({
    policyName: ['', Validators.required],
    effectiveDate: [''],
    expiryDate: [''],
    status: ['ACTIVE', Validators.required],
    coverageLimitModel: [CoverageLimitModel.PER_BENEFIT],
    maxPrincipalAge: [null as number | null],
    memberSharePercent: [null as number | null],
    creditCutoffPercent: [null as number | null],
    networkType: [PolicyNetworkType.IN_NETWORK, Validators.required],
  });

  addCoverageForm = this.fb.group({
    benefitId: [''],
    medicalServiceId: [''],
    annualLimit: [0],
    coverageScope: [CoverageScope.INDIVIDUAL],
    requiresPreauthorization: [null as boolean | null],
  });

  ngOnInit(): void {
    const resolvedPortal = this.portal ?? policyPortalFromUserType(this.auth.currentUser?.userType);
    const insurerId = this.route.snapshot.queryParamMap.get('insurerId') ?? undefined;
    this.portalConfig = getPolicyPortalConfig(resolvedPortal, { insurerId });

    const policyId = this.route.snapshot.paramMap.get('id');
    if (!policyId) {
      this.errorMessage = 'Policy ID is missing.';
      this.loading = false;
      return;
    }
    this.loadPolicy(policyId);
    if (this.portalConfig.canManageCoverage || this.portalConfig.canEditPolicy) {
      this.loadCatalogs();
    }
  }

  get resolvedBackPath(): string {
    return this.backPath ?? this.portalConfig.defaultBackPath;
  }

  formatAddress(org: PolicyOrgSummary): string {
    return formatOrgAddress(org);
  }

  formatEnum = formatEnumLabel;

  isWalletPolicy(): boolean {
    return this.policy?.coverageLimitModel === CoverageLimitModel.POLICY_WALLET;
  }

  walletLimitDisplay(): string {
    if (!this.policy?.annualLimit) return '—';
    return Number(this.policy.annualLimit).toLocaleString('en-ET', {
      style: 'currency',
      currency: 'ETB',
      maximumFractionDigits: 0,
    });
  }

  preauthCount(): number {
    return this.activeCoverage().filter((row) => row.requiresPreauthorization === true).length;
  }

  activeCoverage(): PolicyCoverageDetailItem[] {
    return (this.policy?.coverage ?? []).filter((row) => !this.isCoverageInactive(row));
  }

  coveredServicesCount(): number {
    return this.activeCoverage().length;
  }

  lineAmount(value: number | string | null | undefined): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  limitDisplay(value: number | string | null | undefined): string {
    const parsed = this.lineAmount(value);
    return parsed === null ? 'N/A' : parsed.toLocaleString('en-ET');
  }

  setTab(tab: 'overview' | 'coverage'): void {
    if (tab === 'coverage' && this.editingPolicy) {
      this.cancelPolicyEdit();
    }
    if (tab === 'overview' && (this.editingCoverage || this.showAddCoverageForm)) {
      this.cancelCoverageEdit();
      this.cancelAddCoverage();
    }
    this.activeTab = tab;
  }

  startPolicyEdit(): void {
    if (!this.policy) return;
    void this.router.navigate([this.portalConfig.policyEditPath(this.policy.id)], {
      queryParams: this.route.snapshot.queryParamMap.get('insurerId')
        ? { insurerId: this.route.snapshot.queryParamMap.get('insurerId') }
        : undefined,
    });
  }

  cancelPolicyEdit(): void {
    this.editingPolicy = false;
    this.confirmPolicySave = false;
    if (this.policy) {
      this.policyForm.patchValue({
        policyName: this.policy.policyName,
        effectiveDate: this.policy.effectiveDate ?? '',
        expiryDate: this.policy.expiryDate ?? '',
        status: this.policy.status,
        coverageLimitModel: CoverageLimitModel.PER_BENEFIT,
        maxPrincipalAge: this.policy.maxPrincipalAge ?? null,
        memberSharePercent: this.policy.memberSharePercent ? Number(this.policy.memberSharePercent) : null,
        creditCutoffPercent: this.policy.creditCutoffPercent ? Number(this.policy.creditCutoffPercent) : null,
      });
    }
  }

  requestPolicySave(): void {
    if (!this.policy || this.policyForm.invalid) return;
    this.confirmPolicySave = true;
  }

  confirmSavePolicy(): void {
    if (!this.policy || this.policyForm.invalid) return;
    this.savingPolicy = true;
    this.errorMessage = '';
    const value = this.policyForm.getRawValue();
    this.api.updatePolicy(this.policy.id, {
      policyName: value.policyName ?? undefined,
      effectiveDate: value.effectiveDate || undefined,
      expiryDate: value.expiryDate || undefined,
      status: value.status ?? undefined,
      maxPrincipalAge: value.maxPrincipalAge ?? undefined,
      memberSharePercent: value.memberSharePercent ?? undefined,
      creditCutoffPercent: value.creditCutoffPercent ?? undefined,
      networkType: value.networkType ?? undefined,
    }).subscribe({
      next: () => {
        this.savingPolicy = false;
        this.confirmPolicySave = false;
        this.editingPolicy = false;
        this.snackbar.success('Policy details saved successfully.');
        this.loadPolicy(this.policy!.id);
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to save policy.';
        this.savingPolicy = false;
      },
    });
  }

  startCoverageEdit(): void {
    this.showAddCoverageForm = false;
    this.coverageDraft = structuredClone(
      (this.policy?.coverage ?? []).filter((row) => !this.isCoverageInactive(row)),
    );
    this.editingCoverage = true;
  }

  cancelCoverageEdit(): void {
    this.editingCoverage = false;
    this.confirmCoverageSave = false;
    this.coverageDraft = [];
  }

  requestCoverageSave(): void {
    if (!this.policy || this.coverageDraft.length === 0) return;
    this.confirmCoverageSave = true;
  }

  confirmSaveCoverage(): void {
    if (!this.policy || this.coverageDraft.length === 0) return;
    this.savingCoverage = true;
    this.errorMessage = '';

    const updates = this.coverageDraft.map((row) =>
      this.api.updateCoverage(this.policy!.id, row.id, this.isWalletPolicy()
        ? { requiresPreauthorization: row.requiresPreauthorization === true ? true : null }
        : {
            annualLimit: this.lineAmount(row.annualLimit) ?? undefined,
            coverageScope: row.coverageScope ?? undefined,
            requiresPreauthorization: row.requiresPreauthorization === true ? true : null,
          }),
    );

    forkJoin(updates).subscribe({
      next: () => {
        this.savingCoverage = false;
        this.confirmCoverageSave = false;
        this.editingCoverage = false;
        this.coverageDraft = [];
        this.snackbar.success('Coverage rules saved successfully.');
        this.loadPolicy(this.policy!.id);
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to save coverage rules.';
        this.savingCoverage = false;
      },
    });
  }

  openAddCoverageForm(): void {
    this.editingCoverage = false;
    this.coverageDraft = [];
    this.showAddCoverageForm = true;
    this.resetAddCoverageForm();
    this.resetBulkCoverageSelection();
    this.errorMessage = '';
  }

  private resetBulkCoverageSelection(): void {
    this.bulkSelectedServiceIds = new Set();
    this.bulkPreauthByServiceId = {};
    for (const service of this.availableBulkServices()) {
      this.bulkPreauthByServiceId[service.id] = false;
    }
  }

  availableBulkServices(): MedicalService[] {
    if (!this.catalogsLoaded) return [];
    const benefitId = this.addCoverageForm.controls.benefitId.value;
    return this.medicalServices.filter((service) => {
      if (this.isWalletPolicy()) {
        return !this.isServiceTaken(service.id);
      }
      if (!benefitId) return false;
      return !this.isServiceTaken(service.id);
    });
  }

  allBulkServicesSelected(): boolean {
    const available = this.availableBulkServices();
    return available.length > 0 && available.every((service) => this.bulkSelectedServiceIds.has(service.id));
  }

  someBulkServicesSelected(): boolean {
    return this.bulkSelectedServiceIds.size > 0 && !this.allBulkServicesSelected();
  }

  toggleSelectAllBulk(checked: boolean): void {
    const next = new Set(this.bulkSelectedServiceIds);
    for (const service of this.availableBulkServices()) {
      if (checked) {
        next.add(service.id);
      } else {
        next.delete(service.id);
      }
    }
    this.bulkSelectedServiceIds = next;
  }

  toggleBulkService(serviceId: string, checked: boolean): void {
    const next = new Set(this.bulkSelectedServiceIds);
    if (checked) {
      next.add(serviceId);
    } else {
      next.delete(serviceId);
    }
    this.bulkSelectedServiceIds = next;
  }

  isBulkServiceSelected(serviceId: string): boolean {
    return this.bulkSelectedServiceIds.has(serviceId);
  }

  onBulkBenefitChange(): void {
    this.resetBulkCoverageSelection();
  }

  selectedBulkCount(): number {
    return this.bulkSelectedServiceIds.size;
  }

  private resetAddCoverageForm(): void {
    if (this.isWalletPolicy()) {
      this.addCoverageForm.reset({
        benefitId: '',
        medicalServiceId: '',
        annualLimit: 0,
        coverageScope: CoverageScope.INDIVIDUAL,
        requiresPreauthorization: null,
      });
      this.addCoverageForm.controls.benefitId.clearValidators();
      this.addCoverageForm.controls.annualLimit.clearValidators();
      this.addCoverageForm.controls.coverageScope.clearValidators();
    } else {
      this.addCoverageForm.reset({
        benefitId: '',
        medicalServiceId: '',
        annualLimit: 0,
        coverageScope: CoverageScope.INDIVIDUAL,
        requiresPreauthorization: null,
      });
      this.addCoverageForm.controls.benefitId.setValidators([Validators.required]);
      this.addCoverageForm.controls.annualLimit.clearValidators();
      this.addCoverageForm.controls.coverageScope.setValidators([Validators.required]);
    }
    this.addCoverageForm.controls.benefitId.updateValueAndValidity();
    this.addCoverageForm.controls.annualLimit.updateValueAndValidity();
    this.addCoverageForm.controls.coverageScope.updateValueAndValidity();
  }

  cancelAddCoverage(): void {
    this.showAddCoverageForm = false;
    this.resetAddCoverageForm();
    this.bulkSelectedServiceIds = new Set();
    this.bulkPreauthByServiceId = {};
  }

  submitAddCoverage(): void {
    if (!this.policy) return;

    if (this.bulkSelectedServiceIds.size === 0) {
      this.errorMessage = 'Select at least one service to add.';
      return;
    }

    if (!this.isWalletPolicy() && this.addCoverageForm.invalid) {
      this.addCoverageForm.markAllAsTouched();
      return;
    }

    this.addingCoverage = true;
    this.errorMessage = '';

    const services = [...this.bulkSelectedServiceIds].map((medicalServiceId) => ({
      medicalServiceId,
      requiresPreauthorization: this.bulkPreauthByServiceId[medicalServiceId] === true ? true : null,
    }));

    const value = this.addCoverageForm.getRawValue();
    const payload = this.isWalletPolicy()
      ? { services }
      : {
          benefitId: value.benefitId!,
          annualLimit: Number(value.annualLimit ?? 0),
          coverageScope: value.coverageScope ?? CoverageScope.INDIVIDUAL,
          services,
        };

    this.api.createBulkCoverage(this.policy.id, payload).subscribe({
      next: (result) => {
        this.addingCoverage = false;
        this.showAddCoverageForm = false;
        const skipped = result.skippedCount > 0 ? ` (${result.skippedCount} already on policy)` : '';
        this.snackbar.success(`${result.created.length} service(s) added to the policy${skipped}.`);
        this.loadPolicy(this.policy!.id);
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to add coverage rules.';
        this.addingCoverage = false;
      },
    });
  }

  isServiceTaken(medicalServiceId: string): boolean {
    return (this.policy?.coverage ?? []).some((row) => row.medicalServiceId === medicalServiceId);
  }

  benefitLabel(benefit: Benefit): string {
    return `${benefit.name} (${benefit.benefitCode})`;
  }

  serviceLabel(service: MedicalService): string {
    return `${service.serviceName} (${service.serviceCode})`;
  }

  isPrescription(service: MedicalService): boolean {
    return isPrescriptionService(service);
  }

  prescriptionRows(service: MedicalService): { label: string; value: string }[] {
    return prescriptionDetails(service);
  }

  isCoverageInactive(row: PolicyCoverageDetailItem): boolean {
    return row.status === 'INACTIVE';
  }

  requestDeactivateCoverage(row: PolicyCoverageDetailItem): void {
    this.pendingCoverageRow = row;
    this.confirmCoverageAction = 'deactivate';
    this.errorMessage = '';
  }

  requestRemoveCoverage(row: PolicyCoverageDetailItem): void {
    this.pendingCoverageRow = row;
    this.confirmCoverageAction = 'remove';
    this.errorMessage = '';
  }

  cancelCoverageAction(): void {
    this.confirmCoverageAction = null;
    this.pendingCoverageRow = null;
  }

  confirmCoverageActionSubmit(): void {
    if (!this.policy || !this.pendingCoverageRow || !this.confirmCoverageAction) return;

    const row = this.pendingCoverageRow;
    this.coverageActionLoadingId = row.id;
    this.errorMessage = '';

    if (this.confirmCoverageAction === 'remove') {
      this.api.deleteCoverage(this.policy.id, row.id).subscribe({
        next: () => {
          this.coverageActionLoadingId = null;
          this.confirmCoverageAction = null;
          this.pendingCoverageRow = null;
          this.snackbar.success('Coverage rule removed from the policy.');
          this.loadPolicy(this.policy!.id);
        },
        error: (err) => {
          this.errorMessage = err.userMessage ?? 'Failed to remove coverage rule.';
          this.coverageActionLoadingId = null;
        },
      });
      return;
    }

    this.api.updateCoverage(this.policy.id, row.id, { status: 'INACTIVE' }).subscribe({
      next: () => {
        this.coverageActionLoadingId = null;
        this.confirmCoverageAction = null;
        this.pendingCoverageRow = null;
        this.snackbar.success('Coverage rule deactivated.');
        this.loadPolicy(this.policy!.id);
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to deactivate coverage rule.';
        this.coverageActionLoadingId = null;
      },
    });
  }

  reactivateCoverage(row: PolicyCoverageDetailItem): void {
    if (!this.policy) return;
    this.coverageActionLoadingId = row.id;
    this.errorMessage = '';
    this.api.updateCoverage(this.policy.id, row.id, { status: 'ACTIVE' }).subscribe({
      next: () => {
        this.coverageActionLoadingId = null;
        this.snackbar.success('Coverage rule reactivated.');
        this.loadPolicy(this.policy!.id);
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to reactivate coverage rule.';
        this.coverageActionLoadingId = null;
      },
    });
  }

  private loadCatalogs(): void {
    forkJoin({
      benefits: this.api.listBenefits(),
      medicalServices: this.api.listMedicalServices(),
    }).subscribe({
      next: ({ benefits, medicalServices }) => {
        this.benefits = benefits;
        this.medicalServices = medicalServices;
        this.catalogsLoaded = true;
        this.syncModuleDraft();
        if (this.showAddCoverageForm) {
          this.resetBulkCoverageSelection();
        }
      },
      error: () => {
        this.errorMessage = 'Failed to load benefits and services catalog.';
      },
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.addModalOpen) this.closeAddModal();
  }

  isBenefitSelected(benefitId: string): boolean {
    return this.selectedBenefitIds.has(benefitId);
  }

  toggleBenefit(benefitId: string, checked: boolean): void {
    const next = new Set(this.selectedBenefitIds);
    if (checked) next.add(benefitId);
    else next.delete(benefitId);
    this.selectedBenefitIds = next;
  }

  setModuleLimit(benefitId: string, value: string): void {
    this.moduleLimits[benefitId] = value === '' ? null : Number(value);
  }

  coverGroups(): Array<{ id: string; name: string; code: string | null; kind: string | null; scope: string | null }> {
    const fromModules = (this.policy?.modules ?? []).map((module) => ({
      id: module.benefitId,
      name: module.benefitName,
      code: module.benefitCode,
      kind: module.moduleKind,
      scope: module.coverageScope as string | null,
    }));
    const known = new Set(fromModules.map((row) => row.id));
    const extras = (this.policy?.coverage ?? [])
      .filter((row) => row.benefitId && !known.has(row.benefitId))
      .map((row) => ({
        id: row.benefitId!,
        name: row.benefitName || 'Benefit',
        code: row.benefitCode,
        kind: null as string | null,
        scope: row.coverageScope ?? null,
      }));
    const uniqueExtras = extras.filter((row, index) => extras.findIndex((item) => item.id === row.id) === index);
    return [...fromModules, ...uniqueExtras];
  }

  coverageForBenefit(benefitId: string): PolicyCoverageDetailItem[] {
    return (this.policy?.coverage ?? []).filter((row) => row.benefitId === benefitId);
  }

  pagedCoverage(benefitId: string): PolicyCoverageDetailItem[] {
    const rows = this.coverageForBenefit(benefitId);
    const page = this.servicePage[benefitId] ?? 1;
    const start = (page - 1) * this.servicePageSize;
    return rows.slice(start, start + this.servicePageSize);
  }

  coveragePageCount(benefitId: string): number {
    return Math.max(1, Math.ceil(this.coverageForBenefit(benefitId).length / this.servicePageSize));
  }

  currentCoveragePage(benefitId: string): number {
    return this.servicePage[benefitId] || 1;
  }

  coverageRangeLabel(benefitId: string): string {
    const total = this.coverageForBenefit(benefitId).length;
    if (total === 0) return '0 services';
    const page = this.servicePage[benefitId] ?? 1;
    const from = (page - 1) * this.servicePageSize + 1;
    const to = Math.min(page * this.servicePageSize, total);
    return `${from}–${to} of ${total}`;
  }

  goCoveragePage(benefitId: string, page: number): void {
    const max = this.coveragePageCount(benefitId);
    this.servicePage = { ...this.servicePage, [benefitId]: Math.min(max, Math.max(1, page)) };
  }

  isAccordionOpen(benefitId: string): boolean {
    return this.openBenefitId === benefitId;
  }

  toggleAccordion(benefitId: string): void {
    this.openBenefitId = this.openBenefitId === benefitId ? null : benefitId;
    if (!this.servicePage[benefitId]) {
      this.servicePage = { ...this.servicePage, [benefitId]: 1 };
    }
  }

  parentScope(benefitId: string): string {
    const module = (this.policy?.modules ?? []).find((row) => row.benefitId === benefitId);
    return module?.coverageScope || CoverageScope.INDIVIDUAL;
  }

  openAddModal(event: Event, benefitId: string): void {
    event.stopPropagation();
    this.addModalBenefitId = benefitId;
    this.addSearch = '';
    this.addSelectedIds = new Set();
    this.addPreauthByServiceId = {};
    this.addModalOpen = true;
    this.errorMessage = '';
  }

  closeAddModal(): void {
    this.addModalOpen = false;
    this.addModalBenefitId = null;
    this.addSelectedIds = new Set();
    this.addSearch = '';
  }

  addModalBenefitName(): string {
    const group = this.coverGroups().find((row) => row.id === this.addModalBenefitId);
    return group?.name ?? 'benefit';
  }

  availableAddServices(): MedicalService[] {
    if (!this.addModalBenefitId || !this.catalogsLoaded) return [];
    const query = this.addSearch.trim().toLowerCase();
    return this.medicalServices.filter((service) => {
      if (this.isServiceTaken(service.id)) return false;
      if (!query) return true;
      return prescriptionSearchText(service).includes(query);
    });
  }

  toggleAddService(serviceId: string, checked: boolean): void {
    const next = new Set(this.addSelectedIds);
    if (checked) next.add(serviceId);
    else next.delete(serviceId);
    this.addSelectedIds = next;
  }

  isAddServiceSelected(serviceId: string): boolean {
    return this.addSelectedIds.has(serviceId);
  }

  allAddServicesSelected(): boolean {
    const available = this.availableAddServices();
    return available.length > 0 && available.every((service) => this.addSelectedIds.has(service.id));
  }

  toggleSelectAllAdd(checked: boolean): void {
    const next = new Set(this.addSelectedIds);
    for (const service of this.availableAddServices()) {
      if (checked) next.add(service.id);
      else next.delete(service.id);
    }
    this.addSelectedIds = next;
  }

  submitAddModal(): void {
    if (!this.policy || !this.addModalBenefitId || this.addSelectedIds.size === 0) return;
    this.addingCoverageFromModal = true;
    const services = [...this.addSelectedIds].map((medicalServiceId) => ({
      medicalServiceId,
      requiresPreauthorization: this.addPreauthByServiceId[medicalServiceId] === true ? true : null,
    }));
    const benefitId = this.addModalBenefitId;
    this.api.createBulkCoverage(this.policy.id, {
      benefitId,
      annualLimit: null,
      coverageScope: this.parentScope(benefitId),
      services,
    }).subscribe({
      next: (result) => {
        this.addingCoverageFromModal = false;
        const skipped = result.skippedCount > 0 ? ` (${result.skippedCount} already on policy)` : '';
        this.snackbar.success(`${result.created.length} service(s) added${skipped}.`);
        this.closeAddModal();
        this.openBenefitId = benefitId;
        this.loadPolicy(this.policy!.id);
      },
      error: (err) => {
        this.addingCoverageFromModal = false;
        this.errorMessage = err.userMessage ?? 'Failed to add services.';
      },
    });
  }

  setRowPreauth(row: PolicyCoverageDetailItem, required: boolean): void {
    row.requiresPreauthorization = required ? true : null;
  }

  requestSaveCoverageRow(row: PolicyCoverageDetailItem): void {
    this.pendingSaveRow = row;
  }

  cancelSaveCoverageRow(): void {
    this.pendingSaveRow = null;
  }

  saveCoverageRow(row: PolicyCoverageDetailItem = this.pendingSaveRow!): void {
    if (!this.policy || !row) return;
    this.savingRowId = row.id;
    this.errorMessage = '';
    this.api.updateCoverage(this.policy.id, row.id, {
      annualLimit: this.lineAmount(row.annualLimit),
      coverageScope: this.parentScope(row.benefitId ?? '') || row.coverageScope || undefined,
      requiresPreauthorization: row.requiresPreauthorization === true ? true : null,
    }).subscribe({
      next: () => {
        this.savingRowId = null;
        this.pendingSaveRow = null;
        this.snackbar.success(`${row.serviceName} saved.`);
      },
      error: (err) => {
        this.savingRowId = null;
        this.errorMessage = err.userMessage ?? 'Failed to save service.';
      },
    });
  }

  setRowLimit(row: PolicyCoverageDetailItem, value: string): void {
    row.annualLimit = value === '' ? null : value;
  }

  saveModules(): void {
    if (!this.policy) return;
    this.coverError = '';
    this.moduleLimitErrors = {};
    if (this.selectedBenefitIds.size === 0) {
      this.coverError = 'Select at least one benefit.';
      return;
    }
    const selected = this.benefits.filter((benefit) => this.selectedBenefitIds.has(benefit.id));
    const wallet = this.isWalletPolicy();
    const modules: { benefitId: string; annualLimit?: number }[] = [];
    let coreTotal = 0;
    let ok = true;
    for (const benefit of selected) {
      if (wallet) {
        modules.push({ benefitId: benefit.id });
        continue;
      }
      const limit = Number(this.moduleLimits[benefit.id] ?? 0);
      if (!limit || limit <= 0) {
        this.moduleLimitErrors[benefit.id] = 'Annual cap is required and must be greater than zero.';
        ok = false;
      } else if (benefit.moduleKind === 'CORE') {
        coreTotal += limit;
      }
      if (limit > 0) modules.push({ benefitId: benefit.id, annualLimit: limit });
    }
    if (coreTotal > 0) {
      for (const benefit of selected) {
        if (benefit.moduleKind !== 'ADD_ON') continue;
        const limit = Number(this.moduleLimits[benefit.id] ?? 0);
        if (limit > coreTotal) {
          this.moduleLimitErrors[benefit.id] = `Cannot exceed core cover (${coreTotal.toLocaleString()} ETB).`;
          ok = false;
        }
      }
    }
    if (!ok) {
      this.coverError = 'Each selected benefit needs a valid annual cap.';
      return;
    }
    this.savingModules = true;
    this.api.replaceModules(this.policy.id, modules).subscribe({
      next: () => {
        this.savingModules = false;
        this.snackbar.success('Cover modules saved.');
        this.loadPolicy(this.policy!.id);
      },
      error: (err) => {
        this.savingModules = false;
        this.errorMessage = err.userMessage ?? 'Failed to save cover modules.';
      },
    });
  }

  private syncModuleDraft(): void {
    this.selectedBenefitIds = new Set();
    this.moduleLimits = {};
    for (const module of this.policy?.modules ?? []) {
      this.moduleLimits[module.benefitId] = Number(module.annualLimit);
      this.selectedBenefitIds.add(module.benefitId);
    }
    for (const benefit of this.benefits) {
      if (this.moduleLimits[benefit.id] === undefined) {
        this.moduleLimits[benefit.id] = null;
      }
    }
  }

  private loadPolicy(id: string): void {
    this.loading = true;
    this.api.getPolicyDetail(id).subscribe({
      next: (policy) => {
        this.policy = policy;
        this.policyForm.patchValue({
          policyName: policy.policyName,
          effectiveDate: policy.effectiveDate ?? '',
          expiryDate: policy.expiryDate ?? '',
          status: policy.status,
          coverageLimitModel: CoverageLimitModel.PER_BENEFIT,
          maxPrincipalAge: policy.maxPrincipalAge ?? null,
          memberSharePercent: policy.memberSharePercent ? Number(policy.memberSharePercent) : null,
          creditCutoffPercent: policy.creditCutoffPercent ? Number(policy.creditCutoffPercent) : null,
          networkType: (policy.networkType ?? PolicyNetworkType.IN_NETWORK) as PolicyNetworkType,
        });
        this.syncModuleDraft();
        this.loading = false;
      },
      error: () => {
        this.errorMessage = 'Policy not found or access denied.';
        this.loading = false;
      },
    });
  }
}
