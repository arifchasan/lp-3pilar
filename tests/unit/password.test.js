import { describe, expect, it } from 'vitest';
import passwordModule from '../../src/utils/password.js';
import csrfModule from '../../src/utils/csrf.js';

const { hashPassword, verifyPassword, needsRehash } = passwordModule;
const { generateToken, tokensMatch } = csrfModule;

describe('password hashing', () => {
  it('never stores the plaintext password', async () => {
    const plain = 'TestPassw0rd!';
    const hash = await hashPassword(plain);
    expect(hash).not.toContain(plain);
    expect(hash.startsWith('$2')).toBe(true);
    expect(hash.length).toBeGreaterThan(50);
  });

  it('verifies correct and rejects incorrect passwords', async () => {
    const hash = await hashPassword('TestPassw0rd!');
    await expect(verifyPassword('TestPassw0rd!', hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPassw0rd!', hash)).resolves.toBe(false);
  });

  it('returns false without leaking errors for missing hashes', async () => {
    await expect(verifyPassword('anything', null)).resolves.toBe(false);
    await expect(verifyPassword('anything', 'invalid-hash')).resolves.toBe(false);
  });

  it('detects cost-factor changes for transparent rehashing', async () => {
    const hash = await hashPassword('TestPassw0rd!');
    expect(needsRehash(hash)).toBe(false);
    expect(needsRehash('not-a-bcrypt-hash')).toBe(true);
  });
});

describe('CSRF token utilities', () => {
  it('generates unique, sufficiently long tokens', () => {
    const first = generateToken();
    const second = generateToken();
    expect(first).not.toBe(second);
    expect(first).toHaveLength(64);
  });

  it('compares tokens safely', () => {
    const token = generateToken();
    expect(tokensMatch(token, token)).toBe(true);
    expect(tokensMatch(token, generateToken())).toBe(false);
    expect(tokensMatch('', '')).toBe(false);
    expect(tokensMatch(null, token)).toBe(false);
  });
});
