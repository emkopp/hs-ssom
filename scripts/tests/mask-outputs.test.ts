// Before the release job publishes and tests dev, its log is told to hide dev's own values,
// which error messages of the AWS CLI, curl, or the browser could quote.
import { describe, expect, it } from 'vitest';
import { maskCommands } from '../mask-outputs.ts';

const outputs = {
  region: { value: 'us-east-2' },
  sign_up: { value: 'closed' },
  web_bucket: { value: 'made-up-web-bucket' },
  distribution_id: { value: 'ABCDEFGHIJKLM1' },
  assigned_url: { value: 'https://d1234abcd.cloudfront.net' },
  domain_url: { value: '' },
  user_pool_id: { value: 'us-east-2_MadeUp123' },
};

describe('masking the outputs', () => {
  it('masks every value, and the host of an address, but not public settings', () => {
    expect(maskCommands(outputs)).toEqual([
      '::add-mask::made-up-web-bucket',
      '::add-mask::ABCDEFGHIJKLM1',
      '::add-mask::https://d1234abcd.cloudfront.net',
      '::add-mask::d1234abcd.cloudfront.net',
      '::add-mask::us-east-2_MadeUp123',
    ]);
  });

  it('escapes what a workflow command treats as special', () => {
    expect(maskCommands({ a: { value: 'one%two\nthree' } })).toEqual([
      '::add-mask::one%25two%0Athree',
    ]);
  });

  it('stops on a value that is not text, which it could not hide', () => {
    for (const value of [1, true, null, ['made-up'], { id: 'made-up' }]) {
      expect(() => maskCommands({ ...outputs, other: { value } })).toThrow('is not text');
    }
  });

  it('fails when there is nothing to mask, so that nothing is printed unmasked', () => {
    expect(() => maskCommands({})).toThrow();
    expect(() => maskCommands({ region: { value: 'us-east-2' } })).toThrow();
  });
});
