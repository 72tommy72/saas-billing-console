import { Role } from '@prisma/client';
import { createUserSchema, toRole } from './user.schemas';

describe('user role input', () => {
  it('maps API role values onto the Prisma enum (regression: "member" used to become "MEMBER")', () => {
    expect(toRole('member')).toBe(Role.USER);
    expect(toRole('USER')).toBe(Role.USER);
    expect(toRole('admin')).toBe(Role.ADMIN);
    expect(toRole('ADMIN')).toBe(Role.ADMIN);
  });

  it('defaults new users to USER and never accepts SUPER_ADMIN', () => {
    const base = {
      name: 'Ann Lee',
      email: 'ann@example.test',
      password: 'Passw0rd!',
    };
    expect(createUserSchema.validate(base).value.role).toBe('USER');
    expect(
      createUserSchema.validate({ ...base, role: 'SUPER_ADMIN' }).error,
    ).toBeDefined();
  });

  it('requires a password with letters and digits, within bcrypt limits', () => {
    const base = { name: 'Ann Lee', email: 'ann@example.test' };
    expect(
      createUserSchema.validate({ ...base, password: 'allletters' }).error,
    ).toBeDefined();
    expect(
      createUserSchema.validate({ ...base, password: '12345678' }).error,
    ).toBeDefined();
    expect(
      createUserSchema.validate({ ...base, password: 'a1'.repeat(40) }).error,
    ).toBeDefined();
    expect(
      createUserSchema.validate({ ...base, password: 'Passw0rd' }).error,
    ).toBeUndefined();
  });
});
