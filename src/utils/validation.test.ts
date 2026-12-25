import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from './validation';

function issuesFor(schema: { safeParse: (value: unknown) => any }, value: unknown) {
  const result = schema.safeParse(value);
  if (result.success) throw new Error('Expected validation to fail');
  return result.error.issues;
}

describe('authentication validation', () => {
  it('accepts valid login credentials', () => {
    expect(loginSchema.parse({ email: 'parent@example.com', password: 'secret' })).toEqual({
      email: 'parent@example.com',
      password: 'secret',
    });
  });

  it.each([
    [{ email: 'not-an-email', password: 'secret' }, 'email', 'Please enter a valid email'],
    [{ email: 'parent@example.com', password: '12345' }, 'password', 'Password must be at least 6 characters'],
    [{ email: '', password: '' }, 'email', 'Please enter a valid email'],
  ])('rejects invalid login input %#', (input, path, message) => {
    expect(issuesFor(loginSchema, input)).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: [path], message })])
    );
  });

  it('accepts a registration only when both passwords satisfy the policy and match', () => {
    const value = {
      email: 'parent@example.com',
      password: 'secret',
      confirmPassword: 'secret',
    };
    expect(registerSchema.parse(value)).toEqual(value);
    expect(resetPasswordSchema.parse({ password: 'secret', confirmPassword: 'secret' })).toEqual({
      password: 'secret',
      confirmPassword: 'secret',
    });
  });

  it.each([
    ['register', registerSchema],
    ['reset', resetPasswordSchema],
  ])('attaches %s password mismatch errors to confirmPassword', (_name, schema) => {
    expect(issuesFor(schema, {
      email: 'parent@example.com',
      password: 'secret',
      confirmPassword: 'different',
    })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: ['confirmPassword'], message: 'Passwords do not match' }),
      ])
    );
  });

  it('reports short confirmation passwords independently of matching', () => {
    expect(issuesFor(resetPasswordSchema, { password: 'secret', confirmPassword: 'short' })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: ['confirmPassword'],
          message: 'Please confirm your password',
        }),
        expect.objectContaining({
          path: ['confirmPassword'],
          message: 'Passwords do not match',
        }),
      ])
    );
  });

  it('validates a forgot-password email without requiring a password', () => {
    expect(forgotPasswordSchema.parse({ email: 'parent@example.com' })).toEqual({
      email: 'parent@example.com',
    });
    expect(issuesFor(forgotPasswordSchema, { email: 'parent@' })[0]).toMatchObject({
      path: ['email'],
      message: 'Please enter a valid email',
    });
  });
});
