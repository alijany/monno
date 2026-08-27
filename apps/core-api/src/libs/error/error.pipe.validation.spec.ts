import type { ValidationError } from 'class-validator';
import {
  toValidationIssues,
  validationExceptionFactory,
} from './error.pipe.validation';

describe('localized validation error contract', () => {
  const errors: ValidationError[] = [
    {
      property: 'caption',
      constraints: {
        isString: 'caption must be a string',
        maxLength: 'caption is too long',
      },
      children: [],
    },
    {
      property: 'variants',
      children: [
        {
          property: '0',
          children: [
            {
              property: 'hotelName',
              constraints: { isString: 'hotelName must be a string' },
              children: [],
            },
          ],
        },
      ],
    },
  ];

  it('preserves fields and validator rules, including nested DTO paths', () => {
    expect(toValidationIssues(errors)).toEqual([
      { field: 'caption', rules: ['isString', 'maxLength'] },
      { field: 'variants.0.hotelName', rules: ['isString'] },
    ]);
  });

  it('returns a stable machine-readable refusal body', () => {
    expect(validationExceptionFactory(errors).getResponse()).toEqual({
      code: 'validation.failed',
      message: 'Validation failed.',
      issues: [
        { field: 'caption', rules: ['isString', 'maxLength'] },
        { field: 'variants.0.hotelName', rules: ['isString'] },
      ],
    });
  });
});
