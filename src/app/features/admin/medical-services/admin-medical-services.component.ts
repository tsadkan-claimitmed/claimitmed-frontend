import { Component, inject, OnInit } from '@angular/core';
import { AdminApiService } from '../../../core/services/admin-api.service';
import {
  AdminEntityCrudComponent,
  CrudColumn,
  CrudField,
} from '../../../shared/components/admin-entity-crud/admin-entity-crud.component';
import { MedicalService, MedicalServiceCategory } from '../../../core/models';
import { COUNTRY_OPTIONS } from '../../../shared/constants/country-options';

@Component({
  selector: 'app-admin-medical-services',
  standalone: true,
  imports: [AdminEntityCrudComponent],
  template: `
    <app-admin-entity-crud
      title="Medical Services"
      subtitle="Assign each service to a category. For prescriptions, the service name is the generic name."
      createButtonLabel="Create Medical Service"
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
export class AdminMedicalServicesComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  items: MedicalService[] = [];
  categories: MedicalServiceCategory[] = [];
  loading = true;
  saving = false;
  errorMessage = '';
  savedSuccessfully = 0;

  columns: CrudColumn[] = [
    { key: 'serviceCode', label: 'Code' },
    { key: 'serviceName', label: 'Name' },
    { key: 'categoryName', label: 'Category' },
  ];

  fields: CrudField[] = [];

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    this.api.getMedicalServiceCategories().subscribe({
      next: (categories) => {
        this.categories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
        this.fields = this.buildFields();
        this.api.getMedicalServices().subscribe({
          next: (items) => {
            this.items = items.map((item) => this.withCategoryName(item));
            this.loading = false;
          },
          error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to load services.'; this.loading = false; },
        });
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to load categories.';
        this.loading = false;
      },
    });
  }

  onCreate(body: Record<string, unknown>): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.createMedicalService(this.withGenericName(body) as never).subscribe({
      next: () => { this.saving = false; this.savedSuccessfully++; this.load(); },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to create service.'; this.saving = false; },
    });
  }

  onUpdate(event: { id: string; body: Record<string, unknown> }): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.updateMedicalService(event.id, this.withGenericName(event.body) as never).subscribe({
      next: () => { this.saving = false; this.savedSuccessfully++; this.load(); },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to update service.'; this.saving = false; },
    });
  }

  private withGenericName(body: Record<string, unknown>): Record<string, unknown> {
    const serviceName = String(body['serviceName'] ?? '').trim();
    if (this.isMedicationCategory(String(body['categoryId'] ?? '')) && serviceName) {
      return { ...body, genericName: serviceName };
    }
    return body;
  }

  private withCategoryName(item: MedicalService): MedicalService {
    const category = this.categories.find((row) => row.id === item.categoryId);
    return {
      ...item,
      categoryName: item.categoryName ?? category?.name ?? item.category ?? '—',
      categoryCode: item.categoryCode ?? category?.code ?? item.category ?? null,
    };
  }

  private isMedicationCategory(categoryId: string): boolean {
    const category = this.categories.find((row) => row.id === categoryId);
    const token = `${category?.code ?? ''} ${category?.name ?? ''}`.toUpperCase();
    return token.includes('MEDICATION') || token.includes('PRESCRIPTION') || token.includes('PHARMACY');
  }

  private buildFields(): CrudField[] {
    const medicationIds = this.categories.filter((row) => this.isMedicationCategory(row.id)).map((row) => row.id);
    return [
      { key: 'serviceCode', label: 'Service Code', required: true, placeholder: 'e.g. CONSULT-GP', readonlyOnEdit: true },
      {
        key: 'serviceName',
        label: 'Service name',
        required: true,
        placeholder: 'For prescriptions, this is the generic name',
      },
      {
        key: 'categoryId',
        label: 'Category',
        type: 'search-select',
        required: true,
        options: this.categories.map((row) => ({ value: row.id, label: row.name })),
      },
      {
        key: 'strength',
        label: 'Strength',
        placeholder: 'e.g. 500 mg',
        showWhen: { field: 'categoryId', values: medicationIds },
      },
      {
        key: 'dosageForm',
        label: 'Dosage form',
        placeholder: 'Tablet, syrup…',
        showWhen: { field: 'categoryId', values: medicationIds },
      },
      {
        key: 'presentation',
        label: 'Presentation',
        placeholder: 'e.g. 10x10 blister',
        showWhen: { field: 'categoryId', values: medicationIds },
      },
      {
        key: 'countryCode',
        label: 'Country',
        type: 'select',
        options: COUNTRY_OPTIONS,
        showWhen: { field: 'categoryId', values: medicationIds },
      },
    ];
  }
}
