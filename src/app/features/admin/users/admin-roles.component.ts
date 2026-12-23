import { Component, inject, OnInit } from '@angular/core';
import { AdminApiService } from '../../../core/services/admin-api.service';
import {
  AdminEntityCrudComponent,
  CrudColumn,
  CrudField,
} from '../../../shared/components/admin-entity-crud/admin-entity-crud.component';
import { PlatformRole } from '../../../core/models';

@Component({
  selector: 'app-admin-roles',
  standalone: true,
  imports: [AdminEntityCrudComponent],
  template: `
    <app-admin-entity-crud
      title="User roles"
      subtitle="Platform roles used when creating users. Display names can be updated; codes stay stable."
      createButtonLabel="Create role"
      [hideCreate]="true"
      [columns]="columns"
      [fields]="fields"
      [detailFields]="detailFields"
      [items]="items"
      [loading]="loading"
      [saving]="saving"
      [errorMessage]="errorMessage"
      [savedSuccessfully]="savedSuccessfully"
      (refresh)="load()"
      (create)="onBlockedCreate()"
      (update)="onUpdate($event)"
    />
  `,
})
export class AdminRolesComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  items: Array<PlatformRole & { id: string; permissionSummary: string; assignableLabel: string }> = [];
  loading = true;
  saving = false;
  errorMessage = '';
  savedSuccessfully = 0;

  readonly columns: CrudColumn[] = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Name' },
    { key: 'assignableLabel', label: 'Assignable' },
    { key: 'permissionSummary', label: 'Permissions' },
  ];

  readonly fields: CrudField[] = [
    { key: 'code', label: 'Code', required: true, readonlyOnEdit: true },
    { key: 'name', label: 'Display name', required: true, placeholder: 'Claims Officer' },
  ];

  readonly detailFields: CrudField[] = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Display name' },
    { key: 'assignableLabel', label: 'Assignable to users' },
    { key: 'permissionSummary', label: 'Permissions' },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    this.api.getRoles().subscribe({
      next: (roles) => {
        this.items = roles.map((role) => ({
          ...role,
          id: role.code,
          assignableLabel: role.assignable ? 'Yes' : 'No',
          permissionSummary: role.permissions.length
            ? role.permissions.map((permission) => permission.name).join(', ')
            : 'Portal access only',
        }));
        this.loading = false;
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to load roles.';
        this.loading = false;
      },
    });
  }

  onBlockedCreate(): void {
    this.errorMessage = 'Roles are platform-defined. Create a user and pick a role from this list.';
  }

  onUpdate(event: { id: string; body: Record<string, unknown> }): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.updateRole(event.id, { name: String(event.body['name'] ?? '') }).subscribe({
      next: () => {
        this.saving = false;
        this.savedSuccessfully++;
        this.load();
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to update role.';
        this.saving = false;
      },
    });
  }
}
