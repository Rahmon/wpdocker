'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const mockConfig = { getGlobalDirectory: jest.fn() };

jest.mock('../../src/configure', () => mockConfig);
jest.mock('../../src/env-utils', () => ({}));
jest.mock('../../src/utils/docker-compose', () => ({}));
jest.mock('../../src/utils/make-docker', () => jest.fn());
jest.mock('netcat/client', () => jest.fn());

const OLD_COMMAND = '-A /test/10.0.0.3 --log-facility=-';
const NEW_COMMAND = '-A /test/10.0.0.3 -A /localhost/10.0.0.3 --log-facility=-';

// The other `dns` and `command` keys must not be edited.
const makeCompose = (command) => `version: '2.4'
# my own comment, with an accent: é
services:
  mysql:
    image: mariadb:10.3   # do not upgrade
    dns:
      - 10.0.0.2
    command: ${OLD_COMMAND}

  dns:
    image: 4km3/dnsmasq
    # command: -A /localhost/10.0.0.3
    command: ${command}
    networks:
      wplocaldocker:
        ipv4_address: 10.0.0.2
  other:
    command: ${OLD_COMMAND}
volumes:
    mysqlData:
`;

let dir;
let file;
let gateway;
let spinner;

beforeEach(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wpdocker-dns-'));
	file = path.join(dir, 'docker-compose.yml');
	mockConfig.getGlobalDirectory.mockReturnValue(dir);
	spinner = { warn: jest.fn() };

	// The module warns once, so each test needs a fresh copy.
	jest.resetModules();
	gateway = require('../../src/gateway');
});

afterEach(() => {
	jest.restoreAllMocks();
	fs.rmSync(dir, { recursive: true, force: true });
});

describe('ensureLocalhostDns', () => {
	it('adds the rule and leaves the rest of the file as it was', () => {
		fs.writeFileSync(file, makeCompose(OLD_COMMAND));
		gateway.ensureLocalhostDns(['foo.test', 'foo.localhost'], spinner);

		expect(fs.readFileSync(file, 'utf8')).toBe(makeCompose(NEW_COMMAND));
		expect(spinner.warn).not.toHaveBeenCalled();
	});

	it('keeps CRLF line endings and bytes that are not valid UTF-8', () => {
		const toBytes = (command) =>
			Buffer.concat([
				Buffer.from([0x23, 0xff, 0xfe, 0x0d, 0x0a]),
				Buffer.from(makeCompose(command).replace(/\n/g, '\r\n')),
			]);
		fs.writeFileSync(file, toBytes(OLD_COMMAND));
		gateway.ensureLocalhostDns(['foo.localhost'], spinner);

		expect(fs.readFileSync(file).equals(toBytes(NEW_COMMAND))).toBe(true);
	});

	it('updates the default file of older versions to the current command', () => {
		const current = fs.readFileSync(
			path.join(__dirname, '../../global/docker-compose.yml'),
			'utf8',
		);
		fs.writeFileSync(file, current.replace(NEW_COMMAND, OLD_COMMAND));
		gateway.ensureLocalhostDns(['foo.localhost'], spinner);

		expect(fs.readFileSync(file, 'utf8')).toBe(current);
	});

	it('does not write the file again on a second run', () => {
		fs.writeFileSync(file, makeCompose(OLD_COMMAND));
		gateway.ensureLocalhostDns(['foo.localhost'], spinner);
		const write = jest.spyOn(fs, 'writeFileSync');
		gateway.ensureLocalhostDns(['foo.localhost'], spinner);

		expect(write).not.toHaveBeenCalled();
		expect(fs.readFileSync(file, 'utf8')).toBe(makeCompose(NEW_COMMAND));
		expect(spinner.warn).not.toHaveBeenCalled();
	});

	it.each([
		'-A /localhost/10.0.0.3 -A /test/10.0.0.3 --log-queries',
		'-A /localhost/test/10.0.0.3',
		'["-A", "/localhost/10.0.0.3"]',
	])('accepts a customized command that already has the rule: %s', (command) => {
		fs.writeFileSync(file, makeCompose(command));
		gateway.ensureLocalhostDns(['foo.localhost'], spinner);

		expect(fs.readFileSync(file, 'utf8')).toBe(makeCompose(command));
		expect(spinner.warn).not.toHaveBeenCalled();
	});

	it.each([
		`${OLD_COMMAND} --log-queries`,
		'-A /localhost/127.0.0.1 -A /test/10.0.0.3',
		'\n      - -A\n      - /test/10.0.0.3',
	])('leaves a customized command alone and warns once: %s', (command) => {
		fs.writeFileSync(file, makeCompose(command));
		gateway.ensureLocalhostDns(['foo.localhost'], spinner);
		gateway.ensureLocalhostDns(['foo.localhost'], spinner);

		expect(fs.readFileSync(file, 'utf8')).toBe(makeCompose(command));
		expect(spinner.warn).toHaveBeenCalledTimes(1);
		expect(spinner.warn).toHaveBeenCalledWith(
			expect.stringContaining('"-A /localhost/10.0.0.3"'),
		);
	});

	it('warns on the console when no spinner is provided', () => {
		const error = jest.spyOn(console, 'error').mockImplementation(() => {});
		fs.writeFileSync(file, makeCompose('--log-queries'));
		gateway.ensureLocalhostDns(['foo.localhost']);

		expect(error).toHaveBeenCalledWith(expect.stringContaining('-A /localhost/10.0.0.3'));
	});

	it('does nothing when the file does not exist', () => {
		gateway.ensureLocalhostDns(['foo.localhost'], spinner);

		expect(fs.existsSync(file)).toBe(false);
		expect(spinner.warn).not.toHaveBeenCalled();
	});

	it.each([[['foo.test', 'www.foo.test']], [['localhost']], [[]]])(
		'does not edit the file for %j',
		(hosts) => {
			fs.writeFileSync(file, makeCompose(OLD_COMMAND));
			gateway.ensureLocalhostDns(hosts, spinner);

			expect(fs.readFileSync(file, 'utf8')).toBe(makeCompose(OLD_COMMAND));
		},
	);
});
