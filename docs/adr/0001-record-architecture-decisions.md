# 0001. Record architecture decisions

Status: Accepted

## Context
Several agents and people will change this repo. Choices about architecture, infrastructure and major libraries need a durable record that new contributors and agents read first. The repo keeps docs to a minimum: AGENTS.md, ADRs, and a short README. Tests are the rest of the documentation.

## Decision
- Record each significant decision as a short ADR in `adr/NNNN-title.md` with Context, Decision, Consequences, and a Status (Proposed, Accepted, Superseded by NNNN).
- An ADR is needed for: a new runtime dependency that shapes the architecture, a new port or package, a change to storage, auth or secrets, and anything that is hard to reverse.
- ADRs are immutable once Accepted. To change one, write a new ADR that supersedes it.
- AGENTS.md links the ADR index and states the rules every agent must follow.
- Version numbers in ADRs are the versions found when written; the lockfile is the truth.

## Consequences
- A small review cost for big decisions; none for small ones.
- Agents get the same context a human gets, from one folder.
