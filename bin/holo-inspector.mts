#!/usr/bin/env -S node --experimental-strip-types --disable-warning=ExperimentalWarning
/**
 * holo-inspector: serves the conductor inspector on 127.0.0.1, prints its URL
 * and opens it. Runs under Node, not Bun: @holochain/client's AdminWebsocket
 * handshake fails under Bun ("Expected 101"). The conductors are connected on
 * the page's first request after they are up, so this can start beside them.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { genericAdapter, type InspectorAdapter } from '../src/adapter.mts';
import { urlsToOpen } from '../src/capture.mts';
import { adapterFromModule, HELP, openCommand, parseCommand } from '../src/cli.mts';
import { serveDemo } from '../src/demo.mts';
import { serveInspector, whenListening } from '../src/server.mts';

const freePort = () =>
  new Promise<number>((resolvePort, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => (typeof addr === 'object' && addr ? resolvePort(addr.port) : reject(new Error('no port'))));
    });
  });

async function loadAdapter(file: string | null): Promise<InspectorAdapter> {
  if (!file) return genericAdapter;
  const path = resolve(file);
  const mod = path.endsWith('.json') ? JSON.parse(readFileSync(path, 'utf8')) : await import(pathToFileURL(path).href);
  return adapterFromModule(mod, file);
}

const command = parseCommand(process.argv.slice(2));
if (command.kind === 'help') {
  console.log(HELP);
} else if (command.kind === 'error') {
  console.error(`holo-inspector: ${command.message}\nRun holo-inspector --help for usage.`);
  process.exitCode = 1;
} else {
  try {
    const port = command.port ?? (await freePort());
    const server = command.demo ? serveDemo(port) : serveInspector(command.admin, port, await loadAdapter(command.adapter));
    await whenListening(server, port);
    const url = `http://localhost:${port}/`;
    console.log(`[holo-inspector] ${url}  (${command.demo ? 'demo data, no conductor' : `conductors on admin ports ${command.admin.join(', ')}`})`);
    const opener = openCommand(process.platform);
    for (const u of opener && command.open ? urlsToOpen([], url, process.env) : []) {
      const [cmd, ...args] = opener!;
      const child = spawn(cmd, [...args, u], { detached: true, stdio: 'ignore' });
      child.on('error', () => console.log(`[holo-inspector] could not open ${u}; open it by hand`));
      child.unref();
    }
  } catch (e) {
    console.error(`holo-inspector: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  }
}
