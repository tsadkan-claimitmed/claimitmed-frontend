import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ConfigService } from '../../../core/services/config.service';
import { ProviderApiService } from '../../../core/services/provider-api.service';
import { CareSettingType, CoveragePool, EligibilityCheck, EligibilityPolicyOption } from '../../../core/models';
import { TreatmentCasePurpose, TreatmentListTab } from '../../../core/models/enums';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { PhotoLightboxComponent } from '../../../shared/components/photo-lightbox/photo-lightbox.component';

type VisitStep = 'eligibility' | 'coverage';

@Component({
  selector: 'app-provider-visit',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, LoadingSpinnerComponent, PhotoLightboxComponent],
  templateUrl: './provider-visit.component.html',
  styleUrl: './provider-visit.component.scss',
})
export class ProviderVisitComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProviderApiService);
  private readonly config = inject(ConfigService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly isPreauthRequest = this.route.snapshot.data['purpose'] === TreatmentCasePurpose.PREAUTH;

  readonly visitSteps: { id: VisitStep; label: string }[] = [
    { id: 'eligibility', label: 'Eligibility' },
    { id: 'coverage', label: 'Coverage' },
  ];

  step: VisitStep = 'eligibility';
  maxStepIndex = 0;
  loading = false;
  errorMessage = '';
  openCheckinId: string | null = null;
  eligibility: EligibilityPolicyOption | null = null;
  policies: EligibilityPolicyOption[] = [];
  coverage: CoveragePool[] = [];
  careSettingTypes: CareSettingType[] = [];
  viewingPhotoUrl: string | null = null;

  eligibilityForm = this.fb.group({
    nationalId: ['', [Validators.required, Validators.minLength(5)]],
    careSettingTypeId: [''],
  });

  ngOnInit(): void {
    this.api.listCareSettingTypes().subscribe({
      next: (types) => {
        this.careSettingTypes = types.filter((type) => type.active).sort((a, b) => a.sortOrder - b.sortOrder);
        const outpatient = this.careSettingTypes.find((type) => type.code === 'OUTPATIENT');
        const preset = outpatient?.id ?? this.careSettingTypes[0]?.id ?? '';
        if (preset && !this.isPreauthRequest) {
          this.eligibilityForm.patchValue({ careSettingTypeId: preset });
        }
        if (!this.isPreauthRequest) {
          this.eligibilityForm.controls.careSettingTypeId.setValidators([Validators.required]);
          this.eligibilityForm.controls.careSettingTypeId.updateValueAndValidity();
        }
      },
    });
  }

  checkEligibility(): void {
    if (this.eligibilityForm.invalid) return;
    this.loading = true;
    this.errorMessage = '';
    this.openCheckinId = null;
    this.eligibility = null;
    this.policies = [];
    this.coverage = [];
    const nationalId = this.eligibilityForm.getRawValue().nationalId!.trim();
    const careSettingTypeId = this.isPreauthRequest
      ? undefined
      : this.eligibilityForm.getRawValue().careSettingTypeId!;
    this.api.checkEligibility(nationalId, careSettingTypeId).subscribe({
      next: (result: EligibilityCheck) => {
        this.policies = result.policies?.length ? result.policies : [result];
        if (this.policies.length === 1) {
          this.selectPolicy(this.policies[0]);
        }
        this.loading = false;
      },
      error: (err) => {
        this.eligibility = null;
        this.policies = [];
        this.errorMessage = err.userMessage ?? 'Member not found or not eligible.';
        this.loading = false;
      },
    });
  }

  selectPolicy(option: EligibilityPolicyOption): void {
    this.eligibility = option;
    this.coverage = this.filterCoverage(option.coverage ?? [], option);
    this.errorMessage = '';
  }

  canContinueVisit(): boolean {
    return !!this.eligibility?.eligible;
  }

  canReviewCoverage(): boolean {
    return !!this.eligibility;
  }

  continueToCoverage(): void {
    if (!this.canReviewCoverage()) return;
    this.step = 'coverage';
    this.maxStepIndex = 1;
  }

  continueVisit(): void {
    if (!this.eligibility || !this.canContinueVisit()) return;
    this.loading = true;
    this.errorMessage = '';
    this.openCheckinId = null;
    const careSettingTypeId = this.isPreauthRequest
      ? (this.eligibility.careSettingTypeId || this.eligibilityForm.getRawValue().careSettingTypeId || '')
      : (this.eligibilityForm.getRawValue().careSettingTypeId || '');
    if (!this.isPreauthRequest && !careSettingTypeId) {
      this.errorMessage = 'Select a care type before starting this visit.';
      this.loading = false;
      return;
    }
    if (
      !this.isPreauthRequest
      && this.eligibility.careSettingTypeId
      && careSettingTypeId !== this.eligibility.careSettingTypeId
    ) {
      this.errorMessage = 'Care type changed. Check eligibility again before starting the visit.';
      this.loading = false;
      return;
    }
    this.api.createTreatment({
      memberId: this.eligibility.memberId,
      treatmentDate: new Date().toISOString().slice(0, 10),
      purpose: this.isPreauthRequest ? TreatmentCasePurpose.PREAUTH : TreatmentCasePurpose.VISIT,
      careSettingTypeId,
    }).subscribe({
      next: (treatment) => {
        const base = this.isPreauthRequest ? '/portal/provider/preauth' : '/portal/provider/treatments';
        void this.router.navigate([base, treatment.id]);
      },
      error: (err) => {
        this.errorMessage = err.userMessage
          ?? (this.isPreauthRequest ? 'Unable to start this request.' : 'Unable to start this check-in.');
        this.openCheckinId = typeof err.error?.openCheckinId === 'string' ? err.error.openCheckinId : null;
        this.loading = false;
      },
    });
  }

  cancelVisit(): void {
    if (this.isPreauthRequest) {
      void this.router.navigate(['/portal/provider/preauth']);
      return;
    }
    void this.router.navigate(['/portal/provider/treatments'], {
      queryParams: { tab: TreatmentListTab.IN_PROGRESS },
    });
  }

  goToStep(step: VisitStep): void {
    const index = this.visitSteps.findIndex((entry) => entry.id === step);
    if (index < 0 || index > this.maxStepIndex) return;
    this.step = step;
  }

  isStepComplete(stepId: VisitStep): boolean {
    return this.visitSteps.findIndex((entry) => entry.id === stepId)
      < this.visitSteps.findIndex((entry) => entry.id === this.step);
  }

  isStepActive(stepId: VisitStep): boolean {
    return this.step === stepId;
  }

  isStepReachable(stepId: VisitStep): boolean {
    const index = this.visitSteps.findIndex((entry) => entry.id === stepId);
    return index >= 0 && index <= this.maxStepIndex;
  }

  memberName(): string {
    const person = this.eligibility ?? this.policies[0];
    if (!person) return '';
    return `${person.firstName} ${person.lastName}`.trim();
  }

  memberPhotoUrl(): string | null {
    const person = this.eligibility ?? this.policies[0];
    return this.config.resolveAssetUrl(person?.photoUrl);
  }

  photoDownloadName(): string {
    const number = this.eligibility?.memberNumber ?? 'member';
    return `${number}-photo.jpg`;
  }

  openPhotoViewer(): void {
    const url = this.memberPhotoUrl();
    if (!url) return;
    this.viewingPhotoUrl = url;
  }

  closePhotoViewer(): void {
    this.viewingPhotoUrl = null;
  }

  memberInitials(): string {
    const person = this.eligibility ?? this.policies[0];
    if (!person) return '';
    const first = person.firstName?.charAt(0) ?? '';
    const last = person.lastName?.charAt(0) ?? '';
    return `${first}${last}`.toUpperCase() || '—';
  }

  payBannerClass(): string {
    if (this.eligibility?.fullyUtilized) return 'status-card status-danger';
    if (this.eligibility?.reimbursementOnly) return 'status-card status-warn';
    return 'status-card status-ok';
  }

  selectedCareTypeName(): string {
    const id = this.eligibilityForm.getRawValue().careSettingTypeId
      || this.eligibility?.careSettingTypeId;
    return this.careSettingTypes.find((type) => type.id === id)?.name
      || this.eligibility?.careSettingName
      || 'this care type';
  }

  verificationChecks(): { code: string; label: string; passed: boolean; detail: string }[] {
    return this.eligibility?.verificationChecks ?? [];
  }

  payTitle(): string {
    if (this.eligibility?.fullyUtilized) return 'This cover is used up';
    if (this.eligibility?.reimbursementOnly) return 'Collect the full amount today';
    return `Covered for ${this.selectedCareTypeName()}`;
  }

  payBody(): string {
    const careType = this.selectedCareTypeName();
    if (this.eligibility?.fullyUtilized) {
      return `No ${careType} cover is left. The patient pays the full amount today.`;
    }
    if (this.eligibility?.reimbursementOnly) {
      return `For ${careType} care, collect the full amount today. The patient can claim the insurance share later.`;
    }
    const share = this.eligibility?.memberSharePercent;
    if (!share) return `This ${careType} visit can be billed to insurance.`;
    return `For ${careType} care, the patient pays ${this.formatPercent(share)}. Insurance pays the rest.`;
  }

  poolStatusLabel(pool: CoveragePool): string {
    const tone = this.poolTone(pool);
    if (tone === 'exhausted') return 'None left';
    if (tone === 'high') return 'Running low';
    if (tone === 'mid') return 'About half used';
    return 'Available';
  }

  formatPercent(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === '') return '—';
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return String(value);
    return `${n.toFixed(n % 1 === 0 ? 0 : 1)}%`;
  }

  formatEtb(value: number | string | null | undefined): string {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return '—';
    return `ETB ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  formatAmount(value: number | string | null | undefined): string {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return '—';
    return amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  poolUsed(pool: CoveragePool): number {
    const consumed = Number(pool.consumedAmount);
    if (Number.isFinite(consumed) && consumed >= 0) return consumed;
    return Math.max(0, Number(pool.annualLimit) - Number(pool.remainingAmount));
  }

  poolUtilization(pool: CoveragePool): number {
    if (pool.utilizationPercent != null && Number.isFinite(Number(pool.utilizationPercent))) {
      return Math.max(0, Math.min(100, Number(pool.utilizationPercent)));
    }
    const limit = Number(pool.annualLimit);
    const remaining = Number(pool.remainingAmount);
    if (!Number.isFinite(limit) || limit <= 0) return 0;
    return Math.max(0, Math.min(100, ((limit - remaining) / limit) * 100));
  }

  poolTone(pool: CoveragePool): 'ok' | 'mid' | 'high' | 'exhausted' {
    const used = this.poolUtilization(pool);
    if (used >= 99.5 || Number(pool.remainingAmount) <= 0) return 'exhausted';
    if (used >= 80) return 'high';
    if (used >= 50) return 'mid';
    return 'ok';
  }

  hasNearLimitCoverage(): boolean {
    return this.coverage.some((pool) => this.poolTone(pool) === 'high');
  }

  isPolicySelected(option: EligibilityPolicyOption): boolean {
    return this.eligibility?.memberId === option.memberId;
  }

  private filterCoverage(pools: CoveragePool[], option: EligibilityPolicyOption): CoveragePool[] {
    const careTypeId = option.careSettingTypeId || this.eligibilityForm.getRawValue().careSettingTypeId;
    const sex = option.sex;
    const relationship = option.relationshipType;
    return pools.filter((pool) => {
      if (pool.eligibleSex && pool.eligibleSex !== 'ANY' && sex && pool.eligibleSex !== sex) {
        return false;
      }
      if (pool.careTypeIds?.length && careTypeId && !pool.careTypeIds.includes(careTypeId)) {
        return false;
      }
      if (pool.coverageScope && relationship) {
        const scope = pool.coverageScope.toUpperCase();
        if (scope === 'SPOUSE' && relationship !== 'SPOUSE') return false;
        if (scope === 'CHILD' && relationship !== 'CHILD') return false;
        if (scope === 'INDIVIDUAL' && relationship !== 'PRIMARY' && relationship !== 'INDIVIDUAL') {
          // Individual pools still apply to the selected member's own remaining.
        }
      }
      return true;
    });
  }
}
