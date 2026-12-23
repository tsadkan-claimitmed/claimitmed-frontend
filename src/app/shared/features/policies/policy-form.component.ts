import { Component, Input, OnDestroy, OnInit, inject } from '@angular/core';
import { Subscription, forkJoin } from 'rxjs';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { PolicyApiService } from '../../../core/services/policy-api.service';
import { SnackbarService } from '../../../core/services/snackbar.service';
import { Benefit, CareSettingType, PolicyDetail } from '../../../core/models';
import { CoverageLimitModel, CoverageScope, PolicyNetworkType } from '../../../core/models/enums';
import { LoadingSpinnerComponent } from '../../components/loading-spinner/loading-spinner.component';
import { EmployerSearchSelectComponent } from '../../components/employer-search-select/employer-search-select.component';
import { InsurerSearchSelectComponent } from '../../components/insurer-search-select/insurer-search-select.component';
import {
  PolicyPortal,
  PolicyPortalConfig,
  getPolicyPortalConfig,
  policyPortalFromUserType,
} from './policy-portal.config';
import { formatEnumLabel } from './policy-detail.utils';

@Component({
  selector: 'app-policy-form',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    LoadingSpinnerComponent,
    EmployerSearchSelectComponent,
    InsurerSearchSelectComponent,
  ],
  templateUrl: './policy-form.component.html',
  styleUrl: './policy-form.component.scss',
})
export class PolicyFormComponent implements OnInit, OnDestroy {
  private readonly api = inject(PolicyApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly snackbar = inject(SnackbarService);
  private limitModelSub?: Subscription;

  @Input() portal?: PolicyPortal;
  @Input() mode: 'create' | 'edit' = 'create';

  portalConfig!: PolicyPortalConfig;
  loading = false;
  saving = false;
  submitted = false;
  confirmSave = false;
  errorMessage = '';
  coverError = '';
  policy: PolicyDetail | null = null;
  benefits: Benefit[] = [];
  careSettingTypes: CareSettingType[] = [];
  selectedBenefitIds = new Set<string>();
  moduleLimits: Record<string, number | null> = {};
  moduleCareTypeIds: Record<string, string> = {};
  moduleLimitErrors: Record<string, string> = {};
  percentForms: Record<string, FormGroup<{
    memberSharePercent: FormControl<number | null>;
    creditCutoffPercent: FormControl<number | null>;
    requiresPreauthorization: FormControl<boolean>;
    maxUsesPerPeriod: FormControl<number | null>;
  }>> = {};

  readonly policyStatuses = ['ACTIVE', 'INACTIVE', 'EXPIRED'];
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

  form = this.fb.group({
    employerId: ['', Validators.required],
    policyNumber: ['', Validators.required],
    policyName: ['', Validators.required],
    effectiveDate: ['', Validators.required],
    expiryDate: ['', Validators.required],
    status: ['ACTIVE', Validators.required],
    insuranceCompanyId: ['', Validators.required],
    coverageLimitModel: [CoverageLimitModel.PER_BENEFIT, Validators.required],
    annualLimit: [null as number | null],
    coverageScope: [CoverageScope.ALL],
    maxPrincipalAge: [null as number | null, [Validators.required, Validators.min(0)]],
    networkType: [PolicyNetworkType.IN_NETWORK, Validators.required],
  }, { validators: PolicyFormComponent.periodOrder });

  ngOnInit(): void {
    const resolvedPortal = this.portal ?? policyPortalFromUserType(this.auth.currentUser?.userType);
    const insurerId = this.route.snapshot.queryParamMap.get('insurerId') ?? undefined;
    this.portalConfig = getPolicyPortalConfig(resolvedPortal, { insurerId });
    this.mode = this.route.snapshot.data['formMode'] ?? this.mode;
    this.syncWalletValidators();
    this.limitModelSub = this.form.controls.coverageLimitModel.valueChanges.subscribe(() => {
      this.syncWalletValidators();
    });
    this.loadCatalogs();
  }

  ngOnDestroy(): void {
    this.limitModelSub?.unsubscribe();
  }

  get pageTitle(): string {
    return this.mode === 'edit' ? 'Edit policy' : 'Create policy';
  }

  get backPath(): string {
    if (this.mode === 'edit' && this.policy) {
      return this.portalConfig.policyDetailPath(this.policy.id);
    }
    return this.portalConfig.defaultBackPath;
  }

  formatEnum = formatEnumLabel;

  isWallet(): boolean {
    return this.form.controls.coverageLimitModel.value === CoverageLimitModel.POLICY_WALLET;
  }

  needsInsurerSelect(): boolean {
    return this.mode === 'create' && !this.route.snapshot.queryParamMap.get('insurerId');
  }

  isBenefitSelected(benefitId: string): boolean {
    return this.selectedBenefitIds.has(benefitId);
  }

  toggleBenefit(benefitId: string, checked: boolean): void {
    const next = new Set(this.selectedBenefitIds);
    if (checked) next.add(benefitId);
    else {
      next.delete(benefitId);
      delete this.moduleLimitErrors[benefitId];
    }
    this.selectedBenefitIds = next;
    if (this.submitted) this.validateCover(false);
  }

  setModuleLimit(benefitId: string, value: string): void {
    this.moduleLimits[benefitId] = value === '' ? null : Number(value);
    if (this.submitted) this.validateCover(false);
  }

  setModuleCareType(benefitId: string, value: string): void {
    this.moduleCareTypeIds[benefitId] = value;
  }

  percentForm(typeId: string) {
    if (!this.percentForms[typeId]) {
      this.percentForms[typeId] = this.buildPercentGroup();
    }
    return this.percentForms[typeId];
  }

  invalid(controlName: string): boolean {
    const control = this.form.get(controlName);
    return !!control && control.invalid && (control.touched || this.submitted);
  }

  percentInvalid(
    typeId: string,
    controlName: 'memberSharePercent' | 'creditCutoffPercent' | 'maxUsesPerPeriod',
  ): boolean {
    const control = this.percentForms[typeId]?.get(controlName);
    return !!control && control.invalid && (control.touched || this.submitted);
  }

  periodError(): string {
    if (!this.submitted && !this.form.touched) return '';
    if (this.form.errors?.['periodOrder']) return 'Expiry date must be on or after the effective date.';
    return '';
  }

  submit(): void {
    this.submitted = true;
    this.form.markAllAsTouched();
    Object.values(this.percentForms).forEach((group) => group.markAllAsTouched());
    const coverOk = this.validateCover(true);

    if (this.form.invalid || this.percentFormsInvalid() || !coverOk) {
      this.errorMessage = 'Fix the highlighted fields before saving.';
      return;
    }

    this.errorMessage = '';
    if (this.mode === 'edit') {
      this.confirmSave = true;
      return;
    }

    this.persistCreate();
  }

  cancelConfirm(): void {
    this.confirmSave = false;
  }

  confirmUpdate(): void {
    if (this.mode !== 'edit' || !this.policy) return;
    this.persistUpdate();
  }

  private careSettingPayload() {
    return this.careSettingTypes.map((type) => {
      const percents = this.percentForms[type.id].getRawValue();
      return {
        careSettingTypeId: type.id,
        memberSharePercent: Number(percents.memberSharePercent),
        creditCutoffPercent: Number(percents.creditCutoffPercent),
        requiresPreauthorization: percents.requiresPreauthorization === true,
        maxUsesPerPeriod: percents.maxUsesPerPeriod != null && percents.maxUsesPerPeriod >= 1
          ? Number(percents.maxUsesPerPeriod)
          : null,
      };
    });
  }

  private persistCreate(): void {
    const modules = this.buildModules();
    const value = this.form.getRawValue();
    const careSettingConfigs = this.careSettingPayload();

    this.saving = true;
    this.errorMessage = '';
    this.api.createPolicy({
      employerId: value.employerId!,
      policyNumber: value.policyNumber!.trim(),
      policyName: value.policyName!.trim(),
      effectiveDate: value.effectiveDate || undefined,
      expiryDate: value.expiryDate || undefined,
      status: value.status || 'ACTIVE',
      insuranceCompanyId: value.insuranceCompanyId || undefined,
      coverageLimitModel: value.coverageLimitModel || CoverageLimitModel.PER_BENEFIT,
      annualLimit: value.coverageLimitModel === CoverageLimitModel.POLICY_WALLET
        ? value.annualLimit ?? undefined
        : undefined,
      coverageScope: value.coverageLimitModel === CoverageLimitModel.POLICY_WALLET
        ? value.coverageScope || undefined
        : undefined,
      maxPrincipalAge: value.maxPrincipalAge ?? undefined,
      networkType: value.networkType || PolicyNetworkType.IN_NETWORK,
      careSettingConfigs,
      modules,
    }).subscribe({
      next: (created) => {
        this.saving = false;
        this.snackbar.success('Policy created.');
        void this.router.navigate([this.portalConfig.policyDetailPath(created.id)], {
          queryParams: this.route.snapshot.queryParamMap.get('insurerId')
            ? { insurerId: this.route.snapshot.queryParamMap.get('insurerId') }
            : undefined,
        });
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to create policy.';
        this.saving = false;
      },
    });
  }

  private persistUpdate(): void {
    if (!this.policy) return;
    const modules = this.buildModules();
    const value = this.form.getRawValue();
    const careSettingConfigs = this.careSettingPayload();

    this.saving = true;
    this.errorMessage = '';
    this.api.updatePolicy(this.policy.id, {
      policyName: value.policyName ?? undefined,
      effectiveDate: value.effectiveDate || undefined,
      expiryDate: value.expiryDate || undefined,
      status: value.status ?? undefined,
      annualLimit: value.coverageLimitModel === CoverageLimitModel.POLICY_WALLET
        ? value.annualLimit ?? undefined
        : undefined,
      coverageScope: value.coverageLimitModel === CoverageLimitModel.POLICY_WALLET
        ? value.coverageScope || undefined
        : undefined,
      maxPrincipalAge: value.maxPrincipalAge ?? undefined,
      networkType: value.networkType ?? undefined,
      careSettingConfigs,
    }).subscribe({
      next: () => {
        this.api.replaceModules(this.policy!.id, modules).subscribe({
          next: () => this.afterSave(),
          error: (err) => {
            this.errorMessage = err.userMessage ?? 'Policy saved, but cover modules failed.';
            this.saving = false;
          },
        });
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to save policy.';
        this.saving = false;
      },
    });
  }

  private afterSave(): void {
    this.saving = false;
    this.confirmSave = false;
    this.snackbar.success('Policy saved.');
    void this.router.navigate([this.portalConfig.policyDetailPath(this.policy!.id)]);
  }

  private percentFormsInvalid(): boolean {
    if (this.careSettingTypes.length === 0) return true;
    return this.careSettingTypes.some((type) => this.percentForms[type.id]?.invalid);
  }

  private validateCover(setMessage: boolean): boolean {
    this.moduleLimitErrors = {};
    this.coverError = '';
    if (this.selectedBenefitIds.size === 0) {
      if (setMessage) this.coverError = 'Select at least one benefit.';
      return false;
    }

    const selected = this.benefits.filter((benefit) => this.selectedBenefitIds.has(benefit.id));
    if (this.isWallet()) {
      return true;
    }
    let coreTotal = 0;
    let ok = true;
    for (const benefit of selected) {
      const limit = Number(this.moduleLimits[benefit.id] ?? 0);
      if (!limit || limit <= 0) {
        this.moduleLimitErrors[benefit.id] = 'Annual cap is required and must be greater than zero.';
        ok = false;
      } else if (benefit.moduleKind === 'CORE') {
        coreTotal += limit;
      }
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
    if (!ok && setMessage) this.coverError = 'Each selected benefit needs a valid annual cap.';
    return ok;
  }

  private buildModules(): {
    benefitId: string;
    annualLimit?: number;
    careSettingTypeId?: string;
  }[] {
    const wallet = this.isWallet();
    return this.benefits
      .filter((benefit) => this.selectedBenefitIds.has(benefit.id))
      .map((benefit) => ({
        benefitId: benefit.id,
        ...(wallet ? {} : { annualLimit: Number(this.moduleLimits[benefit.id]) }),
        ...(this.moduleCareTypeIds[benefit.id] ? { careSettingTypeId: this.moduleCareTypeIds[benefit.id] } : {}),
      }));
  }

  private syncWalletValidators(): void {
    const annual = this.form.controls.annualLimit;
    const scope = this.form.controls.coverageScope;
    if (this.isWallet()) {
      annual.setValidators([Validators.required, Validators.min(0)]);
      scope.setValidators([Validators.required]);
    } else {
      annual.clearValidators();
      scope.clearValidators();
    }
    annual.updateValueAndValidity({ emitEvent: false });
    scope.updateValueAndValidity({ emitEvent: false });
  }

  private loadCatalogs(): void {
    this.loading = true;
    const policyId = this.route.snapshot.paramMap.get('id');
    forkJoin({
      benefits: this.api.listBenefits(),
      types: this.api.listCareSettingTypes(),
    }).subscribe({
      next: ({ benefits, types }) => {
        this.benefits = benefits;
        this.careSettingTypes = types.filter((type) => type.active).sort((a, b) => a.sortOrder - b.sortOrder);
        this.buildPercentForms();
        for (const benefit of benefits) {
          if (this.moduleLimits[benefit.id] === undefined) this.moduleLimits[benefit.id] = null;
        }
        const presetInsurer = this.route.snapshot.queryParamMap.get('insurerId');
        if (presetInsurer) {
          this.form.patchValue({ insuranceCompanyId: presetInsurer });
        }
        const presetEmployer = this.route.snapshot.queryParamMap.get('employerId');
        if (presetEmployer) {
          this.form.patchValue({ employerId: presetEmployer });
        }
        if (this.mode === 'edit' && policyId) {
          this.loadPolicy(policyId);
        } else {
          this.loading = false;
        }
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to load catalogs.';
        this.loading = false;
      },
    });
  }

  private buildPercentGroup() {
    return this.fb.group({
      memberSharePercent: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(0),
        Validators.max(100),
      ]),
      creditCutoffPercent: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(0.01),
        Validators.max(100),
      ]),
      requiresPreauthorization: this.fb.control<boolean>(false, { nonNullable: true }),
      maxUsesPerPeriod: this.fb.control<number | null>(null, [Validators.min(1)]),
    });
  }

  private buildPercentForms(): void {
    this.percentForms = {};
    for (const type of this.careSettingTypes) {
      this.percentForms[type.id] = this.buildPercentGroup();
    }
  }

  private loadPolicy(id: string): void {
    this.api.getPolicyDetail(id).subscribe({
      next: (policy) => {
        this.policy = policy;
        this.form.patchValue({
          employerId: policy.employerId,
          policyNumber: policy.policyNumber,
          policyName: policy.policyName,
          effectiveDate: policy.effectiveDate ?? '',
          expiryDate: policy.expiryDate ?? '',
          status: policy.status,
          insuranceCompanyId: policy.insuranceCompanyId,
          coverageLimitModel: (policy.coverageLimitModel as CoverageLimitModel) || CoverageLimitModel.PER_BENEFIT,
          annualLimit: policy.annualLimit ? Number(policy.annualLimit) : null,
          coverageScope: this.normalizeScope(policy.coverageScope),
          maxPrincipalAge: policy.maxPrincipalAge ?? null,
          networkType: (policy.networkType ?? PolicyNetworkType.IN_NETWORK) as PolicyNetworkType,
        });
        this.form.controls.policyNumber.disable();
        this.form.controls.employerId.disable();
        this.form.controls.insuranceCompanyId.disable();
        this.form.controls.coverageLimitModel.disable();
        this.syncWalletValidators();
        this.selectedBenefitIds = new Set();
        for (const module of policy.modules ?? []) {
          this.moduleLimits[module.benefitId] = Number(module.annualLimit);
          this.moduleCareTypeIds[module.benefitId] = module.careSettingTypeId ?? '';
          this.selectedBenefitIds.add(module.benefitId);
        }
        for (const config of policy.careSettingConfigs ?? []) {
          const group = this.percentForms[config.careSettingTypeId];
          if (group) {
            group.patchValue({
              memberSharePercent: Number(config.memberSharePercent),
              creditCutoffPercent: Number(config.creditCutoffPercent),
              requiresPreauthorization: config.requiresPreauthorization === true,
              maxUsesPerPeriod: config.maxUsesPerPeriod ?? null,
            });
          }
        }
        this.loading = false;
      },
      error: () => {
        this.errorMessage = 'Policy not found or access denied.';
        this.loading = false;
      },
    });
  }

  private normalizeScope(scope?: string | null): CoverageScope {
    if (scope === CoverageScope.FAMILY) return CoverageScope.ALL;
    if (scope === CoverageScope.SPOUSE || scope === CoverageScope.CHILD || scope === CoverageScope.INDIVIDUAL) {
      return scope;
    }
    return CoverageScope.ALL;
  }

  private static periodOrder(group: AbstractControl) {
    const start = group.get('effectiveDate')?.value;
    const end = group.get('expiryDate')?.value;
    if (!start || !end) return null;
    return start <= end ? null : { periodOrder: true };
  }
}
