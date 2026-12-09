import {describe, expect, it} from 'vitest';
import {googlePhotoUrl, shouldSyncGoogle} from '../src/profile-rules';

const PIC = 'https://lh3.googleusercontent.com/a/ACg8ocJxyz123=s96-c';

describe('googlePhotoUrl', () => {
  it('asks Google for a 512px square', () => {
    expect(googlePhotoUrl(PIC)).toBe('https://lh3.googleusercontent.com/a/ACg8ocJxyz123=s512-c-rj');
    expect(googlePhotoUrl('https://lh3.googleusercontent.com/a/ACg8ocJxyz123')).toBe('https://lh3.googleusercontent.com/a/ACg8ocJxyz123=s512-c-rj');
  });
  it('only ever fetches from Google’s image host over https', () => {
    expect(googlePhotoUrl('https://evil.example/a.jpg')).toBeNull();
    expect(googlePhotoUrl('https://googleusercontent.com.evil.example/a')).toBeNull();
    expect(googlePhotoUrl('http://lh3.googleusercontent.com/a/x')).toBeNull();
    expect(googlePhotoUrl('not a url')).toBeNull();
    expect(googlePhotoUrl(null)).toBeNull();
  });
});

describe('shouldSyncGoogle (owner, Dec 10: never overwrite an upload)', () => {
  it('copies the Google photo for someone with no profile yet', () => expect(shouldSyncGoogle(PIC, null)).toBe(true));
  it('copies it when no photo was ever set', () => expect(shouldSyncGoogle(PIC, {avatarSource: null, googlePicture: null})).toBe(true));
  it('never replaces an uploaded photo', () => expect(shouldSyncGoogle(PIC, {avatarSource: 'upload', googlePicture: null})).toBe(false));
  it('respects a photo removed on purpose', () => expect(shouldSyncGoogle(PIC, {avatarSource: 'none', googlePicture: PIC})).toBe(false));
  it('refreshes a Google photo when Google’s picture changed', () => {
    expect(shouldSyncGoogle(PIC, {avatarSource: 'google', googlePicture: 'https://lh3.googleusercontent.com/a/old=s96-c'})).toBe(true);
  });
  it('does nothing when this picture was already copied or already tried', () => {
    expect(shouldSyncGoogle(PIC, {avatarSource: 'google', googlePicture: PIC})).toBe(false);
    expect(shouldSyncGoogle(PIC, {avatarSource: null, googlePicture: PIC})).toBe(false);
  });
  it('does nothing without a Google picture', () => expect(shouldSyncGoogle(null, null)).toBe(false));
});
