import { Component, inject, OnInit } from '@angular/core';
import { AdminApiService } from '../../../core/services/admin-api.service';
import {
  AdminEntityCrudComponent,
  CrudColumn,
  CrudField,
} from '../../../shared/components/admin-entity-crud/admin-entity-crud.component';
import { Benefit, CareSettingType } from '../../../core/models';
import { ELIGIBLE_SEX_OPTIONS } from '../../../shared/constants/sex-options';

@Component({
  selector: 'app-admin-benefits',
  standalone: true,
  imports: [AdminEntityCrudComponent],
  template: `
    <app-admin-entity-crud
      title="Benefits"
      subtitle="Search and maintain the benefit catalog"
      createButtonLabel="Create Benefit"
      [columns]="columns"
      [fields]="fields"
      [items]="items"
      [loading]="loading"
      [saving]="saving"
      [errorMessage]="errorMessage"
      [savedSuccessfully]="savedSuccessfully"
      (refresh)="load()"
      (create)="onCreate($event)"
      (update)="onUpdate($event)"
    />
  `,
})
export class AdminBenefitsComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  items: Benefit[] = [];
  careTypes: CareSettingType[] = [];
  loading = true;
  saving = false;
  errorMessage = '';
  savedSuccessfully = 0;

  readonly columns: CrudColumn[] = [
    { key: 'benefitCode', label: 'Code' },
    { key: 'name', label: 'Name' },
    { key: 'eligibleSex', label: 'Eligible sex' },
    { key: 'careTypeIds', label: 'Care types' },
  ];

  fields: CrudField[] = [];

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    this.api.getCareSettingTypes().subscribe({
      next: (types) => {
        this.careTypes = types.filter((type) => type.active).sort((a, b) => a.sortOrder - b.sortOrder);
        this.fields = this.buildFields();
        this.api.getBenefits().subscribe({
          next: (items) => { this.items = items; this.loading = false; },
          error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to load benefits.'; this.loading = false; },
        });
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to load care types.';
        this.loading = false;
      },
    });
  }

  onCreate(body: Record<string, unknown>): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.createBenefit(body as never).subscribe({
      next: () => { this.saving = false; this.savedSuccessfully++; this.load(); },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to create benefit.'; this.saving = false; },
    });
  }

  onUpdate(event: { id: string; body: Record<string, unknown> }): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.updateBenefit(event.id, event.body as never).subscribe({
      next: () => { this.saving = false; this.savedSuccessfully++; this.load(); },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to update benefit.'; this.saving = false; },
    });
  }

  private buildFields(): CrudField[] {
    const careTypeNames = new Map(this.careTypes.map((type) => [type.id, type.name]));
    return [
      { key: 'benefitCode', label: 'Benefit Code', required: true, placeholder: 'e.g. DENTAL-001', readonlyOnEdit: true },
      { key: 'name', label: 'Name', required: true, placeholder: 'Dental Care' },
      {
        key: 'eligibleSex',
        label: 'Eligible sex',
        type: 'select',
        required: true,
        options: ELIGIBLE_SEX_OPTIONS,
      },
      {
        key: 'careTypeIds',
        label: 'Care types',
        type: 'multiselect',
        required: true,
        options: this.careTypes.map((type) => ({ value: type.id, label: type.name })),
        format: (value) => {
          if (!Array.isArray(value) || value.length === 0) return '—';
          return value.map((id) => careTypeNames.get(String(id)) ?? String(id)).join(', ');
        },
      },
      { key: 'description', label: 'Description', type: 'textarea' },
      {
        key: 'eligibleRelationships',
        label: 'Eligible relationships',
        placeholder: 'PRIMARY,SPOUSE or leave blank for all enrolled',
      },
      {
        key: 'conditionsEligibility',
        label: 'Conditions and eligibility',
        type: 'textarea',
        placeholder: 'Written authorization; principal or spouse only; age or waiting-period rules',
      },
      {
        key: 'limitsPayment',
        label: 'Limits / payment',
        type: 'textarea',
        placeholder: 'Schedule limit; copay notes; discharge meds 14 days; one pair per year',
      },
      {
        key: 'coveredServices',
        label: 'Covered services',
        type: 'textarea',
        placeholder: 'One service or rule per line',
        format: (value) => this.listPreview(value),
      },
      {
        key: 'excludedServices',
        label: 'Excluded / restricted services',
        type: 'textarea',
        placeholder: 'One exclusion per line',
        format: (value) => this.listPreview(value),
      },
    ];
  }

  private listPreview(value: unknown): string {
    if (value == null || value === '') return '—';
    const lines = String(value)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return '—';
    if (lines.length === 1) return lines[0];
    return `${lines[0]} (+${lines.length - 1})`;
  }
}
