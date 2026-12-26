# Kisan Mitra Firestore Security Specification

## 1. Data Invariants
- Farmers may ONLY read, list, create, update, or delete records under their own `/farmers/{uid}` path.
- Farmers may NEVER read or list another farmer's profile, phone, diary, crop checks, loss reports, notifications, or `/officerAlerts`.
- `neighbourhoodSignals` NEVER contains PII (no name, phone, email, UID, or exact coordinates — only rounded `coarseLat`/`coarseLng` and `farmerAnonHash`).
- `/officerAlerts` can ONLY be read, listed, or updated by verified allow-listed officers (`request.auth.token.email_verified == true` matching officer allow-list or an existing document in `/officers/{uid}`).
- `/officers/{uid}` is read-only to clients; nobody can self-assign officer privileges.
- `addressTerm` is strictly restricted to `'bhai'`, `'behen'`, or `'kisan_ji'`.

## 2. Adversarial Payloads Verified Against Rules
1. Farmer A tries `get /farmers/farmerB` -> **PERMISSION_DENIED**.
2. Farmer A tries `list /officerAlerts` -> **PERMISSION_DENIED**.
3. Farmer A tries to create `/officers/farmerA` -> **PERMISSION_DENIED**.
4. Farmer A tries to inject `phone` into `/neighbourhoodSignals/s1` -> **PERMISSION_DENIED** (`hasOnly` rejects shadow field).
5. Unverified email matching officer email tries `list /officerAlerts` -> **PERMISSION_DENIED** (`email_verified == true` required).
6. Farmer A tries to change `addressTerm` to `'sweetheart'` -> **PERMISSION_DENIED** (enum allowlist).
7. Farmer A tries to inject a 10KB string into document ID `/farmers/farmerA/diary/<huge>` -> **PERMISSION_DENIED** (`isValidId` <= 128 chars).
8. Farmer A tries to spoof `ownerId` inside `/farmers/farmerA/lossReports/r1` -> **PERMISSION_DENIED**.
9. Farmer A tries to update `status` on `/officerAlerts/a1` -> **PERMISSION_DENIED**.
10. Farmer A tries to update `uid` or `phone` immutably on `/farmers/farmerA` -> **PERMISSION_DENIED**.
11. Unauthenticated user tries `read /farmers/farmerA` or `list /neighbourhoodSignals` -> **PERMISSION_DENIED**.
12. Farmer A tries to add extra shadow field `isOfficer: true` to `/farmers/farmerA` -> **PERMISSION_DENIED**.
