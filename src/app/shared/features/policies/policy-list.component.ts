import { Component, Input, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { PolicyApiService } from '../../../core/services/policy-api.service';
import { DebouncedSearchService } from '../../../core/services/debounced-search.service';
import { Benefit, PolicyListItem } from '../../../core/models';
import { CoverageLimitModel, CoverageScope, PolicyNetworkType } from '../../../core/models/enums';
import { LoadingSpinnerComponent } from '../../components/loading-spinner/loading-spinner.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { EmployerSearchSelectComponent } from '../../components/employer-search-select/employer-search-select.component';
import {
  PolicyPortal,
  PolicyPortalConfig,
  getPolicyPortalConfig,
  policyPortalFromUserType,
} from './policy-portal.config';

@Component({
  selector: 'app-policy-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    DatePipe,
    LoadingSpinnerComponent,
    EmptyStateComponent,
    EmployerSearchSelectComponent,
  ],
  templateUrl: './policy-list.component.html',
  styleUrl: './policy-list.component.scss',
})
export class PolicyListComponent implements OnInit, OnDestroy {
  private readonly api = inject(PolicyApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly debouncedSearch = inject(DebouncedSearchService);
  private searchHandler = this.debouncedSearch.createDebouncedHandler((query) => {
    this.appliedSearch = query;
    this.loadPolicies();
  });

  @Input() portal?: PolicyPortal;
  @Input() insuranceCompanyId?: string;
  @Input() embedded = false;
  @Input() pageTitle = 'Policies';
  @Input() subtitle = 'Browse and manage insurance policies';

  policies: PolicyListItem[] = [];
  loading = true;
  errorMessage = '';
  searchQuery = '';
  appliedSearch = '';
  statusFilter = '';
  effectiveFrom = '';
  effectiveTo = '';
  portalConfig!: PolicyPortalConfig;

  showCreateForm = false;
  creatingPolicy = false;
  createErrorMessage = '';
  readonly policyStatuses = ['ACTIVE', 'INACTIVE', 'EXPIRED'];
  readonly coverageScopes = [CoverageScope.INDIVIDUAL, CoverageScope.FAMILY, CoverageScope.ALL];
  benefits: Benefit[] = [];
  selectedAddOnIds = new Set<string>();
  moduleLimits: Record<string, number | null> = {};
  readonly policyNetworkTypes = [
    PolicyNetworkType.IN_NETWORK,
    PolicyNetworkType.OUT_OF_NETWORK,
    PolicyNetworkType.IN_AND_OUT_OF_NETWORK,
  ];
  readonly CoverageLimitModel = CoverageLimitModel;

  createForm = this.fb.group({
    employerId: ['', Validators.required],
    policyNumber: ['', Validators.required],
    policyName: ['', Validators.required],
    effectiveDate: [''],
    expiryDate: [''],
    status: ['ACTIVE', Validators.required],
    insuranceCompanyId: [''],
    coverageLimitModel: [CoverageLimitModel.PER_BENEFIT],
    maxPrincipalAge: [65 as number | null],
    memberSharePercent: [10 as number | null],
    creditCutoffPercent: [75 as number | null],
    networkType: [PolicyNetworkType.IN_NETWORK, Validators.required],
  });

  ngOnInit(): void {
    const resolvedPortal = this.portal ?? policyPortalFromUserType(this.auth.currentUser?.userType);
    this.portalConfig = getPolicyPortalConfig(resolvedPortal, {
      insurerId: this.insuranceCompanyId,
    });
    this.loadPolicies();
    this.loadBenefits();
  }

  ngOnDestroy(): void {
    this.searchHandler.destroy();
  }

  onSearchInput(value: string): void {
    this.searchQuery = value;
    this.searchHandler.update(value);
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.appliedSearch = '';
    this.loadPolicies();
  }

  onFiltersChanged(): void {
    this.loadPolicies();
  }

  openPolicy(policy: PolicyListItem): void {
    void this.router.navigate([this.portalConfig.policyDetailPath(policy.id)], {
      queryParams: this.insuranceCompanyId ? { insurerId: this.insuranceCompanyId } : undefined,
    });
  }

  openPolicyEdit(event: Event, policy: PolicyListItem): void {
    event.stopPropagation();
    this.openPolicy(policy);
  }

  formatEnumLabel(value: string): string {
    return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  coreBenefits(): Benefit[] {
    return this.benefits.filter((benefit) => benefit.moduleKind === 'CORE');
  }

  addOnBenefits(): Benefit[] {
    return this.benefits.filter((benefit) => benefit.moduleKind !== 'CORE');
  }

  isAddOnSelected(benefitId: string): boolean {
    return this.selectedAddOnIds.has(benefitId);
  }

  toggleAddOn(benefitId: string, checked: boolean): void {
    const next = new Set(this.selectedAddOnIds);
    if (checked) {
      next.add(benefitId);
    } else {
      next.delete(benefitId);
    }
    this.selectedAddOnIds = next;
  }

  setModuleLimit(benefitId: string, value: string): void {
    this.moduleLimits[benefitId] = value === '' ? null : Number(value);
  }

  private loadBenefits(): void {
    this.api.listBenefits().subscribe({
      next: (benefits) => {
        this.benefits = benefits;
        for (const benefit of benefits) {
          if (this.moduleLimits[benefit.id] === undefined) {
            this.moduleLimits[benefit.id] = benefit.moduleKind === 'CORE' ? 300000 : null;
          }
        }
      },
    });
  }

  toggleCreateForm(): void {
    this.showCreateForm = !this.showCreateForm;
    this.createErrorMessage = '';
    if (this.showCreateForm) {
      this.createForm.reset({
        employerId: '',
        policyNumber: '',
        policyName: '',
        effectiveDate: '',
        expiryDate: '',
        status: 'ACTIVE',
        insuranceCompanyId: this.insuranceCompanyId ?? '',
        coverageLimitModel: CoverageLimitModel.PER_BENEFIT,
        maxPrincipalAge: 65,
        memberSharePercent: 10,
        creditCutoffPercent: 75,
        networkType: PolicyNetworkType.IN_NETWORK,
      });
      this.selectedAddOnIds = new Set();
    }
  }

  submitCreatePolicy(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    const value = this.createForm.getRawValue();
    const modules = this.buildCreateModules();
    if (!modules) {
      this.createErrorMessage = 'Basic cover and a valid cap are required. Add-on caps cannot exceed Basic.';
      return;
    }
    this.creatingPolicy = true;
    this.createErrorMessage = '';

    this.api.createPolicy({
      employerId: value.employerId!,
      policyNumber: value.policyNumber!.trim(),
      policyName: value.policyName!.trim(),
      effectiveDate: value.effectiveDate || undefined,
      expiryDate: value.expiryDate || undefined,
      status: value.status || 'ACTIVE',
      insuranceCompanyId: value.insuranceCompanyId || undefined,
      coverageLimitModel: CoverageLimitModel.PER_BENEFIT,
      maxPrincipalAge: value.maxPrincipalAge ?? undefined,
      memberSharePercent: value.memberSharePercent ?? undefined,
      creditCutoffPercent: value.creditCutoffPercent ?? undefined,
      networkType: value.networkType || PolicyNetworkType.IN_NETWORK,
      modules,
    }).subscribe({
      next: () => {
        this.creatingPolicy = false;
        this.showCreateForm = false;
        this.loadPolicies();
      },
      error: (err) => {
        this.createErrorMessage = err.userMessage ?? 'Failed to create policy.';
        this.creatingPolicy = false;
      },
    });
  }

  reload(): void {
    this.loadPolicies();
  }

  private buildCreateModules(): { benefitId: string; annualLimit: number }[] | null {
    const modules: { benefitId: string; annualLimit: number }[] = [];
    let basicLimit = 0;
    for (const benefit of this.coreBenefits()) {
      const limit = Number(this.moduleLimits[benefit.id] ?? 0);
      if (!limit || limit < 0) {
        return null;
      }
      basicLimit += limit;
      modules.push({ benefitId: benefit.id, annualLimit: limit });
    }
    if (modules.length === 0) {
      return null;
    }
    for (const benefit of this.addOnBenefits()) {
      if (!this.selectedAddOnIds.has(benefit.id)) continue;
      const limit = Number(this.moduleLimits[benefit.id] ?? 0);
      if (!limit || limit < 0 || limit > basicLimit) {
        return null;
      }
      modules.push({ benefitId: benefit.id, annualLimit: limit });
    }
    return modules;
  }

  private loadPolicies(): void {
    this.loading = true;
    this.errorMessage = '';
    this.api.listPolicies({
      insuranceCompanyId: this.insuranceCompanyId,
      status: this.statusFilter || undefined,
      search: this.appliedSearch || undefined,
      effectiveFrom: this.effectiveFrom || undefined,
      effectiveTo: this.effectiveTo || undefined,
    }).subscribe({
      next: (policies) => {
        this.policies = policies;
        this.loading = false;
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to load policies.';
        this.loading = false;
      },
    });
  }
}
