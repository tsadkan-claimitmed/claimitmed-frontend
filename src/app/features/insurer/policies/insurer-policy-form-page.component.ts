import { Component } from '@angular/core';
import { PolicyFormComponent } from '../../../shared/features/policies/policy-form.component';

@Component({
  selector: 'app-insurer-policy-form-page',
  standalone: true,
  imports: [PolicyFormComponent],
  template: `<app-policy-form portal="insurer" />`,
})
export class InsurerPolicyFormPageComponent {}
