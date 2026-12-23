import { Component, inject, OnInit } from '@angular/core';
import { AdminApiService } from '../../../core/services/admin-api.service';
import {
  AdminEntityCrudComponent,
  CrudColumn,
  CrudField,
} from '../../../shared/components/admin-entity-crud/admin-entity-crud.component';
import { MedicalServiceCategory } from '../../../core/models';

@Component({
  selector: 'app-admin-service-categories',
  standalone: true,
  imports: [AdminEntityCrudComponent],
  template: `
    <app-admin-entity-crud
      title="Service categories"
      subtitle="Group medical services (consultation, procedure, medication)"
      createButtonLabel="Create category"
      [columns]="columns"
      [fields]="fields"
      [items]="items"
      [loading]="loading"
      [saving]="saving"
      [errorMessage]="errorMessage"
      [savedSuccessfully]="savedSuccessfully"
      [enableStatusToggle]="true"
      (refresh)="load()"
      (create)="onCreate($event)"
      (update)="onUpdate($event)"
      (toggleStatus)="onToggleStatus($event)"
    />
  `,
})
export class AdminServiceCategoriesComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  items: Array<MedicalServiceCategory & { status: string }> = [];
  loading = true;
  saving = false;
  errorMessage = '';
  savedSuccessfully = 0;

  readonly columns: CrudColumn[] = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Name' },
    { key: 'sortOrder', label: 'Sort' },
    { key: 'status', label: 'Status' },
  ];

  readonly fields: CrudField[] = [
    { key: 'code', label: 'Code', required: true, placeholder: 'e.g. MEDICATION', readonlyOnEdit: true },
    { key: 'name', label: 'Name', required: true, placeholder: 'Medication' },
    { key: 'sortOrder', label: 'Sort order', type: 'number' },
    { key: 'active', label: 'Active', type: 'checkbox' },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    this.api.getMedicalServiceCategories().subscribe({
      next: (items) => {
        this.items = items.map((item) => ({ ...item, status: item.active ? 'ACTIVE' : 'INACTIVE' }));
        this.loading = false;
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to load service categories.';
        this.loading = false;
      },
    });
  }

  onCreate(body: Record<string, unknown>): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.createMedicalServiceCategory(body as never).subscribe({
      next: () => {
        this.saving = false;
        this.savedSuccessfully++;
        this.load();
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to create category.';
        this.saving = false;
      },
    });
  }

  onUpdate(event: { id: string; body: Record<string, unknown> }): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.updateMedicalServiceCategory(event.id, event.body as never).subscribe({
      next: () => {
        this.saving = false;
        this.savedSuccessfully++;
        this.load();
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to update category.';
        this.saving = false;
      },
    });
  }

  onToggleStatus(item: unknown): void {
    const category = item as MedicalServiceCategory;
    this.api.updateMedicalServiceCategory(category.id, { active: !category.active }).subscribe({
      next: () => this.load(),
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to update category status.';
      },
    });
  }
}
