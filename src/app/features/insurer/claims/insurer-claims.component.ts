import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { InsurerApiService } from '../../../core/services/insurer-api.service';
import { AuthService } from '../../../core/services/auth.service';
import { DebouncedSearchService } from '../../../core/services/debounced-search.service';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { DualRangeSliderComponent } from '../../../shared/components/dual-range-slider/dual-range-slider.component';
import { OptionSearchSelectComponent, SearchSelectOption } from '../../../shared/components/option-search-select/option-search-select.component';
import { Claim, ClaimBatchPayPreview, Insurer, Provider } from '../../../core/models';
import { ClaimStatus, PaymentResponsibility, UserType } from '../../../core/models/enums';
import { claimTypeLabel } from '../../../shared/utils/claim-type-label';

interface ClaimStatusTab {
  status: ClaimStatus;
  label: string;
}

type SortableClaimField = 'claimNumber' | 'requestedAmount' | 'createdAt' | 'submittedAt';
type SortDirection = 'asc' | 'desc';

@Component({
  selector: 'app-insurer-claims',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    CurrencyPipe,
    DatePipe,
    StatusBadgeComponent,
    LoadingSpinnerComponent,
    EmptyStateComponent,
    DualRangeSliderComponent,
    OptionSearchSelectComponent,
  ],
  templateUrl: './insurer-claims.component.html',
  styleUrl: './insurer-claims.component.scss',
})
export class InsurerClaimsComponent implements OnInit, OnDestroy {
  private readonly api = inject(InsurerApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly debouncedSearch = inject(DebouncedSearchService);

  readonly showInsurerFilter = this.route.snapshot.data['showInsurerFilter'] === true;
  readonly claimsBasePath = this.route.snapshot.data['claimsBasePath'] ?? '/portal/insurer/claims';
  readonly pageTitle = this.route.snapshot.data['pageTitle'] ?? 'Claims';
  readonly pageSubtitle = this.route.snapshot.data['pageSubtitle']
    ?? 'Review, approve, reject, or request information on submitted claims';
  private searchHandler = this.debouncedSearch.createDebouncedHandler((query) => {
    this.searchQuery = query;
    this.page = 1;
    this.loadClaims();
  });
  private amountRangeHandler = this.debouncedSearch.createDebouncedHandler(() => {
    this.page = 1;
    this.loadClaims();
  });

  readonly statusTabs: ClaimStatusTab[] = this.buildStatusTabs();
  readonly canBatchPay = this.isPayerRole();

  readonly ClaimStatus = ClaimStatus;
  readonly PaymentResponsibility = PaymentResponsibility;

  readonly paymentTypeOptions: { value: string; label: string }[] = [
    { value: '', label: 'All types' },
    { value: PaymentResponsibility.INSURANCE_PAYS_PROVIDER, label: 'PROVIDER' },
    { value: PaymentResponsibility.MEMBER_PAID_CASH, label: 'MEMBER' },
  ];

  claims: Claim[] = [];
  insurers: Insurer[] = [];
  providers: Provider[] = [];
  batchPayProviders: { id: string; name: string }[] = [];
  filterInsuranceCompanyId = '';
  filterProviderId = '';
  selectedClaimIds = new Set<string>();
  batchPreview: ClaimBatchPayPreview | null = null;
  batchPaying = false;
  loading = true;
  activeStatus = this.statusTabs[0]?.status ?? ClaimStatus.UNDER_REVIEW;
  searchQuery = '';
  filterDateFrom = '';
  filterDateTo = '';
  filterPaymentType = '';
  amountFilterEnabled = false;
  amountBoundsMin = 0;
  amountBoundsMax = 100000;
  amountSelectedMin = 0;
  amountSelectedMax = 100000;
  amountBoundsLoading = false;
  page = 1;
  limit = 10;
  total = 0;
  totalPages = 1;
  sortColumn: SortableClaimField = 'submittedAt';
  sortDirection: SortDirection = 'desc';

  ngOnInit(): void {
    if (this.showInsurerFilter) {
      this.filterInsuranceCompanyId = this.route.snapshot.queryParamMap.get('insuranceCompanyId') ?? '';
      this.api.getInsurers().subscribe({
        next: (insurers) => {
          this.insurers = insurers;
        },
      });
      this.route.queryParamMap.subscribe((params) => {
        const insuranceCompanyId = params.get('insuranceCompanyId') ?? '';
        if (insuranceCompanyId === this.filterInsuranceCompanyId) {
          return;
        }
        this.filterInsuranceCompanyId = insuranceCompanyId;
        this.page = 1;
        this.loadClaims();
        this.loadBatchPayProviders();
      });
    }
    this.api.getProviders().subscribe({
      next: (providers) => { this.providers = providers; },
    });
    this.loadClaims();
    this.loadBatchPayProviders();
  }

  ngOnDestroy(): void {
    this.searchHandler.destroy();
    this.amountRangeHandler.destroy();
  }

  get amountFilterStep(): number {
    const span = this.amountBoundsMax - this.amountBoundsMin;
    if (span <= 1000) return 10;
    if (span <= 10000) return 100;
    return 500;
  }

  get isAmountFilterActive(): boolean {
    return this.amountFilterEnabled &&
      (this.amountSelectedMin > this.amountBoundsMin || this.amountSelectedMax < this.amountBoundsMax);
  }

  get showingFrom(): number {
    if (this.total === 0) return 0;
    return (this.page - 1) * this.limit + 1;
  }

  get showingTo(): number {
    return Math.min(this.page * this.limit, this.total);
  }

  selectTab(status: ClaimStatus): void {
    if (this.activeStatus === status) return;
    this.activeStatus = status;
    this.page = 1;
    if (this.amountFilterEnabled) {
      this.initializeAmountFilter(true);
      return;
    }
    this.loadClaims();
    this.loadBatchPayProviders();
  }

  onSearchInput(value: string): void {
    this.searchQuery = value;
    this.searchHandler.update(value);
  }

  get insurerFilterOptions(): SearchSelectOption[] {
    return this.insurers.map((insurer) => ({
      id: insurer.id,
      label: insurer.name,
      hint: insurer.companyCode,
    }));
  }

  get providerFilterOptions(): SearchSelectOption[] {
    return this.providers.map((provider) => ({
      id: provider.id,
      label: provider.name || provider.providerCode,
      hint: provider.providerCode,
    }));
  }

  onInsuranceCompanyChange(value: string | null): void {
    this.filterInsuranceCompanyId = value ?? '';
    this.page = 1;
    if (this.showInsurerFilter) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { insuranceCompanyId: value || null },
        queryParamsHandling: 'merge',
      });
    }
    if (this.amountFilterEnabled) {
      this.initializeAmountFilter(true);
      return;
    }
    this.loadClaims();
    this.loadBatchPayProviders();
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.filterDateFrom = '';
    this.filterDateTo = '';
    this.filterPaymentType = '';
    this.filterInsuranceCompanyId = '';
    this.filterProviderId = '';
    this.amountFilterEnabled = false;
    this.page = 1;
    if (this.showInsurerFilter) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { insuranceCompanyId: null },
        queryParamsHandling: 'merge',
      });
    }
    this.loadClaims();
    this.loadBatchPayProviders();
  }

  onAmountFilterToggle(enabled: boolean): void {
    this.amountFilterEnabled = enabled;
    if (!enabled) {
      this.page = 1;
      this.loadClaims();
      return;
    }
    this.initializeAmountFilter(true);
  }

  onAmountRangeChange(range: { low: number; high: number }): void {
    this.amountSelectedMin = range.low;
    this.amountSelectedMax = range.high;
    if (!this.amountFilterEnabled) return;
    this.amountRangeHandler.update(`${range.low}:${range.high}`);
  }

  onPaymentTypeChange(value: string): void {
    this.filterPaymentType = value;
    this.page = 1;
    this.loadClaims();
  }

  paymentTypeLabel(claim: Claim): string {
    return claimTypeLabel(claim);
  }

  onDateFromChange(value: string): void {
    this.filterDateFrom = value;
    if (this.filterDateTo && value && value > this.filterDateTo) {
      this.filterDateTo = value;
    }
    this.page = 1;
    this.loadClaims();
  }

  onDateToChange(value: string): void {
    this.filterDateTo = value;
    if (this.filterDateFrom && value && value < this.filterDateFrom) {
      this.filterDateFrom = value;
    }
    this.page = 1;
    this.loadClaims();
  }

  clearDateRange(): void {
    this.filterDateFrom = '';
    this.filterDateTo = '';
    this.page = 1;
    this.loadClaims();
  }

  hasDateFilter(): boolean {
    return Boolean(this.filterDateFrom || this.filterDateTo);
  }

  hasActiveFilters(): boolean {
    return Boolean(
      this.searchQuery.trim() ||
      this.filterDateFrom ||
      this.filterDateTo ||
      this.filterPaymentType ||
      this.filterInsuranceCompanyId ||
      this.filterProviderId ||
      this.amountFilterEnabled,
    );
  }

  goToPage(nextPage: number): void {
    if (nextPage < 1 || nextPage > this.totalPages || nextPage === this.page) return;
    this.page = nextPage;
    this.loadClaims();
  }

  toggleSort(column: SortableClaimField): void {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = column === 'requestedAmount' ? 'desc' : 'asc';
    }
    this.page = 1;
    this.loadClaims();
  }

  sortIndicator(column: SortableClaimField): string {
    if (this.sortColumn !== column) return '';
    return this.sortDirection === 'asc' ? ' ▲' : ' ▼';
  }

  openClaim(claim: Claim): void {
    void this.router.navigate([this.claimsBasePath, claim.id]);
  }

  fraudScoreClass(claim: Claim): string {
    const score = claim.fraudScore;
    if (score == null) return 'fraud-unknown';
    if (score > 50 || claim.fraudResult === 'HIGH_RISK') return 'fraud-high';
    if (score > 25 || claim.fraudResult === 'MEDIUM_RISK') return 'fraud-medium';
    return 'fraud-low';
  }

  fraudScoreLabel(claim: Claim): string {
    if (claim.fraudScore == null) return '—';
    const result = claim.fraudResult ? ` (${claim.fraudResult.replaceAll('_', ' ')})` : '';
    return `${claim.fraudScore}${result}`;
  }

  loadClaims(): void {
    this.loading = true;
    const sortPrefix = this.sortDirection === 'desc' ? '-' : '';
    this.api.getClaims({
      status: this.activeStatus,
      page: this.page,
      limit: this.limit,
      search: this.searchQuery,
      dateFrom: this.filterDateFrom || undefined,
      dateTo: this.filterDateTo || undefined,
      paymentResponsibility: this.filterPaymentType || undefined,
      minAmount: this.amountFilterEnabled ? this.amountSelectedMin : undefined,
      maxAmount: this.amountFilterEnabled ? this.amountSelectedMax : undefined,
      sort: `${sortPrefix}${this.sortColumn}`,
      insuranceCompanyId: this.filterInsuranceCompanyId || undefined,
      providerId: this.filterProviderId || undefined,
    }).subscribe({
      next: (res) => {
        this.claims = res.data;
        this.total = res.meta.total;
        this.totalPages = res.meta.totalPages;
        this.page = res.meta.page;
        this.limit = res.meta.limit;
        this.loading = false;
        this.selectedClaimIds.clear();
      },
      error: () => {
        this.loading = false;
      },
    });
  }

  emptyTitle(): string {
    if (this.hasActiveFilters()) return 'No matching claims';
    return `No ${this.activeTabLabel().toLowerCase()} claims`;
  }

  emptyMessage(): string {
    if (this.isAmountFilterActive && (this.filterPaymentType || this.hasDateFilter() || this.searchQuery.trim())) {
      return 'Try different filters or clear them to see more claims.';
    }
    if (this.isAmountFilterActive) {
      return 'No claims fall within this amount range for the selected status.';
    }
    if (this.filterPaymentType && (this.hasDateFilter() || this.searchQuery.trim())) {
      return 'Try different filters or clear them to see more claims.';
    }
    if (this.filterPaymentType) {
      return 'No claims match this payment type for the selected status.';
    }
    if (this.hasDateFilter() && this.searchQuery.trim()) {
      return 'Try a different date range or claim number.';
    }
    if (this.hasDateFilter()) return 'No claims found for this date range. Try different dates or clear the filter.';
    if (this.searchQuery.trim()) return 'Try a different claim number search.';
    return `Claims with ${this.activeTabLabel().toLowerCase()} status will appear here.`;
  }

  private activeTabLabel(): string {
    return this.statusTabs.find((tab) => tab.status === this.activeStatus)?.label ?? 'matching';
  }

  private initializeAmountFilter(reload: boolean): void {
    this.amountBoundsLoading = true;
    this.api.getClaimAmountBounds(this.activeStatus, this.filterInsuranceCompanyId || undefined).subscribe({
      next: (bounds) => {
        this.amountBoundsMin = bounds.min;
        this.amountBoundsMax = Math.max(bounds.max, bounds.min + this.amountFilterStep);
        this.amountSelectedMin = bounds.min;
        this.amountSelectedMax = bounds.max;
        this.amountBoundsLoading = false;
        if (reload) {
          this.page = 1;
          this.loadClaims();
        }
      },
      error: () => {
        this.amountBoundsMin = 0;
        this.amountBoundsMax = 100000;
        this.amountSelectedMin = 0;
        this.amountSelectedMax = 100000;
        this.amountBoundsLoading = false;
        if (reload) {
          this.page = 1;
          this.loadClaims();
        }
      },
    });
  }

  get providerOptions(): { id: string; name: string }[] {
    return this.batchPayProviders;
  }

  get showBatchPay(): boolean {
    return this.canBatchPay && this.activeStatus === ClaimStatus.APPROVED;
  }

  onProviderFilterChange(value: string | null): void {
    this.filterProviderId = value ?? '';
    this.selectedClaimIds.clear();
    this.page = 1;
    this.loadClaims();
  }

  toggleClaim(id: string, checked: boolean): void {
    if (checked) this.selectedClaimIds.add(id);
    else this.selectedClaimIds.delete(id);
  }

  toggleAllVisible(checked: boolean): void {
    for (const claim of this.claims) {
      if (checked) this.selectedClaimIds.add(claim.id);
      else this.selectedClaimIds.delete(claim.id);
    }
  }

  previewBatchPay(): void {
    if (!this.filterProviderId || this.selectedClaimIds.size === 0) return;
    this.api.batchPayPreview([...this.selectedClaimIds]).subscribe({
      next: (preview) => { this.batchPreview = preview; },
    });
  }

  closeBatchPreview(): void {
    this.batchPreview = null;
  }

  confirmBatchPay(): void {
    if (!this.batchPreview || this.batchPaying) return;
    this.batchPaying = true;
    this.api.batchPayClaims(this.batchPreview.claims.map((row) => row.id)).subscribe({
      next: () => {
        this.batchPaying = false;
        this.batchPreview = null;
        this.selectedClaimIds.clear();
        this.loadClaims();
        this.loadBatchPayProviders();
      },
      error: () => {
        this.batchPaying = false;
      },
    });
  }

  printBatchPreview(): void {
    const preview = this.batchPreview;
    if (!preview) return;
    const printedBy = preview.printedBy || this.auth.currentUser?.email || this.auth.currentUser?.phone || 'Insurer administrator';
    const account = preview.bankAccount;
    const accountLine = account
      ? `${account.bankName || 'Bank'} · ${account.accountNumber || account.accountNumberMasked || '—'} · ${account.accountHolderName || preview.providerName}`
      : 'No bank account on file';
    const rows = preview.claims
      .map((row) => `<tr><td>${this.escapeHtml(row.claimNumber)}</td><td>${this.escapeHtml(String(row.amount))} ETB</td></tr>`)
      .join('');
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Payment slip ${this.escapeHtml(preview.providerName)}</title>
  <style>
    @page { size: landscape; margin: 12mm; }
    body { font-family: "Georgia", "Times New Roman", serif; margin: 0; color: #1f2937; background: #fff; }
    .slip {
      width: 250mm;
      min-height: 148mm;
      margin: 0 auto;
      padding: 16mm 18mm;
      border: 1px dashed #94a3b8;
      border-radius: 8px;
      box-sizing: border-box;
      background: linear-gradient(#fff, #fff) padding-box, repeating-linear-gradient(-45deg, #f8fafc, #f8fafc 8px, #fff 8px, #fff 16px);
    }
    .kicker { letter-spacing: 0.18em; text-transform: uppercase; font-size: 11px; color: #0f766e; margin: 0 0 6px; }
    h1 { margin: 0 0 4px; font-size: 28px; }
    .meta { display: flex; justify-content: space-between; gap: 24px; margin: 18px 0; }
    .box { flex: 1; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin: 0 0 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { text-align: left; padding: 6px 0; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    th { color: #64748b; font-weight: 600; }
    .total { font-size: 22px; font-weight: 700; }
    .sign { display: flex; justify-content: space-between; margin-top: 28px; }
    .sign div { width: 42%; border-top: 1px solid #94a3b8; padding-top: 8px; font-size: 12px; }
  </style>
</head>
<body>
  <article class="slip">
    <p class="kicker">Claimitmed payment slip</p>
    <h1>Pay ${this.escapeHtml(preview.providerName)}</h1>
    <p>Manual batch payment for ${preview.claimCount} approved claim(s).</p>
    <div class="meta">
      <div class="box"><p class="label">Date</p><strong>${this.escapeHtml(this.formatPayslipDate(preview.paymentDate))}</strong></div>
      <div class="box"><p class="label">Amount</p><strong class="total">${this.escapeHtml(String(preview.totalAmount))} ETB</strong></div>
      <div class="box"><p class="label">Bank account</p><strong>${this.escapeHtml(accountLine)}</strong></div>
    </div>
    <table>
      <thead><tr><th>Claim</th><th>Amount</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="sign">
      <div>Printed by<br><strong>${this.escapeHtml(printedBy)}</strong></div>
      <div>Received by</div>
    </div>
  </article>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`;
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  private formatPayslipDate(value: string): string {
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  }

  private escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  private loadBatchPayProviders(): void {
    if (!this.canBatchPay) {
      this.batchPayProviders = [];
      return;
    }
    this.api.getBatchPayProviders(this.filterInsuranceCompanyId || undefined).subscribe({
      next: (providers) => {
        this.batchPayProviders = providers;
        if (
          this.showBatchPay &&
          this.filterProviderId &&
          !providers.some((provider) => provider.id === this.filterProviderId)
        ) {
          this.filterProviderId = '';
        }
      },
      error: () => {
        this.batchPayProviders = [];
      },
    });
  }

  private isPayerRole(): boolean {
    const role = this.auth.currentUser?.userType;
    return role === UserType.INSURER || role === UserType.ADMIN;
  }

  private buildStatusTabs(): ClaimStatusTab[] {
    const role = this.auth.currentUser?.userType;
    if (role === UserType.INSURER) {
      return [
        { status: ClaimStatus.APPROVED, label: 'Approved' },
        { status: ClaimStatus.PAID, label: 'Paid' },
        { status: ClaimStatus.UNDER_REVIEW, label: 'Need Review' },
        { status: ClaimStatus.REIMBURSEMENT_REVIEW, label: 'Reimbursement' },
        { status: ClaimStatus.NEED_INFO, label: 'Need Info' },
        { status: ClaimStatus.REJECTED, label: 'Rejected' },
      ];
    }
    if (role === UserType.CLAIM_OFFICER) {
      return [
        { status: ClaimStatus.RETURNED_TO_OFFICER, label: 'Returned' },
        { status: ClaimStatus.UNDER_REVIEW, label: 'Need Review' },
        { status: ClaimStatus.REIMBURSEMENT_REVIEW, label: 'Reimbursement' },
        { status: ClaimStatus.NEED_INFO, label: 'Need Info' },
        { status: ClaimStatus.REJECTED, label: 'Rejected' },
        { status: ClaimStatus.APPROVED, label: 'Approved' },
        { status: ClaimStatus.PAID, label: 'Paid' },
      ];
    }
    return [
      { status: ClaimStatus.UNDER_REVIEW, label: 'Need Review' },
      { status: ClaimStatus.RETURNED_TO_OFFICER, label: 'Returned' },
      { status: ClaimStatus.REIMBURSEMENT_REVIEW, label: 'Reimbursement' },
      { status: ClaimStatus.NEED_INFO, label: 'Need Info' },
      { status: ClaimStatus.REJECTED, label: 'Rejected' },
      { status: ClaimStatus.APPROVED, label: 'Approved' },
      { status: ClaimStatus.PAID, label: 'Paid' },
    ];
  }
}
