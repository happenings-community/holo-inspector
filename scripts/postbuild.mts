/**
 * After tsc: copies the page next to the compiled server, gives the built
 * command a plain node shebang (compiled output needs no type-stripping flag)
 * and makes it executable.
 */
import { chmodSync, cpSync, readFileSync, writeFileSync } from 'node:fs';

cpSync('src/page', 'dist/src/page', { recursive: true });

const bin = 'dist/bin/holo-inspector.mjs';
writeFileSync(bin, readFileSync(bin, 'utf8').replace(/^#!.*\n/, '#!/usr/bin/env node\n'));
chmodSync(bin, 0o755);
