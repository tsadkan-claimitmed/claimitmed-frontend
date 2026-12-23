import { Component, Input } from '@angular/core';

const PATHS: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1v-9.5Z',
  shield: 'M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z',
  stethoscope: 'M6 4v6a4 4 0 0 0 8 0V4M6 4H4m10 0h2M10 14v1a6 6 0 0 0 12 0v-2m0 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  clipboard: 'M9 5h6M9 3h6a1 1 0 0 1 1 1v1H8V4a1 1 0 0 1 1-1Zm-2 4h10a1 1 0 0 1 1 1v13H6V8a1 1 0 0 1 1-1Z',
  wallet: 'M4 7h16v12H4V7Zm0 0 2-3h12l2 3m-4 6h4',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8.4-3.6-.8-1.4 1.2-2-1.8-1.8-2 1.2-1.4-.8L14.8 4h-2.6l-.8 1.6-1.4.8-2-1.2-1.8 1.8 1.2 2-.8 1.4L4 11.2v2.6l1.6.8.8 1.4-1.2 2 1.8 1.8 2-1.2 1.4.8.8 1.6h2.6l.8-1.6 1.4-.8 2 1.2 1.8-1.8-1.2-2 .8-1.4L20 13.8v-2.6l-1.6-.8Z',
  file: 'M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8l-4-5Z M14 3v5h5',
  hospital: 'M4 21V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v16M9 21v-6h6v6M12 7v6M9 10h6',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  scale: 'M12 3v18M5 8h14M5 8l-3 7h6L5 8Zm14 0 3 7h-6l3-7Z',
  search: 'm21 21-4.3-4.3M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  pill: 'm10.5 6.5 7 7M8 8l8 8a3.5 3.5 0 0 0 5-5L13 3a3.5 3.5 0 0 0-5 5Z',
  activity: 'M22 12h-4l-3 7-6-14-3 7H2',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  menu: 'M4 6h16M4 12h16M4 18h16',
  building: 'M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M14 9h5a1 1 0 0 1 1 1v11M8 8h2M8 12h2M8 16h2',
  network: 'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM5 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm14 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 8v8M7.5 11.5 10 13m4 0 2.5-1.5',
  check: 'M20 6 9 17l-5-5',
  chevron: 'm9 18 6-6-6-6',
  plus: 'M12 5v14M5 12h14',
  tag: 'M20.6 13.4 12.4 5.2A2 2 0 0 0 11 4.6H5a1 1 0 0 0-1 1v6c0 .5.2 1 .6 1.4l8.2 8.2a2 2 0 0 0 2.8 0l5-5a2 2 0 0 0 0-2.8ZM7.5 8.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  x: 'M18 6 6 18M6 6l12 12',
};

@Component({
  selector: 'app-icon',
  standalone: true,
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      [attr.width]="size"
      [attr.height]="size"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path [attr.d]="d" />
    </svg>
  `,
  styles: [`
    :host { display: inline-flex; line-height: 0; flex-shrink: 0; }
    svg { display: block; }
  `],
})
export class IconComponent {
  @Input({ required: true }) name!: string;
  @Input() size = 18;

  get d(): string {
    return PATHS[this.name] ?? PATHS['activity'];
  }
}
