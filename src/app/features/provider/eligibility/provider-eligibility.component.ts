import { Component, inject } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfigService } from '../../../core/services/config.service';
import { ProviderApiService } from '../../../core/services/provider-api.service';
import { EligibilityCheck, EligibilityPolicyOption, CoveragePool } from '../../../core/models';

@Component({
  selector: 'app-provider-eligibility',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, CurrencyPipe],
  templateUrl: './provider-eligibility.component.html',
})
export class ProviderEligibilityComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProviderApiService);
  private readonly config = inject(ConfigService);

  loading = false;
  eligibility: EligibilityPolicyOption | null = null;
  policies: EligibilityPolicyOption[] = [];
  coverage: CoveragePool[] = [];
  errorMessage = '';

  form = this.fb.group({
    nationalId: ['', [Validators.required, Validators.minLength(5)]],
  });

  check(): void {
    if (this.form.invalid) return;

    this.loading = true;
    this.errorMessage = '';
    this.eligibility = null;
    this.policies = [];
    this.coverage = [];

    const nationalId = this.form.getRawValue().nationalId!;
    this.api.checkEligibility(nationalId).subscribe({
      next: (result: EligibilityCheck) => {
        this.policies = result.policies?.length ? result.policies : [result];
        this.selectPolicy(this.policies.find((option) => option.eligible) ?? this.policies[0]);
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err.userMessage ?? 'Member not found or not eligible.';
      },
    });
  }

  selectPolicy(option: EligibilityPolicyOption): void {
    this.eligibility = option;
    this.coverage = option.coverage ?? [];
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

  memberInitials(): string {
    const person = this.eligibility ?? this.policies[0];
    if (!person) return '';
    const first = person.firstName?.charAt(0) ?? '';
    const last = person.lastName?.charAt(0) ?? '';
    return `${first}${last}`.toUpperCase() || '—';
  }

  policyNetworkTypeLabel(): string {
    const value = this.eligibility?.policyNetworkType ?? 'IN_NETWORK';
    return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}
