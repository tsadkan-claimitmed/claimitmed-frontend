import { Component, inject, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AdminApiService } from '../../../core/services/admin-api.service';
import {
  AdminEntityCrudComponent,
  CrudColumn,
  CrudField,
} from '../../../shared/components/admin-entity-crud/admin-entity-crud.component';
import { OptionSearchSelectComponent, SearchSelectOption } from '../../../shared/components/option-search-select/option-search-select.component';
import { AppUser, Employer, Insurer, PlatformRole, Provider } from '../../../core/models';
import { UserType } from '../../../core/models/enums';

type UserRow = AppUser & { roleLabel: string; organization: string };

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [AdminEntityCrudComponent, FormsModule, OptionSearchSelectComponent],
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.scss',
})
export class AdminUsersComponent implements OnInit {
  private readonly api = inject(AdminApiService);

  @ViewChild(AdminEntityCrudComponent) crudRef?: AdminEntityCrudComponent;

  items: UserRow[] = [];
  loading = true;
  saving = false;
  errorMessage = '';
  savedSuccessfully = 0;
  selectedUser: AppUser | null = null;

  confirmResetPassword = false;
  resetPasswordValue = '';
  resettingPassword = false;
  resetPasswordError = '';
  resetPasswordSuccess = '';

  confirmStatusChangeUser: AppUser | null = null;
  statusChangeError = '';

  insurers: Insurer[] = [];
  employers: Employer[] = [];
  providers: Provider[] = [];
  roles: PlatformRole[] = [];
  filterUserType = '';
  filterInsuranceCompanyId = '';
  filterEmployerId = '';
  filterProviderId = '';

  readonly columns: CrudColumn[] = [
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email' },
    { key: 'roleLabel', label: 'Role' },
    { key: 'organization', label: 'Organization' },
    { key: 'status', label: 'Status' },
  ];

