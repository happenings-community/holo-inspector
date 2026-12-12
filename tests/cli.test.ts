import { describe, expect, it } from 'bun:test';
import { adapterFromModule, HELP, openCommand, parseCommand, parsePortList } from '../src/cli.mts';

describe('parseCommand', () => {
  it('reads the admin ports as a comma list, in order, with the defaults for the rest', () => {
    expect(parseCommand(['--admin', '41001,41002'])).toEqual({ kind: 'run', admin: [41001, 41002], adapter: null, port: null, open: true, demo: false });
  });

  it('reads --adapter, --port and --no-open', () => {
    expect(parseCommand(['--admin', '41001', '--adapter', './inspector.config.ts', '--port', '8765', '--no-open'])).toEqual({
      kind: 'run',
      admin: [41001],
      adapter: './inspector.config.ts',
      port: 8765,
      open: false,
      demo: false
    });
  });

  it('answers --help and -h with the help, before anything else is checked', () => {
    expect(parseCommand(['--help'])).toEqual({ kind: 'help' });
    expect(parseCommand(['-h', '--admin', 'x'])).toEqual({ kind: 'help' });
    expect(HELP).toContain('--admin <ports>');
  });

  it('refuses a missing or malformed --admin, a bad --port, an unknown flag and a stray word', () => {
    for (const argv of [[], ['--admin', ''], ['--admin', '41001,x'], ['--admin', '70000'], ['--admin', '41001', '--port', 'abc'], ['--admin', '41001', '--port', '0'], ['--admin', '41001', '--bogus'], ['--admin', '41001', 'extra']]) {
      expect(parseCommand(argv).kind).toBe('error');
    }
  });
});

describe('parseCommand --demo', () => {
  it('needs no admin port and runs on the bundled data', () => {
    expect(parseCommand(['--demo'])).toEqual({ kind: 'run', admin: [], adapter: null, port: null, open: true, demo: true });
    expect(parseCommand(['--demo', '--port', '8765', '--no-open'])).toEqual({ kind: 'run', admin: [], adapter: null, port: 8765, open: false, demo: true });
  });

  it('refuses to be combined with --admin or --adapter, and still checks --port', () => {
    for (const argv of [['--demo', '--admin', '41001'], ['--demo', '--adapter', 'a.ts'], ['--demo', '--port', 'x']]) {
      expect(parseCommand(argv).kind).toBe('error');
    }
    expect(HELP).toContain('--demo');
  });
});

describe('parsePortList', () => {
  it('reads the comma-separated admin ports, in order', () => {
    expect(parsePortList('41001,41002')).toEqual([41001, 41002]);
    expect(parsePortList(' 41001 , 41002 ')).toEqual([41001, 41002]);
  });

  it('is empty when unset, and refuses anything that is not a port', () => {
    expect(parsePortList(undefined)).toEqual([]);
    expect(parsePortList('')).toEqual([]);
    expect(() => parsePortList('41001,x')).toThrow('--admin');
    expect(() => parsePortList('70000')).toThrow('--admin');
  });
});

describe('openCommand', () => {
  it('opens a URL with the platform opener, or not at all where there is none', () => {
    expect(openCommand('linux')).toEqual(['xdg-open']);
    expect(openCommand('darwin')).toEqual(['open']);
    expect(openCommand('win32')).toEqual(['cmd', '/c', 'start', '']);
    expect(openCommand('aix')).toBeNull();
  });
});

describe('adapterFromModule', () => {
  it('takes the default export, or a named adapter, and fills in the generic zomeNames', () => {
    const roles = { main: { label: 'Main' } };
    expect(adapterFromModule({ default: { title: 'T', roles } }, 'a.ts').zomeNames('z')).toBeNull();
    expect(adapterFromModule({ adapter: { title: 'T', roles } }, 'a.ts').title).toBe('T');
    expect(adapterFromModule({ title: 'JSON', roles }, 'a.json').roles).toEqual(roles);
  });

  it('keeps the adapter\'s own zomeNames', () => {
    const zomeNames = () => ({ entries: ['A'], links: [] });
    expect(adapterFromModule({ default: { title: 'T', roles: {}, zomeNames } }, 'a.ts').zomeNames('z')).toEqual({ entries: ['A'], links: [] });
  });

  it('refuses a module that is not an adapter', () => {
    expect(() => adapterFromModule({ default: { roles: {} } }, 'a.ts')).toThrow('InspectorAdapter');
    expect(() => adapterFromModule({ default: { title: 'T', roles: {}, zomeNames: 3 } }, 'a.ts')).toThrow('zomeNames');
    expect(() => adapterFromModule(null, 'a.ts')).toThrow('InspectorAdapter');
  });
});
