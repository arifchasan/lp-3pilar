import { describe, expect, it } from 'vitest';
import validationModule from '../../src/utils/validation.js';

const { FieldValidator } = validationModule;

describe('FieldValidator', () => {
  it('accepts valid values and normalises email casing', () => {
    const validator = new FieldValidator();
    validator.string('name', '  Amara Okafor  ', { label: 'Full name', min: 2 });
    validator.email('email', '  AMARA@Example.COM ');
    validator.number('weightKg', '80,5', { min: 20, max: 400 });

    expect(validator.valid).toBe(true);
    expect(validator.data).toEqual({
      name: 'Amara Okafor',
      email: 'amara@example.com',
      weightKg: 80.5,
    });
  });

  it('reports required fields', () => {
    const validator = new FieldValidator();
    validator.string('name', '', { label: 'Full name' });
    validator.email('email', '   ');
    validator.number('weightKg', '', { label: 'Weight' });

    expect(validator.valid).toBe(false);
    expect(Object.keys(validator.errors)).toEqual(['name', 'email', 'weightKg']);
  });

  it('validates email syntax', () => {
    const validator = new FieldValidator();
    validator.email('email', 'not-an-email');
    expect(validator.errors.email).toMatch(/valid email/i);
  });

  it('enforces password strength', () => {
    const validator = new FieldValidator();
    validator.password('password', 'short');
    expect(validator.errors.password).toMatch(/at least 10 characters/);

    const weak = new FieldValidator();
    weak.password('password', 'onlyletters');
    expect(weak.errors.password).toMatch(/letter and one number/);

    const strong = new FieldValidator();
    strong.password('password', 'Str0ngPassw0rd');
    expect(strong.valid).toBe(true);
  });

  it('enforces numeric ranges and decimals', () => {
    const validator = new FieldValidator();
    validator.number('weightKg', 10, { label: 'Weight', min: 20, max: 400 });
    expect(validator.errors.weightKg).toBe('Weight must be between 20 and 400');

    const decimal = new FieldValidator();
    decimal.number('bmi', 22.345, { min: 0, max: 100, decimals: 1 });
    expect(decimal.data.bmi).toBe(22.3);
  });

  it('rejects future measurement timestamps', () => {
    const validator = new FieldValidator();
    const future = new Date(Date.now() + 60 * 60 * 1000);
    validator.dateTime('measuredAt', future);
    expect(validator.errors.measuredAt).toMatch(/cannot be in the future/);
  });

  it('rejects future birth dates', () => {
    const validator = new FieldValidator();
    validator.date('birthDate', '2999-01-01', { dateOnly: true });
    expect(validator.errors.birthDate).toMatch(/cannot be in the future/);
  });

  it('checks matching values', () => {
    const validator = new FieldValidator();
    validator.match('confirmPassword', 'abc', 'abd');
    expect(validator.valid).toBe(false);
  });

  it('validates enums', () => {
    const validator = new FieldValidator();
    validator.enum('role', 'superuser', { allowed: ['user', 'admin'] });
    expect(validator.errors.role).toMatch(/must be one of/);
  });
});
