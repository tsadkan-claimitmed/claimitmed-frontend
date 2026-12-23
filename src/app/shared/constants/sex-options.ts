import { EligibleSex, Sex } from '../../core/models/enums';

export const SEX_OPTIONS = [
  { value: Sex.FEMALE, label: 'Female' },
  { value: Sex.MALE, label: 'Male' },
];

export const ELIGIBLE_SEX_OPTIONS = [
  { value: EligibleSex.ANY, label: 'Any' },
  { value: EligibleSex.FEMALE, label: 'Female' },
  { value: EligibleSex.MALE, label: 'Male' },
];
