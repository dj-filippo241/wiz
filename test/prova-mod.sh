#!/bin/bash
# Punto 12 della revisione del 23/12. Il modulo «claude-code» è finto: nessun comando parte davvero.
cd "$(dirname "$0")" && HOME=$(mktemp -d -t wiz-mod) exec bun test ./mod-permesso.test.ts
