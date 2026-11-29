import { describe, expect, it } from 'vitest';
import { assertLocalEndpoint, localTables } from '../local-tables.ts';

describe('assertLocalEndpoint', () => {
  it.each(['http://127.0.0.1:8000', 'http://localhost:8000', 'http://[::1]:8000'])(
    'accepts the local address %s',
    (endpoint) => {
      expect(() => assertLocalEndpoint(endpoint)).not.toThrow();
    },
  );

  it.each([
    'https://dynamodb.us-east-2.amazonaws.com',
    'http://localhost.example.com:8000',
    'http://127.0.0.1.example.com:8000',
    'http://localhost@example.com:8000',
    'http://10.0.0.5:8000',
  ])('refuses the non-local address %s', (endpoint) => {
    expect(() => assertLocalEndpoint(endpoint)).toThrow(/local/i);
  });

  it('refuses text that is not an address', () => {
    expect(() => assertLocalEndpoint('')).toThrow();
  });
});

describe('localTables', () => {
  const byName = new Map(localTables.map((table) => [table.TableName, table]));

  it('keys notes by userId and sk', () => {
    expect(byName.get('hs-ssom-local-notes')?.KeySchema).toEqual([
      { AttributeName: 'userId', KeyType: 'HASH' },
      { AttributeName: 'sk', KeyType: 'RANGE' },
    ]);
  });

  it('keys approved emails by email only', () => {
    expect(byName.get('hs-ssom-local-approved-emails')?.KeySchema).toEqual([
      { AttributeName: 'email', KeyType: 'HASH' },
    ]);
  });

  it('declares exactly the key attributes, all strings, with on-demand billing and no GSI', () => {
    for (const table of localTables) {
      expect(table.AttributeDefinitions).toEqual(
        table.KeySchema?.map((key) => ({ AttributeName: key.AttributeName, AttributeType: 'S' })),
      );
      expect(table.BillingMode).toBe('PAY_PER_REQUEST');
      expect(table.GlobalSecondaryIndexes).toBeUndefined();
    }
  });
});
