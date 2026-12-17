import { Component, Input } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { IconComponent } from '../icon/icon.component';

const EMOJI_ICONS: Record<string, string> = {
  '👥': 'users',
  '📄': 'file',
  '🏥': 'hospital',
  '🛡️': 'shield',
  '🏢': 'building',
  '✅': 'check',
  '🩺': 'stethoscope',
  '📋': 'clipboard',
  '🪪': 'user',
  '📊': 'activity',
};

@Component({
  selector: 'app-stat-card',
  standalone: true,
  imports: [CommonModule, CurrencyPipe, IconComponent],
  templateUrl: './stat-card.component.html',
  styleUrl: './stat-card.component.scss',
})
export class StatCardComponent {
  @Input({ required: true }) label!: string;
  @Input({ required: true }) value!: string | number;
  @Input() icon = '📊';
  @Input() accent: 'primary' | 'success' | 'warning' | 'info' = 'primary';
  @Input() isCurrency = false;

  get iconName(): string {
    return EMOJI_ICONS[this.icon] ?? 'activity';
  }
}
