# Command line reference

```text
holo-inspector --admin <ports> [--adapter <file>] [--port <n>] [--no-open]
holo-inspector --demo [--port <n>] [--no-open]
```

The arguments are parsed by `parseCommand` in `src/cli.mts` and the process is started by `bin/holo-inspector.mts`.

## Flags

| Flag | Meaning | Default |
| --- | --- | --- |
| `--admin <ports>` | Admin ports of the conductors to read, comma separated, such as `41001,41002`. Spaces around a port are ignored. Required, unless `--demo`. | none |
| `--adapter <file>` | A TypeScript or JSON module exporting an `InspectorAdapter`. See [Adapters](adapters.md). | `genericAdapter` |
| `--port <n>` | The port to serve the page on, from 1 to 65535. | a free port, chosen by the operating system |
| `--no-open` | Print the URL and do not open the browser. | the browser opens |
| `--demo` | Serve the capture bundled with the package instead of reading conductors. The page carries a `demo data` badge. | off |
| `--help`, `-h` | Print the usage and exit. | |

## Rules

- A port in `--admin` must be an integer from 1 to 65535, or the command stops with `--admin must list port numbers`.
- Without `--demo`, `--admin` is required.
- `--demo` cannot be combined with `--admin` or `--adapter`: it serves bundled data with its own labels.
- `--help` wins over the other valid flags on the line.
- An unknown flag, or a stray word that is not a flag's value, is an error.

## Output

On success the command prints one line and keeps running until you stop it:

```text
[holo-inspector] http://localhost:41873/  (conductors on admin ports 41001, 41002)
```

With `--demo` the parenthesis reads `(demo data, no conductor)`.
The server listens on `127.0.0.1` only, and the URL it prints uses `localhost`.
The `Host` header must name `localhost`, `127.0.0.1` or `[::1]` on the listening port.
On `/api/` routes, an `Origin` header, if present, must use HTTP and one of those names on the same port.
Only port 80 can be omitted. Requests that fail these checks receive HTTP 403.

## Opening the browser

Unless `--no-open` is given, the command opens the URL with the platform's opener: `xdg-open` on Linux, `open` on macOS and `cmd /c start` on Windows.
On any other platform nothing is opened.
If the opener fails, the command prints `could not open <url>; open it by hand`.
Setting the environment variable `WEB_OPEN=0` also turns opening off.

## Exit behaviour

| Situation | Output | Exit code |
| --- | --- | --- |
| `--help` or `-h` | the usage, on standard output | 0 |
| a bad argument | `holo-inspector: <reason>` and `Run holo-inspector --help for usage.` on standard error | 1 |
| an adapter file that cannot be read or is not an adapter | `holo-inspector: <reason>` on standard error | 1 |
| a running server | the URL line; the process stays up | none until you stop it |

A conductor that is down does not stop the command.
Conductors are connected on the page's first request that needs them, and again after a connection drops.

## Programmatic use

The same server is available from code, from the package's exports:

- `holo-inspector` exports the adapter API (`InspectorAdapter`, `genericAdapter`, `configOf`, `roleLabel`, `zomeNamesFromSource`, `composeZomeNames`).
- `holo-inspector/hrea` exports hREA's type tables as a fragment.
- `holo-inspector/demo` exports `serveDemo(port)`, which starts the demo server and returns the Node `http.Server`.

`serveInspector(sources, port, adapter)` in `src/server.mts` starts the live server, and the command line calls it.
`sources` are admin ports or open `AdminWebsocket` objects.
It is not in the package's `exports` map yet, so only a checkout can import it.
