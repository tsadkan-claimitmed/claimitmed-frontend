import {
  Component,
  ElementRef,
  forwardRef,
  HostListener,
  inject,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { PolicyApiService } from '../../../core/services/policy-api.service';
import { DebouncedSearchService } from '../../../core/services/debounced-search.service';
import { Insurer } from '../../../core/models';

@Component({
  selector: 'app-insurer-search-select',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => InsurerSearchSelectComponent),
      multi: true,
    },
  ],
  templateUrl: './insurer-search-select.component.html',
  styleUrl: './insurer-search-select.component.scss',
})
export class InsurerSearchSelectComponent implements ControlValueAccessor, OnInit, OnDestroy {
  private readonly api = inject(PolicyApiService);
  private readonly debouncedSearch = inject(DebouncedSearchService);
  private readonly elementRef = inject(ElementRef);

  @Input() inputId = 'insurer-search';
  @Input() placeholder = 'Search insurer by name or code...';

  searchQuery = '';
  results: Insurer[] = [];
  selectedInsurer: Insurer | null = null;
  loading = false;
  open = false;
  disabled = false;

  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private readonly searchHandler = this.debouncedSearch.createDebouncedHandler((query) => {
    this.fetchInsurers(query);
  });

  ngOnInit(): void {
    this.fetchInsurers('');
  }

  ngOnDestroy(): void {
    this.searchHandler.destroy();
  }

  writeValue(value: string | null): void {
    if (!value) {
      this.selectedInsurer = null;
      this.searchQuery = '';
      return;
    }

    if (this.selectedInsurer?.id === value) return;

    this.api.getInsurer(value).subscribe({
      next: (insurer) => {
        this.selectedInsurer = insurer;
        this.searchQuery = this.insurerLabel(insurer);
      },
      error: () => {
        this.selectedInsurer = null;
        this.searchQuery = '';
      },
    });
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
    this.selectedInsurer = null;
    this.onChange(null);
    this.open = true;
    this.searchHandler.update(value);
  }

  onFocus(): void {
    this.open = true;
    this.onTouched();
    if (!this.results.length) {
      this.fetchInsurers(this.searchQuery);
    }
  }

  selectInsurer(insurer: Insurer): void {
    this.selectedInsurer = insurer;
    this.searchQuery = this.insurerLabel(insurer);
    this.open = false;
    this.onChange(insurer.id);
    this.onTouched();
  }

  clearSelection(): void {
    this.selectedInsurer = null;
    this.searchQuery = '';
    this.open = false;
    this.onChange(null);
    this.searchHandler.clear();
  }

  insurerLabel(insurer: Insurer): string {
    return `${insurer.name} (${insurer.companyCode})`;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.elementRef.nativeElement.contains(event.target)) {
      this.open = false;
    }
  }

  private fetchInsurers(query: string): void {
    this.loading = true;
    this.api.searchInsurers(query).subscribe({
      next: (insurers) => {
        this.results = insurers.filter((row) => row.status !== 'INACTIVE');
        this.loading = false;
      },
      error: () => {
        this.results = [];
        this.loading = false;
      },
    });
  }
}