  fields: CrudField[] = [];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = '';
    forkJoin({
      users: this.api.getUsers(this.currentFilters()),
      insurers: this.api.getInsurers(),
      employers: this.api.getEmployers(),
      providers: this.api.getProviders(),
      roles: this.api.getRoles(),
    }).subscribe({
      next: ({ users, insurers, employers, providers, roles }) => {
        this.insurers = insurers;
        this.employers = employers;
        this.providers = providers;
        this.roles = roles.filter((role) => role.assignable);
        this.items = users.map((user) => this.toRow(user));
        this.fields = this.buildFields();
        if (this.selectedUser) {
          this.selectedUser = this.items.find((user) => user.id === this.selectedUser!.id) ?? null;
        }
        this.loading = false;
      },
      error: (err) => {
        this.errorMessage = err.userMessage ?? 'Failed to load users.';
        this.loading = false;
      },
    });
  }

  onSelectedUserChange(item: unknown | null): void {
    this.selectedUser = (item as AppUser | null) ?? null;
    this.resetPasswordSuccess = '';
    this.cancelResetPassword();
    this.cancelStatusChange();
  }

  onCreate(body: Record<string, unknown>): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.createUser(this.normalizeBody(body, true) as never).subscribe({
      next: () => { this.saving = false; this.savedSuccessfully++; this.load(); },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to create user.'; this.saving = false; },
    });
  }

  onUpdate(event: { id: string; body: Record<string, unknown> }): void {
    this.saving = true;
    this.errorMessage = '';
    this.api.updateUser(event.id, this.normalizeBody(event.body, false) as never).subscribe({
      next: () => { this.saving = false; this.savedSuccessfully++; this.load(); },
      error: (err) => { this.errorMessage = err.userMessage ?? 'Failed to update user.'; this.saving = false; },
    });
  }

  openResetPassword(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.resetPasswordValue = '';
    this.resetPasswordError = '';
    this.crudRef?.lockSearch();
    this.confirmResetPassword = true;
  }

  cancelResetPassword(): void {
    this.confirmResetPassword = false;
    this.resetPasswordValue = '';
    this.resetPasswordError = '';
    this.resettingPassword = false;
    this.crudRef?.unlockSearch();
  }

  confirmResetPasswordAction(): void {
    if (!this.selectedUser || this.resetPasswordValue.length < 6) {
      this.resetPasswordError = 'Password must be at least 6 characters.';
      return;
    }

    this.resettingPassword = true;
    this.resetPasswordError = '';
    this.api.resetUserPassword(this.selectedUser.id, this.resetPasswordValue).subscribe({
      next: () => {
        this.resettingPassword = false;
        this.resetPasswordSuccess = `Password reset for ${this.selectedUser!.phone}. The user must sign in with the new password.`;
        this.cancelResetPassword();
      },
      error: (err) => {
        this.resetPasswordError = err.userMessage ?? 'Failed to reset password.';
        this.resettingPassword = false;
      },
    });
  }

  requestStatusChange(user: AppUser, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.confirmStatusChangeUser = user;
    this.statusChangeError = '';
    this.crudRef?.lockSearch();
  }

  cancelStatusChange(): void {
    this.confirmStatusChangeUser = null;
    this.statusChangeError = '';
    this.crudRef?.unlockSearch();
  }

  confirmStatusChangeAction(): void {
    if (!this.confirmStatusChangeUser) return;

    const user = this.confirmStatusChangeUser;
    const action = user.status === 'ACTIVE'
      ? this.api.deactivateUser(user.id)
      : this.api.activateUser(user.id);

    action.subscribe({
      next: () => {
        this.cancelStatusChange();
        this.load();
      },
      error: (err) => {
        this.statusChangeError = err.userMessage ?? 'Failed to update user status.';
      },
    });
  }

  private buildFields(): CrudField[] {
    return [
      { key: 'phone', label: 'Phone Number', type: 'tel', required: true, placeholder: '+251911000099' },
      { key: 'email', label: 'Email (optional)', type: 'email', placeholder: 'user@example.com' },
      { key: 'password', label: 'Password', type: 'password', required: true, createOnly: true, placeholder: 'Minimum 6 characters' },
      {
        key: 'userType',
        label: 'Role',
        type: 'select',
        required: true,
        readonlyOnEdit: true,
        options: this.roleOptions(),
      },
      {
        key: 'insuranceCompanyId',
        label: 'Insurer',
        type: 'search-select',
        required: true,
        showWhen: { field: 'userType', values: [UserType.INSURER] },
        options: this.insurers.map((item) => ({ value: item.id, label: `${item.name} (${item.companyCode})` })),
      },
      {
        key: 'managesAllInsurers',
        label: 'All insurers',
        type: 'checkbox',
        placeholder: 'Give this claim officer access to every insurance company.',
        showWhen: { field: 'userType', values: [UserType.CLAIM_OFFICER] },
      },
      {
        key: 'insuranceCompanyIds',
        label: 'Assigned insurers',
        type: 'multiselect',
        required: true,
        showWhen: { field: 'userType', values: [UserType.CLAIM_OFFICER] },
        hideWhen: { field: 'managesAllInsurers', values: ['true'] },
        options: this.insurers.map((item) => ({ value: item.id, label: `${item.name} (${item.companyCode})` })),
      },
      {
        key: 'employerId',
        label: 'Employer',
        type: 'search-select',
        required: true,
        showWhen: { field: 'userType', values: [UserType.EMPLOYER] },
        options: this.employers.map((item) => ({ value: item.id, label: `${item.name} (${item.employerCode})` })),
      },
      {
        key: 'providerId',
        label: 'Provider',
        type: 'search-select',
        required: true,
        showWhen: { field: 'userType', values: [UserType.PROVIDER] },
        options: this.providers.map((item) => ({ value: item.id, label: `${item.name ?? item.providerCode} (${item.providerCode})` })),
      },
      {
        key: 'nationalId',
        label: 'National ID',
        type: 'text',
        required: true,
        showWhen: { field: 'userType', values: [UserType.MEMBER] },
        placeholder: 'ET-1234567890',
        createOnly: true,
      },
    ];
  }

  private normalizeBody(body: Record<string, unknown>, isCreate: boolean): Record<string, unknown> {
    const value = { ...body };
    const userType = isCreate
      ? String(value['userType'] ?? '')
      : String(this.selectedUser?.userType ?? value['userType'] ?? '');

    for (const key of ['email', 'insuranceCompanyId', 'employerId', 'providerId', 'nationalId']) {
      if (value[key] === '') {
        delete value[key];
      }
    }

    if (userType !== UserType.INSURER) delete value['insuranceCompanyId'];
    if (userType !== UserType.EMPLOYER) delete value['employerId'];
    if (userType !== UserType.PROVIDER) delete value['providerId'];
    if (userType !== UserType.MEMBER) delete value['nationalId'];

    if (userType === UserType.CLAIM_OFFICER) {
      const managesAll = value['managesAllInsurers'] === true;
      value['managesAllInsurers'] = managesAll;
      if (managesAll) {
        delete value['insuranceCompanyIds'];
      } else if (!Array.isArray(value['insuranceCompanyIds'])) {
        value['insuranceCompanyIds'] = [];
      }
    } else {
      delete value['managesAllInsurers'];
      delete value['insuranceCompanyIds'];
    }

    if (!isCreate) {
      delete value['userType'];
      delete value['password'];
    }
    return value;
  }

  get typeFilterOptions(): SearchSelectOption[] {
    return this.roles.map((role) => ({ id: role.code, label: role.name }));
  }

  get insurerFilterOptions(): SearchSelectOption[] {
    return this.insurers.map((item) => ({ id: item.id, label: item.name, hint: item.companyCode }));
  }

  get employerFilterOptions(): SearchSelectOption[] {
    return this.employers.map((item) => ({ id: item.id, label: item.name, hint: item.employerCode }));
  }

  get providerFilterOptions(): SearchSelectOption[] {
    return this.providers.map((item) => ({
      id: item.id,
      label: item.name ?? item.providerCode,
      hint: item.providerCode,
    }));
  }

  get hasActiveFilters(): boolean {
    return !!(this.filterUserType || this.filterInsuranceCompanyId || this.filterEmployerId || this.filterProviderId);
  }

  onTypeFilterChange(value: string | null): void {
    const next = value ?? '';
    if (next === this.filterUserType) return;
    this.filterUserType = next;
    this.load();
  }

  onOrgFilterChange(kind: 'insurer' | 'employer' | 'provider', value: string | null): void {
    const next = value ?? '';
    const current =
      kind === 'insurer' ? this.filterInsuranceCompanyId
      : kind === 'employer' ? this.filterEmployerId
      : this.filterProviderId;
    if (next === current) return;

    this.filterInsuranceCompanyId = kind === 'insurer' ? next : '';
    this.filterEmployerId = kind === 'employer' ? next : '';
    this.filterProviderId = kind === 'provider' ? next : '';
    this.load();
  }

  clearFilters(): void {
    if (!this.hasActiveFilters) return;
    this.filterUserType = '';
    this.filterInsuranceCompanyId = '';
    this.filterEmployerId = '';
    this.filterProviderId = '';
    this.load();
  }

  private roleOptions(): { value: string; label: string }[] {
    if (this.roles.length) {
      return this.roles.map((role) => ({ value: role.code, label: role.name }));
    }
    return [
      { value: UserType.ADMIN, label: 'Admin' },
      { value: UserType.CLAIM_OFFICER, label: 'Claim Officer' },
      { value: UserType.INSURER, label: 'Insurer' },
      { value: UserType.EMPLOYER, label: 'Employer' },
      { value: UserType.PROVIDER, label: 'Provider' },
      { value: UserType.MEMBER, label: 'Member' },
    ];
  }

  private toRow(user: AppUser): UserRow {
    const role = this.roles.find((item) => item.code === user.userType);
    return {
      ...user,
      roleLabel: role?.name ?? this.formatRole(user.userType),
      organization: this.organizationLabel(user),
    };
  }

  private organizationLabel(user: AppUser): string {
    if (user.insuranceCompanyId) {
      const insurer = this.insurers.find((item) => item.id === user.insuranceCompanyId);
      if (insurer) return insurer.name;
    }
    if (user.employerId) {
      const employer = this.employers.find((item) => item.id === user.employerId);
      if (employer) return employer.name;
    }
    if (user.providerId) {
      const provider = this.providers.find((item) => item.id === user.providerId);
      if (provider) return provider.name || provider.providerCode;
    }
    if (user.managesAllInsurers) return 'All insurers';
    return '—';
  }

  private formatRole(code: string): string {
    return code.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
  }

  private currentFilters(): {
    userType?: string;
    insuranceCompanyId?: string;
    employerId?: string;
    providerId?: string;
  } {
    return {
      userType: this.filterUserType || undefined,
      insuranceCompanyId: this.filterInsuranceCompanyId || undefined,
      employerId: this.filterEmployerId || undefined,
      providerId: this.filterProviderId || undefined,
    };
  }
}
