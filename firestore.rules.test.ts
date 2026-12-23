export interface RuleTestCase {
  id: number;
  name: string;
  collection: 'staffUsers' | 'articles' | 'products';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const dirtyDozenTests: RuleTestCase[] = [
  {
    id: 1,
    name: 'Public Self-Registration',
    collection: 'staffUsers',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin or public user cannot create a staffUsers record.',
  },
  {
    id: 2,
    name: 'Unverified Email Bypass',
    collection: 'articles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User with email_verified == false is rejected.',
  },
  {
    id: 3,
    name: 'Blocked Staff Mutation',
    collection: 'products',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Blocked staff member is denied write access.',
  },
  {
    id: 4,
    name: 'Admin Self-Demotion',
    collection: 'staffUsers',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Admin cannot change their own role away from admin.',
  },
  {
    id: 5,
    name: 'Admin Self-Block',
    collection: 'staffUsers',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Admin cannot set isBlocked: true on their own staff record.',
  },
  {
    id: 6,
    name: 'Editor Cross-Domain Write',
    collection: 'products',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Editor cannot create or modify shop products.',
  },
  {
    id: 7,
    name: 'Shop Owner Cross-Domain Write',
    collection: 'articles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Shop owner cannot create or publish news articles.',
  },
  {
    id: 8,
    name: 'Draft Article Leakage',
    collection: 'articles',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Public visitor cannot read unpublished draft articles.',
  },
  {
    id: 9,
    name: 'Inactive Product Leakage',
    collection: 'products',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Public visitor cannot read inactive products.',
  },
  {
    id: 10,
    name: 'Shadow Field Injection',
    collection: 'articles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Extra undeclared fields are rejected by keys().hasOnly().',
  },
  {
    id: 11,
    name: 'ID Poisoning',
    collection: 'products',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Malformed or oversized document IDs fail isValidId().',
  },
  {
    id: 12,
    name: 'Author Impersonation',
    collection: 'articles',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Staff member cannot forge authorId != request.auth.uid.',
  },
];
