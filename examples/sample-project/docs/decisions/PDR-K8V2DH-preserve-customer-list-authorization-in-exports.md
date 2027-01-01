---
id: PDR-K8V2DH
title: Preserve customer-list authorization in exports
status: accepted
created_at: 2026-12-18T08:10:00.000-05:00
updated_at: 2026-12-18T16:10:00.000-05:00
version: 1
created_by: Engineering lead
---

# PDR-K8V2DH: Preserve customer-list authorization in exports

## Context

Export features can unintentionally expose records beyond the user's existing access.

## Decision

Exports of customer-list data must reuse the same authorization and filtering rules as the list view. A change-specific decision such as CDR-M1T6YB may choose an output format, but cannot weaken this project-wide rule.

## Consequences

Export routes need authorization regression coverage. Related change requests and specifications should reference PDR-K8V2DH when this rule applies.
