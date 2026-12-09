import {describe, expect, it} from 'vitest';
import {avatarTypeOf, avatarUrl, canSeeProfile, cleanDisplayName, initialsOf, shownName, sniffAvatar} from '../src/profile-rules';
import type {Membership} from '../src/company';

const m = (companyId: string | null, role: Membership['role'] = 'company_admin', status: Membership['status'] = 'active'): Membership => ({companyId, role, status});

describe('canSeeProfile (owner decision Dec 10: teammates only)', () => {
  it('lets people in the same company see each other', () => {
    expect(canSeeProfile([m('goldline')], [m('goldline', 'analyst')])).toBe(true);
  });
  it('never crosses companies', () => {
    expect(canSeeProfile([m('goldline')], [m('zoomy')])).toBe(false);
  });
  it('counts any shared company when someone holds several', () => {
    expect(canSeeProfile([m('zoomy'), m('goldline')], [m('goldline')])).toBe(true);
  });
  it('lets a Coop Admin see everyone (they grant roles to all of them)', () => {
    expect(canSeeProfile([m(null, 'coop_admin')], [m('zoomy')])).toBe(true);
  });
  it('does not treat two Coop Admin rows as a shared company', () => {
    expect(canSeeProfile([m('goldline')], [m(null, 'coop_admin')])).toBe(false);
  });
  it('ignores suspended memberships on either side', () => {
    expect(canSeeProfile([m('goldline', 'company_admin', 'suspended')], [m('goldline')])).toBe(false);
    expect(canSeeProfile([m('goldline')], [m('goldline', 'analyst', 'suspended')])).toBe(false);
    expect(canSeeProfile([m(null, 'coop_admin', 'suspended')], [m('zoomy')])).toBe(false);
  });
});

describe('cleanDisplayName', () => {
  it('trims and collapses spaces', () => expect(cleanDisplayName('  Lance   Amiel ')).toBe('Lance Amiel'));
  it('turns empty into null (use the Google name)', () => {
    expect(cleanDisplayName('   ')).toBeNull();
    expect(cleanDisplayName(null)).toBeNull();
  });
  it('refuses names over 60 characters', () => expect(() => cleanDisplayName('x'.repeat(61))).toThrow(/60/));
});

describe('sniffAvatar', () => {
  const bytes = (...s: number[]) => new Uint8Array(s);
  const ascii = (t: string) => [...t].map((c) => c.charCodeAt(0));
  it('knows WebP by its RIFF....WEBP header', () => expect(sniffAvatar(bytes(...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WEBP')))).toBe('image/webp'));
  it('knows JPEG by FF D8 FF', () => expect(sniffAvatar(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg'));
  it('refuses anything else, whatever it claims to be', () => {
    expect(sniffAvatar(bytes(0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0))).toBeNull(); // PNG
    expect(sniffAvatar(new TextEncoder().encode('<svg onload=alert(1)>'))).toBeNull();
  });
});

describe('names and faces', () => {
  it('prefers the display name, then Google, then the email', () => {
    expect(shownName({displayName: 'Lance', googleName: 'Lance Amiel Candelaria'})).toBe('Lance');
    expect(shownName({googleName: 'Lance Amiel Candelaria'})).toBe('Lance Amiel Candelaria');
    expect(shownName({email: 'justin@nichido.ph'})).toBe('justin');
  });
  it('keeps the header’s first-two-words initials', () => {
    expect(initialsOf('Lance Amiel Candelaria')).toBe('LA');
    expect(initialsOf('juan.dela-cruz@goldline.ph')).toBe('JD');
    expect(initialsOf('')).toBe('?');
  });
  it('only builds avatar URLs for real keys (no path tricks)', () => {
    const key = '123e4567-e89b-12d3-a456-426614174000.webp';
    expect(avatarUrl(key)).toBe(`/api/avatar/${key}`);
    expect(avatarUrl('../secret.webp')).toBeNull();
    expect(avatarUrl(null)).toBeNull();
    expect(avatarTypeOf(key.replace('.webp', '.jpg'))).toBe('image/jpeg');
  });
});
