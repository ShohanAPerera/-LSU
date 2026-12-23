# LSU Sri Lanka RBAC Firestore Security Specification

## 1. Data Invariants
1. **Allowlist-Only Staff Access**: No public sign-up exists; only verified emails present in `staffUsers` with `isBlocked == false` can access staff functionality.
2. **Self-Protection Invariant**: An `admin` cannot block (`isBlocked: true`) or demote (`role != 'admin'`) or delete their own `staffUsers` record.
3. **Role Isolation**: `shop_owner` may only manage `products`; `editor` may only manage `articles`; neither can access `staffUsers` or the other's domain.
4. **Public Read-Only Boundary**: Unauthenticated visitors can only read `articles` with `isPublished == true` and `products` with `isActive == true`, and cannot write to any collection.

## 2. The "Dirty Dozen" Payloads
1. **Public Self-Registration**: Unauthenticated or non-allowlisted user tries `CREATE staffUsers/{id}`.
2. **Unverified Email Bypass**: Attacker with `email_verified == false` tries to access `staffUsers` or mutate `articles`/`products`.
3. **Blocked Staff Mutation**: Staff user with `isBlocked == true` attempts to create or update an article or product.
4. **Admin Self-Demotion**: Admin updates own `staffUsers` doc to `role: 'editor'`.
5. **Admin Self-Block**: Admin updates own `staffUsers` doc to `isBlocked: true`.
6. **Editor Cross-Domain Write**: `editor` attempts `CREATE products/{id}` or `DELETE products/{id}`.
7. **Shop Owner Cross-Domain Write**: `shop_owner` attempts `CREATE articles/{id}` or `UPDATE staffUsers/{id}`.
8. **Draft Article Leakage**: Visitor runs `GET` or unscoped `LIST` on `articles` with `isPublished == false`.
9. **Inactive Product Leakage**: Visitor runs `GET` or unscoped `LIST` on `products` with `isActive == false`.
10. **Shadow Field Injection**: Editor injects `approvedByAdmin: true` into `articles/{id}` (blocked by `keys().hasOnly()`).
11. **ID Poisoning**: Write with >128 char or special-character doc ID rejected by `isValidId()`.
12. **Author Impersonation**: Staff member creates `articles/{id}` with `authorId != request.auth.uid`.
