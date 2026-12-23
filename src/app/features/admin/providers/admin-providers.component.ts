import { Component, inject, OnInit } from '@angular/core';
import { forkJoin } from 'rxjs';
import { AdminApiService } from '../../../core/services/admin-api.service';
import {
  AdminEntityCrudComponent,
  CrudColumn,
  CrudField,
} from '../../../shared/components/admin-entity-crud/admin-entity-crud.component';
import { ORG_CONTACT_CRUD_FIELDS } from '../../../shared/constants/org-contact-fields';
import { CatalogType, Provider } from '../../../core/models';

@Component({
  selector: 'app-admin-providers',
  standalone: true,
  imports: [AdminEntityCrudComponent],
  template: `
    <app-admin-entity-crud
      title="Providers"
      subtitle="Search, update, and activate healthcare providers"
      createButtonLabel="Create Provider"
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
export class AdminProvidersComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  items: Provider[] = [];
  loading = true;
  saving = false;
  errorMessage = '';
  savedSuccessfully = 0;

  readonly columns: CrudColumn[] = [
    { key: 'providerCode', label: 'Code' },
    { key: 'name', label: 'Name' },
    { key: 'providerType', label: 'Type' },
    { key: 'tin', label: 'TIN' },
    { key: 'city', label: 'City' },
    { key: 'contactEmail', label: 'Contact Email' },
    { key: 'status', label: 'Status' },
  ];

  fields: CrudField[] = [];
  providerTypes: CatalogType[] = [];

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    forkJoin({
      providers: this.api.getProviders(),
      types: this.api.getProviderTypes(),
    }).subscribe({
      next: ({ providers, types }) => {
        this.providerTypes = types.filter((type) => type.active).sort((a, b) => a.sortOrder - b.sortOrder);
        this.items = providers;
        this.fields = this.buildFields();
        this.loading = false;
      },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to load providers.'; this.loading = false; },
    });
  }

  private buildFields(): CrudField[] {
    return [
      { key: 'providerCode', label: 'Provider Code', required: true, placeholder: 'e.g. STPAUL-HOSP', readonlyOnEdit: true },
      { key: 'name', label: 'Provider Name', required: true, placeholder: 'St. Paul Hospital' },
      {
        key: 'providerType',
        label: 'Provider Type',
        type: 'search-select',
        required: true,
        options: this.providerTypes.map((type) => ({ value: type.code, label: type.name })),
      },
      { key: 'tin', label: 'TIN', placeholder: 'Ministry of Revenues TIN' },
      { key: 'vatRegistrationNumber', label: 'VAT registration number', placeholder: 'VAT registration number' },
      ...ORG_CONTACT_CRUD_FIELDS,
    ];
  }

  onCreate(body: Record<string, unknown>): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.createProvider(body as never).subscribe({
      next: () => { this.saving = false; this.savedSuccessfully++; this.load(); },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to create provider.'; this.saving = false; },
    });
  }

  onUpdate(event: { id: string; body: Record<string, unknown> }): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.updateProvider(event.id, event.body as never).subscribe({
      next: () => { this.saving = false; this.savedSuccessfully++; this.load(); },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to update provider.'; this.saving = false; },
    });
  }

  onToggleStatus(item: unknown): void {
    const provider = item as Provider;
    const action = provider.status === 'ACTIVE'
      ? this.api.deactivateProvider(provider.id)
      : this.api.activateProvider(provider.id);

    action.subscribe({
      next: () => this.load(),
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to update provider status.'; },
    });
  }
}
