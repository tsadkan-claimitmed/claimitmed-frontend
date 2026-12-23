import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { Component, Input, OnChanges, OnInit, SimpleChanges, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { AdminApiService } from '../../../core/services/admin-api.service';
import { Insurer, InsurerNetworkLink, Provider, ProviderServiceFeeRow } from '../../../core/models';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ServiceSearchSelectComponent } from '../../../shared/components/service-search-select/service-search-select.component';
import { OptionSearchSelectComponent, SearchSelectOption } from '../../../shared/components/option-search-select/option-search-select.component';

@Component({
  selector: 'app-admin-agreed-prices',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    CurrencyPipe,
    DatePipe,
    LoadingSpinnerComponent,
    EmptyStateComponent,
    ServiceSearchSelectComponent,
    OptionSearchSelectComponent,
  ],
  templateUrl: './admin-agreed-prices.component.html',
  styleUrl: './admin-agreed-prices.component.scss',
})
export class AdminAgreedPricesComponent implements OnInit, OnChanges {
  private readonly api = inject(AdminApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);

  @Input() insurerId: string | null = null;
  @Input() embedded = false;

  insurer: Insurer | null = null;
  fees: ProviderServiceFeeRow[] = [];
  network: InsurerNetworkLink[] = [];
  allProviders: Provider[] = [];
  loading = true;
  saving = false;
  errorMessage = '';
  searchQuery = '';
  filterProviderId = '';
  page = 1;
  readonly pageSize = 10;
  editorOpen: 'create' | 'edit' | null = null;
  editingFee: ProviderServiceFeeRow | null = null;
  submitted = false;

  readonly form = this.fb.group({
    providerId: ['', Validators.required],
    medicalServiceId: ['', Validators.required],
    agreedRate: ['', [Validators.required, Validators.min(0)]],
    effectiveDate: ['', Validators.required],
  });

