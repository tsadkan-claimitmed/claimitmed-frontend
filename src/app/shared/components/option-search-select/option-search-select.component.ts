import {
  Component,
  ElementRef,
  HostListener,
  Input,
  OnChanges,
  SimpleChanges,
  forwardRef,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface SearchSelectOption {
  id: string;
  label: string;
  hint?: string;
}

@Component({
  selector: 'app-option-search-select',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => OptionSearchSelectComponent),
      multi: true,
    },
  ],
  templateUrl: './option-search-select.component.html',
  styleUrl: './option-search-select.component.scss',
})
export class OptionSearchSelectComponent implements ControlValueAccessor, OnChanges {
  private readonly elementRef = inject(ElementRef);

  @Input() inputId = 'option-search';
  @Input() placeholder = 'Search...';
  @Input() emptyMessage = 'No matches';
  @Input() options: SearchSelectOption[] = [];

  searchQuery = '';
  selected: SearchSelectOption | null = null;
  open = false;
  disabled = false;
  private pendingId: string | null = null;

  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['options']) {
      this.applyValue(this.pendingId);
    }
  }

  get filteredOptions(): SearchSelectOption[] {
    const query = this.searchQuery.trim().toLowerCase();
    if (this.selected && this.searchQuery === this.selected.label) {
      return this.options.slice(0, 50);
    }
    if (!query) return this.options.slice(0, 50);
    return this.options
      .filter((option) =>
        [option.label, option.hint].filter(Boolean).join(' ').toLowerCase().includes(query),
      )
      .slice(0, 50);
  }

  writeValue(value: string | null): void {
    this.pendingId = value;
    this.applyValue(value);
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }

  onSearchInput(value: string): void {
    this.searchQuery = value;
    this.open = true;
  }

  onFocus(): void {
    this.open = true;
    this.onTouched();
  }

  onInputBlur(): void {
    this.onTouched();
    if (!this.searchQuery.trim()) {
      if (this.selected || this.pendingId) {
        this.clearSelection();
      }
      return;
    }
    if (this.selected) {
      this.searchQuery = this.selected.label;
    }
  }

  selectOption(option: SearchSelectOption): void {
    this.pendingId = option.id;
    this.selected = option;
    this.searchQuery = option.label;
    this.open = false;
    this.onChange(option.id);
    this.onTouched();
  }

  clearSelection(): void {
    this.pendingId = null;
    this.selected = null;
    this.searchQuery = '';
    this.open = false;
    this.onChange(null);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.elementRef.nativeElement.contains(event.target)) {
      this.open = false;
    }
  }

  private applyValue(value: string | null): void {
    if (!value) {
      this.selected = null;
      this.searchQuery = '';
      return;
    }
    const match = this.options.find((option) => option.id === value) ?? null;
    this.selected = match;
    this.searchQuery = match?.label ?? '';
  }
}
