import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { ConfigService } from '../../../core/services/config.service';
import { Insurer, InsurerBankAccount, InsurerNetworkLink, Provider, ProviderServiceFeeRow } from '../../../core/models';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { AdminAgreedPricesComponent } from './admin-agreed-prices.component';

@Component({
  selector: 'app-admin-insurer-detail',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    LoadingSpinnerComponent,
    EmptyStateComponent,
    IconComponent,
    AdminAgreedPricesComponent,
  ],
  templateUrl: './admin-insurer-detail.component.html',
  styleUrl: './admin-insurer-detail.component.scss',
})
export class AdminInsurerDetailComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminApiService);
  private readonly config = inject(ConfigService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  insurer: Insurer | null = null;
  bankAccounts: InsurerBankAccount[] = [];
  networkLinks: InsurerNetworkLink[] = [];
  fees: ProviderServiceFeeRow[] = [];
  allProviders: Provider[] = [];
  loading = true;
  saving = false;
  uploadingLogo = false;
  linkingNetwork = false;
  errorMessage = '';
  successMessage = '';
  editing = false;
  showAddProviders = false;
  providerSearch = '';
  selectedProviderIds = new Set<string>();
  submitted = false;
  workspace: 'network' | 'prices' | null = null;
  networkListQuery = '';
  networkTypeFilter = '';
  networkPage = 1;
  readonly networkPageSize = 10;

  readonly form = this.fb.group({
    companyCode: [{ value: '', disabled: true }],
    name: ['', [Validators.required, Validators.minLength(2)]],
    streetAddress: [''],
    city: [''],
    state: [''],
    contactEmail: ['', [Validators.email]],
    contactPhone: ['', [Validators.pattern(/^$|^\+?[0-9\s-]{7,20}$/)]],
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const insurerId = params.get('insurerId');
      if (!insurerId) {
        this.loading = false;
        this.errorMessage = 'Insurer is missing.';
        return;
      }
      if (this.insurer?.id !== insurerId) {
        this.load(insurerId);
      }
    });
    this.route.data.subscribe((data) => {
      this.editing = data['formMode'] === 'edit';
      if (this.insurer) this.patchForm(this.insurer);
    });
  }

  ngOnDestroy(): void {
    return;
  }

  get filteredNetworkLinks(): InsurerNetworkLink[] {
    const query = this.networkListQuery.trim().toLowerCase();
    return this.networkLinks.filter((link) => {
      if (this.networkTypeFilter && link.providerType !== this.networkTypeFilter) return false;
      if (!query) return true;
      return [link.providerName, link.providerCode, link.providerType]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }

  get networkTotalPages(): number {
    return Math.max(1, Math.ceil(this.filteredNetworkLinks.length / this.networkPageSize));
  }

  get pagedNetworkLinks(): InsurerNetworkLink[] {
    const start = (this.networkPage - 1) * this.networkPageSize;
    return this.filteredNetworkLinks.slice(start, start + this.networkPageSize);
  }

  get networkTypeOptions(): string[] {
    return [...new Set(this.networkLinks.map((link) => link.providerType).filter(Boolean) as string[])].sort();
  }

  get availableProviders(): Provider[] {
    const linkedIds = new Set(this.networkLinks.map((link) => link.providerId));
    const query = this.providerSearch.trim().toLowerCase();
    return this.allProviders.filter((provider) => {
      if (linkedIds.has(provider.id)) return false;
      if (provider.status && provider.status !== 'ACTIVE') return false;
      if (!query) return true;
      return [provider.providerCode, provider.name, provider.providerType]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }

  invalid(controlName: string): boolean {
    const control = this.form.get(controlName);
    return !!control && control.invalid && (control.touched || this.submitted);
  }

  logoUrl(): string | null {
    return this.config.resolveAssetUrl(this.insurer?.logoUrl);
  }

  startEdit(): void {
    if (!this.insurer) return;
    void this.router.navigate(['/portal/admin/insurers', this.insurer.id, 'edit']);
  }

  cancelEdit(): void {
    if (!this.insurer) return;
    this.submitted = false;
    this.patchForm(this.insurer);
    void this.router.navigate(['/portal/admin/insurers', this.insurer.id]);
  }

  save(): void {
    if (!this.insurer || !this.editing) return;
    this.submitted = true;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving = true;
    this.errorMessage = '';
    const value = this.form.getRawValue();
    this.api.updateInsurer(this.insurer.id, {
      name: value.name ?? undefined,
      streetAddress: value.streetAddress || undefined,
      city: value.city || undefined,
      state: value.state || undefined,
      contactEmail: value.contactEmail || undefined,
      contactPhone: value.contactPhone || undefined,
    }).subscribe({
      next: (updated) => {
        this.saving = false;
        this.insurer = updated;
        this.successMessage = 'Insurer details saved.';
        void this.router.navigate(['/portal/admin/insurers', updated.id]);
      },
      error: (err) => {
        this.saving = false;
        this.errorMessage = err.userMessage ?? 'Failed to update insurer.';
      },
    });
  }

  toggleStatus(): void {
    if (!this.insurer) return;
    const action = this.insurer.status === 'ACTIVE'
      ? this.api.deactivateInsurer(this.insurer.id)
      : this.api.activateInsurer(this.insurer.id);
    action.subscribe({
      next: (updated) => { this.insurer = updated; },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to update status.'; },
    });
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !this.insurer) return;
    this.uploadingLogo = true;
    this.api.uploadInsurerLogo(this.insurer.id, file).subscribe({
      next: (updated) => {
        this.uploadingLogo = false;
        this.insurer = updated;
        input.value = '';
      },
      error: (err) => {
        this.uploadingLogo = false;
        this.errorMessage = err.userMessage ?? 'Failed to upload logo.';
        input.value = '';
      },
    });
  }

  maskedAccount(account: InsurerBankAccount): string {
    if (account.accountNumberMasked) return account.accountNumberMasked;
    const digits = (account.accountNumber ?? '').replace(/\s+/g, '');
    if (digits.length <= 4) return '••••';
    return `•••• ${digits.slice(-4)}`;
  }

  openNetworkWorkspace(): void {
    this.workspace = 'network';
    this.networkListQuery = '';
    this.networkTypeFilter = '';
    this.networkPage = 1;
    this.showAddProviders = false;
    this.ensureProvidersLoaded();
  }

  openPricesWorkspace(): void {
    this.workspace = 'prices';
  }

  closeWorkspace(): void {
    this.workspace = null;
    this.showAddProviders = false;
    if (this.insurer) {
      this.loadNetwork(this.insurer.id);
      this.loadExtras(this.insurer.id);
    }
  }

  resetNetworkPage(): void {
    this.networkPage = 1;
  }

  goToNetworkPage(page: number): void {
    if (page < 1 || page > this.networkTotalPages) return;
    this.networkPage = page;
  }

  providerTypeIcon(type: string | null | undefined): string {
    const code = (type ?? '').toUpperCase();
    if (code.includes('PHARM')) return 'pill';
    if (code.includes('LAB')) return 'activity';
    return 'hospital';
  }

  toggleAddProviders(): void {
    this.showAddProviders = !this.showAddProviders;
    this.providerSearch = '';
    this.selectedProviderIds.clear();
    if (this.showAddProviders) this.ensureProvidersLoaded();
  }

  isProviderSelected(providerId: string): boolean {
    return this.selectedProviderIds.has(providerId);
  }

  toggleProviderSelection(providerId: string): void {
    const next = new Set(this.selectedProviderIds);
    if (next.has(providerId)) next.delete(providerId);
    else next.add(providerId);
    this.selectedProviderIds = next;
  }

  linkSelectedProviders(): void {
    if (!this.insurer) return;
    const providerIds = [...this.selectedProviderIds];
    if (providerIds.length === 0) {
      this.errorMessage = 'Select at least one provider to add to the network.';
      return;
    }
    this.linkingNetwork = true;
    this.errorMessage = '';
    const insurerId = this.insurer.id;
    forkJoin(providerIds.map((providerId) => this.api.linkProviderToNetwork(insurerId, providerId))).subscribe({
      next: () => {
        this.linkingNetwork = false;
        this.showAddProviders = false;
        this.selectedProviderIds.clear();
        this.loadNetwork(insurerId);
      },
      error: (err) => {
        this.linkingNetwork = false;
        this.errorMessage = err.userMessage ?? 'Failed to link providers.';
        this.loadNetwork(insurerId);
      },
    });
  }

  toggleNetworkStatus(link: InsurerNetworkLink): void {
    if (!this.insurer) return;
    const insurerId = this.insurer.id;
    const action = link.status === 'ACTIVE'
      ? this.api.deactivateNetworkProvider(insurerId, link.providerId)
      : this.api.activateNetworkProvider(insurerId, link.providerId);
    action.subscribe({
      next: (updated) => {
        this.networkLinks = this.networkLinks.map((row) => (row.id === updated.id ? updated : row));
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to update network provider.';
      },
    });
  }

  formatEnum(value: string | null | undefined): string {
    if (!value) return '—';
    return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  addAgreedPrice(): void {
    this.openPricesWorkspace();
  }

  private load(insurerId: string): void {
    this.loading = true;
    this.api.getInsurer(insurerId).subscribe({
      next: (insurer) => {
        this.insurer = insurer;
        this.patchForm(insurer);
        this.loading = false;
        this.loadExtras(insurer.id);
        this.loadNetwork(insurer.id);
        this.ensureProvidersLoaded();
      },
      error: () => {
        this.loading = false;
        this.errorMessage = 'Unable to load this insurer.';
      },
    });
  }

  private patchForm(insurer: Insurer): void {
    this.form.patchValue({
      companyCode: insurer.companyCode,
      name: insurer.name,
      streetAddress: insurer.streetAddress ?? '',
      city: insurer.city ?? '',
      state: insurer.state ?? '',
      contactEmail: insurer.contactEmail ?? '',
      contactPhone: insurer.contactPhone ?? '',
    });
    if (this.editing) this.form.enable({ emitEvent: false });
    else this.form.disable({ emitEvent: false });
    this.form.controls.companyCode.disable({ emitEvent: false });
  }

  private loadExtras(insurerId: string): void {
    this.api.getInsurerBankAccounts(insurerId).subscribe({
      next: (accounts) => { this.bankAccounts = accounts; },
      error: () => { this.bankAccounts = []; },
    });
    this.api.getInsurerProviderFees(insurerId).subscribe({
      next: (fees) => { this.fees = fees; },
      error: () => { this.fees = []; },
    });
  }

  private loadNetwork(insuranceCompanyId: string): void {
    this.api.getInsurerNetwork(insuranceCompanyId).subscribe({
      next: (links) => {
        this.networkLinks = links;
        if (this.networkPage > this.networkTotalPages) {
          this.networkPage = this.networkTotalPages;
        }
      },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to load in-network providers.'; },
    });
  }

  private ensureProvidersLoaded(): void {
    if (this.allProviders.length > 0) return;
    this.api.getProviders().subscribe({
      next: (providers) => { this.allProviders = providers; },
    });
  }
}
