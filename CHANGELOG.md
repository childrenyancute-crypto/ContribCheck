# Changes

## 0.4.0 · MoonBit project workflow and interface

- Moved manuscript records, participant details, invitations, order proposals, version checks, receipt handling and export checks into MoonBit.
- Moved owner and co-author views, approval forms, action rules and bilingual checker results into MoonBit. Kept the existing styles and the 12-step offline tour.
- Retained the 0.3.0 project and receipt formats. Added regression tests for outstanding receipts, private fields and cancellation of changes.
- The optional collaboration service and lightweight public form still use JavaScript. Online collection remains experimental.

## 0.3.0 · Offline workflow and interactive tour

- Added a self-contained 12-step walkthrough with a fictional team, a disputed author order, separate approvals and six LaTeX formats.
- Added an optional Mac workspace with local project storage. **Online collection is experimental**. The free relay can throttle, time out or rotate its address. Private links do not verify identity. Offline review files remain available.

- Split submission management from each co-author’s personal form. Owners can preview an invitation without responding on anyone’s behalf.
- Replaced reusable academic cards with per-manuscript data collection. Existing downloaded files are untouched.
- Added Chinese and English interfaces with serif titles, line dividers and conditional required markers.

- Added single-author invitations, email verification, revocation, live progress, and a loopback rehearsal with a simulated inbox.
- Added private ordering rounds with grouped alternatives, optional participation, an alphabetical fallback, and named final approval.

## 0.2.0 · included in 0.3

- Added reusable academic cards, offline author pages, versioned receipts, separate byline and contribution checks, and review of profile changes.
- Added copyable author and contribution blocks plus example documents for six LaTeX templates.

## 0.1.0

- Added CSV and TSV import with physical line numbers, 14 CRediT roles and UUID lookup.
- Added stable contributor IDs, duplicate and namesake warnings, and blocking checks for incomplete or conflicting statements.
- Added per-person and per-role review, a draft comparison, and plain-text export.
- Added the offline browser demo, Node.js clients and reproducible test fixtures.