  ngOnInit(): void {
    this.bootstrap(this.resolveInsurerId());
    this.api.getProviders().subscribe({
      next: (providers) => { this.allProviders = providers; },
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['insurerId'] && !changes['insurerId'].firstChange) {
      this.bootstrap(this.resolveInsurerId());
    }
  }

  private resolveInsurerId(): string | null {
    return this.insurerId || this.route.snapshot.paramMap.get('insurerId');
  }

  private bootstrap(insurerId: string | null): void {
    if (!insurerId) {
      this.loading = false;
      this.errorMessage = 'Insurer is missing.';
      return;
    }
    this.api.getInsurer(insurerId).subscribe({
      next: (insurer) => {
        this.insurer = insurer;
        this.reload(() => {
          if (!this.embedded && this.route.snapshot.queryParamMap.get('add') === '1') {
            this.openCreate();
          }
        });
      },
      error: () => {
        this.loading = false;
        this.errorMessage = 'Unable to load this insurer.';
      },
    });
  }

  get providerOptions(): SearchSelectOption[] {
    const nameById = new Map(
      this.allProviders.map((provider) => [provider.id, provider.name || provider.providerCode]),
    );
    const fromNetwork = this.network
      .filter((link) => link.status !== 'INACTIVE')
      .map((link) => ({
        id: link.providerId,
        label: link.providerName || nameById.get(link.providerId) || link.providerCode,
        hint: link.providerCode,
      }));
    if (fromNetwork.length) {
      return fromNetwork.sort((a, b) => a.label.localeCompare(b.label));
    }
    return this.allProviders
      .filter((provider) => !provider.status || provider.status === 'ACTIVE')
      .map((provider) => ({
        id: provider.id,
        label: provider.name || provider.providerCode,
        hint: provider.providerCode,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  get filteredFees(): ProviderServiceFeeRow[] {
    const query = this.searchQuery.trim().toLowerCase();
    return this.fees.filter((fee) => {
      if (this.filterProviderId && fee.providerId !== this.filterProviderId) return false;
      if (!query) return true;
      return [fee.serviceName, fee.serviceCode, fee.providerName, fee.providerCode]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredFees.length / this.pageSize));
  }

  get pagedFees(): ProviderServiceFeeRow[] {
    const start = (this.page - 1) * this.pageSize;
    return this.filteredFees.slice(start, start + this.pageSize);
  }

  invalid(controlName: string): boolean {
    const control = this.form.get(controlName);
    return !!control && control.invalid && (control.touched || this.submitted);
  }

  onSearchChange(value: string): void {
    this.searchQuery = value;
    this.page = 1;
  }

  onProviderFilterChange(value: string): void {
    this.filterProviderId = value;
    this.page = 1;
  }

  openCreate(): void {
    this.editingFee = null;
    this.submitted = false;
    this.errorMessage = '';
    this.form.reset({
      providerId: this.filterProviderId || '',
      medicalServiceId: '',
      agreedRate: '',
      effectiveDate: new Date().toISOString().slice(0, 10),
    });
    this.form.controls.providerId.enable();
    this.form.controls.medicalServiceId.enable();
    this.editorOpen = 'create';
  }

  openEdit(fee: ProviderServiceFeeRow): void {
    this.editingFee = fee;
    this.submitted = false;
    this.errorMessage = '';
    this.form.reset({
      providerId: fee.providerId,
      medicalServiceId: fee.medicalServiceId,
      agreedRate: String(fee.agreedRate),
      effectiveDate: fee.effectiveDate ? String(fee.effectiveDate).slice(0, 10) : '',
    });
    this.form.controls.providerId.disable();
    this.form.controls.medicalServiceId.disable();
    this.editorOpen = 'edit';
  }

  closeEditor(): void {
    this.editorOpen = null;
    this.editingFee = null;
    this.submitted = false;
  }

  save(): void {
    if (!this.insurer || this.saving) return;
    this.submitted = true;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.errorMessage = 'Complete the required fields before saving.';
      return;
    }
    const value = this.form.getRawValue();
    const agreedRate = Number(value.agreedRate);
    if (!Number.isFinite(agreedRate) || agreedRate < 0) {
      this.errorMessage = 'Enter a valid agreed price of 0 or more.';
      return;
    }
    this.saving = true;
    this.errorMessage = '';
    if (this.editorOpen === 'edit' && this.editingFee) {
      this.api.updateProviderServiceFee(this.editingFee.id, {
        agreedRate,
        effectiveDate: value.effectiveDate || undefined,
      }).subscribe({
        next: () => {
          this.saving = false;
          this.closeEditor();
          this.reload();
        },
        error: (err) => {
          this.saving = false;
          this.errorMessage = err.userMessage ?? 'Unable to update this price.';
        },
      });
      return;
    }
    this.api.createProviderServiceFee({
      insuranceCompanyId: this.insurer.id,
      providerId: value.providerId as string,
      medicalServiceId: value.medicalServiceId as string,
      agreedRate,
      effectiveDate: value.effectiveDate || undefined,
    }).subscribe({
      next: () => {
        this.saving = false;
        this.closeEditor();
        this.reload();
      },
      error: (err) => {
        this.saving = false;
        this.errorMessage = err.userMessage ?? 'Unable to save this price.';
      },
    });
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.page = page;
  }

  private reload(then?: () => void): void {
    if (!this.insurer) return;
    this.loading = true;
    this.api.getInsurerProviderFees(this.insurer.id).subscribe({
      next: (fees) => {
        this.fees = fees;
        this.loading = false;
        if (this.page > this.totalPages) this.page = this.totalPages;
        then?.();
      },
      error: () => {
        this.fees = [];
        this.loading = false;
        this.errorMessage = 'Unable to load agreed prices.';
        then?.();
      },
    });
    this.api.getInsurerNetwork(this.insurer.id).subscribe({
      next: (network) => { this.network = network; },
    });
  }
}
