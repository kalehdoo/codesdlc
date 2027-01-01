---
id: CDR-M1T6YB
title: Export customer records as CSV
status: accepted
created_at: 2026-12-20T10:10:00.000-05:00
updated_at: 2026-12-20T16:10:00.000-05:00
version: 1
change_request: CR-7K3F9Q
---

# CDR-M1T6YB: Export customer records as CSV

## Context

CR-7K3F9Q requests an offline customer list for support staff.

## Decision

Provide a CSV download from the existing customer list. Reuse current authorization and do not introduce a new export service in this change.

## Consequences

The export follows the visible list's filters. JSON export is deferred.
