# V17 active portfolio Worker reconciliation (offline only)

The repository's staged mobile integration is not an authoritative copy of the deployed portfolio Worker. Reconcile against the owner's exported **active** version, not an older GitHub snapshot. Preserve the original export privately; never commit it or generated output, and never provide API tokens.

1. Record the active deployment version ID and export its standalone source in the Cloudflare dashboard. Verify this association independently.
2. In a private local directory calculate SHA-256 (for example `sha256sum worker.txt` or PowerShell `Get-FileHash worker.txt -Algorithm SHA256`).
3. From this branch, with Node.js 24, run:
   `node scripts/reconcile-v17-active-worker.mjs /private/worker.txt EXPECTED_SHA256 /private/new-review-dir`
4. The helper rejects unknown or duplicate insertion anchors, unsupported source shapes, prepatched source, mismatched bytes and existing output directories. It checks that the exact input bytes can be reconstructed by undoing the additions, and syntax-checks a standalone bundle. Review the generated candidate privately. The manifest deliberately sets `activeVersionConfirmed: false` and `readyForDeployment: false`; source hash integrity does not prove deployment identity.
5. Run `node --test kr-mobile-*.test.mjs`. Review original versus staged behavior under the same mocks, the real active version, binding and schedule configuration (without secret values), and the separately deployed upstream KRX evidence source. Do not enable new flags before this review. Existing paths remain unchanged; the three additional private internal paths reject browser origins and default to disabled.
6. This change does not deploy or create any real-data write, change the Android collector, promote candidate bars, place orders, or prove that a future scheduled upload succeeded. Source-confirmed evidence is not a verified trading signal.

The script is intentionally limited to this known standalone Worker source shape. If it refuses a different active export, review that source manually rather than weakening its checks.
