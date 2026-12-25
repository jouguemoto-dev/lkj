# Security Specification — Cifras do Louvor (Open Repertoire Firestore)

## Architectural Context
The application explicitly operates as an **open, login-free worship chord repertoire** ("não colocar a tela de login nem de acesso, deixar sistema aberto"). Because there is no user authentication or PII stored, security rules focus strictly on **schema integrity, field-type & size enforcement, immutability of IDs/creation timestamps, server-time enforcement, and denial of shadow/ghost fields**.

## Data Invariants
1. All documents outside `/songs/{songId}` (and `/test/connection` read-only health check) are denied by default.
2. Every song document ID must match `^[a-zA-Z0-9_-]+$` and `1..128` characters, and `data.id == songId`.
3. Every song must contain all required fields and **only** the allowlisted fields defined in `firebase-blueprint.json` (no shadow fields).
4. `title` (`1..160`), `artist` (`0..120`), `group` (`1..60`), `originalKey` (`^[A-G][#b]?m?$`), `capo` (`int`, `0..11`), `content` (`1..100000`), `isFavorite` (`bool`), optional `referenceUrl` (`0..500`, `^https?://.+`), optional `isProgressionOnly` (`bool`).
5. `createdAt` and `updatedAt` must equal `request.time` on create; on update, `id` and `createdAt` are immutable and `updatedAt == request.time`.

## The "Dirty Dozen" Payloads (Rejected with `PERMISSION_DENIED`)
1. Writing to an unknown collection (e.g., `/admins/attacker`).
2. Creating a song with a shadow/ghost field (`{ ..., isAdmin: true }`).
3. Creating a song where `data.id != songId`.
4. Creating a song with oversized `songId` (> 128 chars) or invalid characters (`../hack`).
5. Creating a song with empty `title` (`""`) or oversized `title` (> 160 chars).
6. Creating a song with `content` exceeding `100000` characters (Denial of Wallet payload).
7. Creating a song with invalid `originalKey` (`"XYZ"`).
8. Creating a song with out-of-range or float `capo` (`capo: 15` or `capo: 1.5`).
9. Creating a song with `referenceUrl` using `javascript:alert(1)` instead of `http/https`.
10. Creating a song with a forged client `createdAt` timestamp not equal to `request.time`.
11. Updating a song attempting to mutate `createdAt` or `id`.
12. Updating a song with `updatedAt` not equal to `request.time` or injecting an unknown key.
