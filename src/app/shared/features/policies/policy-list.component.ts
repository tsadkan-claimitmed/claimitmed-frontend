import { Component, Input, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { PolicyApiService } from '../../../core/services/policy-api.service';
import { DebouncedSearchService } from '../../../core/services/debounced-search.service';
import { PolicyListItem } from '../../../core/models';
import { LoadingSpinnerComponent } from '../../components/loading-spinner/loading-spinner.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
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
    RouterModule,
    DatePipe,
    LoadingSpinnerComponent,
    EmptyStateComponent,
  ],
  templateUrl: './policy-list.component.html',
  styleUrl: './policy-list.component.scss',
})
export class PolicyListComponent implements OnInit, OnDestroy {
  private readonly api = inject(PolicyApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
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

  ngOnInit(): void {
    const resolvedPortal = this.portal ?? policyPortalFromUserType(this.auth.currentUser?.userType);
    this.portalConfig = getPolicyPortalConfig(resolvedPortal, {
      insurerId: this.insuranceCompanyId,
    });
    this.loadPolicies();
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

  openCreate(): void {
    void this.router.navigate([this.portalConfig.policyCreatePath], {
      queryParams: this.insuranceCompanyId ? { insurerId: this.insuranceCompanyId } : undefined,
    });
  }

  openPolicyEdit(event: Event, policy: PolicyListItem): void {
    event.stopPropagation();
    void this.router.navigate([this.portalConfig.policyEditPath(policy.id)], {
      queryParams: this.insuranceCompanyId ? { insurerId: this.insuranceCompanyId } : undefined,
    });
  }

  formatEnumLabel(value: string): string {
    return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  reload(): void {
    this.loadPolicies();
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
