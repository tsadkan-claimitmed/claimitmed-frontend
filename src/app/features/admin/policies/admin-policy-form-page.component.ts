import { Component } from '@angular/core';
import { PolicyFormComponent } from '../../../shared/features/policies/policy-form.component';

@Component({
  selector: 'app-admin-policy-form-page',
  standalone: true,
  imports: [PolicyFormComponent],
  template: `<app-policy-form portal="admin" />`,
})
export class AdminPolicyFormPageComponent {}
