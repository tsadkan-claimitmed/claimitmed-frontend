import { Component, inject, OnInit } from '@angular/core';
import { AdminApiService } from '../../../core/services/admin-api.service';
import {
  AdminEntityCrudComponent,
  CrudColumn,
  CrudField,
} from '../../../shared/components/admin-entity-crud/admin-entity-crud.component';
import { CareSettingType } from '../../../core/models';

@Component({
  selector: 'app-admin-care-settings',
  standalone: true,
  imports: [AdminEntityCrudComponent],
  template: `
    <app-admin-entity-crud
      title="Care types"
      subtitle="Visit types used on policies and check-in. Seeded defaults are Inpatient and Outpatient."
      createButtonLabel="Create care type"
      [columns]="columns"
      [fields]="fields"
      [items]="items"
      [loading]="loading"
      [saving]="saving"
      [errorMessage]="errorMessage"
      [savedSuccessfully]="savedSuccessfully"
      [enableStatusToggle]="true"
      [enableDelete]="true"
      (refresh)="load()"
      (create)="onCreate($event)"
      (update)="onUpdate($event)"
      (toggleStatus)="onToggleStatus($event)"
      (remove)="onRemove($event)"
    />
  `,
})
export class AdminCareSettingsComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  items: Array<CareSettingType & { status: string }> = [];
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
    { key: 'code', label: 'Code', required: true, placeholder: 'e.g. DAY_CARE', readonlyOnEdit: true },
    { key: 'name', label: 'Name', required: true, placeholder: 'Day care' },
    { key: 'sortOrder', label: 'Sort order', type: 'number' },
    { key: 'active', label: 'Active', type: 'checkbox' },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    this.api.getCareSettingTypes().subscribe({
      next: (items) => {
        this.items = items.map((item) => ({ ...item, status: item.active ? 'ACTIVE' : 'INACTIVE' }));
        this.loading = false;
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
    this.api.createCareSettingType(body as never).subscribe({
      next: () => {
        this.saving = false;
        this.savedSuccessfully++;
        this.load();
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to create care type.';
        this.saving = false;
      },
    });
  }

  onUpdate(event: { id: string; body: Record<string, unknown> }): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.updateCareSettingType(event.id, event.body as never).subscribe({
      next: () => {
        this.saving = false;
        this.savedSuccessfully++;
        this.load();
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to update care type.';
        this.saving = false;
      },
    });
  }

  onToggleStatus(item: unknown): void {
    const type = item as CareSettingType;
    this.api.updateCareSettingType(type.id, { active: !type.active }).subscribe({
      next: () => this.load(),
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to update care type status.';
      },
    });
  }

  onRemove(item: unknown): void {
    const type = item as CareSettingType;
    this.api.deleteCareSettingType(type.id).subscribe({
      next: () => this.load(),
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to remove care type.';
      },
    });
  }
}
