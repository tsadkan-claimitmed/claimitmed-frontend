import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { UserType } from '../../../core/models/enums';
import { IconComponent } from '../../components/icon/icon.component';

interface NavItem {
  label: string;
  route: string;
  icon: string;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, IconComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly user$ = this.auth.currentUser$;
  sidebarCollapsed = false;

  constructor() {
    this.sidebarCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
  }

  toggleSidebar(): void {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    localStorage.setItem('sidebarCollapsed', String(this.sidebarCollapsed));
  }

  get navItems(): NavItem[] {
    const user = this.auth.currentUser;
    if (!user) return [];

    const navMap: Record<UserType, NavItem[]> = {
      [UserType.MEMBER]: [
        { label: 'Dashboard', route: '/portal/member', icon: 'home' },
        { label: 'My Coverage', route: '/portal/member/coverage', icon: 'shield' },
        { label: 'Treatments', route: '/portal/member/treatments', icon: 'stethoscope' },
        { label: 'My Claims', route: '/portal/member/claims', icon: 'clipboard' },
        { label: 'Reimbursement', route: '/portal/member/reimbursement', icon: 'wallet' },
        { label: 'Settings', route: '/portal/member/settings', icon: 'settings' },
      ],
      [UserType.PROVIDER]: [
        { label: 'Dashboard', route: '/portal/provider', icon: 'home' },
        { label: 'Patient checkin', route: '/portal/provider/treatments', icon: 'stethoscope' },
        { label: 'Preauth', route: '/portal/provider/preauth', icon: 'file' },
        { label: 'Claims', route: '/portal/provider/claims', icon: 'clipboard' },
      ],
      [UserType.INSURER]: [
        { label: 'Dashboard', route: '/portal/insurer', icon: 'home' },
        { label: 'Policies', route: '/portal/insurer/policies', icon: 'file' },
        { label: 'Network', route: '/portal/insurer/network', icon: 'hospital' },
        { label: 'Members', route: '/portal/insurer/members', icon: 'users' },
        { label: 'Claim Officers', route: '/portal/insurer/claim-officers', icon: 'user' },
        { label: 'Preauth', route: '/portal/insurer/preauth', icon: 'file' },
        { label: 'Claims', route: '/portal/insurer/claims', icon: 'scale' },
      ],
      [UserType.CLAIM_OFFICER]: [
        { label: 'Insurers', route: '/portal/claim-officer/insurers', icon: 'shield' },
        { label: 'Preauth', route: '/portal/claim-officer/preauth', icon: 'file' },
        { label: 'Claims', route: '/portal/claim-officer/claims', icon: 'clipboard' },
      ],
      [UserType.ADMIN]: [
        { label: 'Dashboard', route: '/portal/admin', icon: 'home' },
        { label: 'Benefits', route: '/portal/admin/benefits', icon: 'pill' },
        { label: 'Medical Services', route: '/portal/admin/medical-services', icon: 'stethoscope' },
        { label: 'Service categories', route: '/portal/admin/service-categories', icon: 'pill' },
        { label: 'Diagnoses', route: '/portal/admin/diagnoses', icon: 'clipboard' },
        { label: 'Care types', route: '/portal/admin/care-settings', icon: 'hospital' },
        { label: 'Insurers', route: '/portal/admin/insurers', icon: 'shield' },
        { label: 'Policies', route: '/portal/admin/policies', icon: 'file' },
        { label: 'Employers', route: '/portal/admin/employers', icon: 'building' },
        { label: 'Providers', route: '/portal/admin/providers', icon: 'hospital' },
        { label: 'Provider types', route: '/portal/admin/provider-types', icon: 'tag' },
        { label: 'User roles', route: '/portal/admin/roles', icon: 'shield' },
        { label: 'Users', route: '/portal/admin/users', icon: 'user' },
        { label: 'Claims', route: '/portal/admin/claims', icon: 'scale' },
        { label: 'Fraud Rules', route: '/portal/admin/fraud', icon: 'search' },
      ],
      [UserType.EMPLOYER]: [
        { label: 'Dashboard', route: '/portal/employer', icon: 'home' },
        { label: 'Employees', route: '/portal/employer/employees', icon: 'users' },
        { label: 'Policies', route: '/portal/employer/policies', icon: 'file' },
        { label: 'Claims', route: '/portal/employer/claims', icon: 'clipboard' },
      ],
    };

    return navMap[user.userType] ?? [];
  }

  get portalLabel(): string {
    const user = this.auth.currentUser;
    if (!user) return '';
    const labels: Record<UserType, string> = {
      [UserType.MEMBER]: 'Member Portal',
      [UserType.PROVIDER]: 'Provider Portal',
      [UserType.INSURER]: 'Insurer Portal',
      [UserType.CLAIM_OFFICER]: 'Claims Officer Portal',
      [UserType.ADMIN]: 'Admin Portal',
      [UserType.EMPLOYER]: 'Employer Portal',
    };
    return labels[user.userType] ?? 'Portal';
  }

  get pageCrumb(): string {
    const match = this.navItems.find((item) => {
      const url = this.router.url.split('?')[0];
      if (item.route === url) return true;
      const exactDash =
        item.route.endsWith('/member') ||
        item.route.endsWith('/provider') ||
        item.route.endsWith('/insurer') ||
        item.route.endsWith('/admin') ||
        item.route.endsWith('/employer');
      return !exactDash && url.startsWith(item.route + '/');
    });
    if (match && !match.route.split('/').pop()?.match(/^(member|provider|insurer|admin|employer)$/)) {
      return match.label;
    }
    if (match?.label === 'Dashboard') return '';
    return match?.label ?? '';
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
