# NÉVIX TV — Firebase Free staging (not deployed)

Target Firebase project: `nevix-tv-ea0af`. The existing production Render services and legacy Supabase credentials must not be modified until the owner approves the Free-only phase and the end-to-end release checks pass.

This integration adds Firebase email/password authentication, email verification, an own-only profile with atomic identity index, and a separate Free-only catalog authorization path. It does not grant or migrate Premium, administrator roles, existing profiles or legacy subscriptions. No private service-account key is needed. The account UI explicitly distinguishes previous accounts and new accounts. Cross-provider uniqueness cannot be checked until the legacy database is restored. Users cannot revise their submitted identity/profile through this client yet.

Run syntax checks and tests:
```sh
node --test nevix-api/firebase-catalog-auth.test.mjs nevix-web/firebase-profile.test.mjs
cd nevix-firebase-keyless
npm ci
npx firebase emulators:exec --only firestore --project demo-nevix-keyless "node --test rules.test.mjs"
```

Release gates: owner approval; confirm the exact Firebase project and rules are still deny-all; publish only the tested rules to that project, authorize the intended site origin; verify registration, email verification, profile, reset, protected catalog access and ads with a dedicated verified test account; confirm legacy billing and admin routes reject Firebase tokens; deploy only the exact tested NÉVIX branch/commit, monitor both Render services, and retain the previous commit for rollback. Do not modify any unrelated project. Existing data is not migrated by this implementation.
