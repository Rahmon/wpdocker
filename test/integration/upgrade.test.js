'use strict';

const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('fs');
const { tmpdir } = require('os');
const { join } = require('path');

const mockSpinner = { info: jest.fn(), succeed: jest.fn(), warn: jest.fn() };
jest.mock('../../src/utils/make-spinner', () => () => mockSpinner);
jest.mock('../../src/utils/display-error', () => (message) => {
	throw new Error(message);
});
jest.mock('../../src/environment', () => ({ start: jest.fn(), stop: jest.fn() }));

const envUtils = require('../../src/env-utils');
const { start } = require('../../src/environment');
const { readYaml } = require('../../src/utils/yaml');
const { handler } = require('../../src/commands/upgrade');

const COMMAND = ['bash', '/opt/wpdocker/start.sh'];
const VOLUME = './config/loopback:/opt/wpdocker:cached';

describe('upgrade', () => {
	let dir;
	let composeFile;

	const phpfpm = () => readYaml(composeFile).services.phpfpm;
	const writeCompose = (extra = '') =>
		writeFileSync(
			composeFile,
			`version: '2.2'
services:
  phpfpm:
    image: '10up/wp-php-fpm-dev:8.3-ubuntu'
${extra}    volumes:
      - './wordpress:/var/www/html:cached'
`,
		);

	beforeEach(() => {
		jest.clearAllMocks();
		dir = mkdtempSync(join(tmpdir(), 'wpdocker-upgrade-'));
		composeFile = join(dir, 'docker-compose.yml');
		jest.spyOn(envUtils, 'resolveEnvironment').mockResolvedValue('foo.test');
		jest.spyOn(envUtils, 'getPathOrError').mockResolvedValue(dir);
	});

	afterEach(() => {
		jest.restoreAllMocks();
		rmSync(dir, { recursive: true, force: true });
	});

	it('adds the forwarder without touching the other config files', async () => {
		writeCompose();
		mkdirSync(join(dir, 'config', 'nginx'), { recursive: true });
		const nginxConfig = join(dir, 'config', 'nginx', 'server.conf');
		writeFileSync(nginxConfig, '# customized');

		await handler({ env: 'foo.test' });

		expect(phpfpm().command).toEqual(COMMAND);
		expect(phpfpm().volumes).toContain(VOLUME);
		for (const file of ['start.sh', 'forward.pl']) {
			expect(readFileSync(join(dir, 'config', 'loopback', file), 'utf-8')).toBe(
				readFileSync(join(envUtils.srcPath, 'config', 'loopback', file), 'utf-8'),
			);
		}
		expect(readFileSync(nginxConfig, 'utf-8')).toBe('# customized');
		expect(existsSync(join(dir, 'config', 'php-fpm'))).toBe(false);
		expect(mockSpinner.warn).not.toHaveBeenCalled();
		expect(start).toHaveBeenCalledTimes(1);
	});

	it('removes the obsolete version attribute', async () => {
		writeCompose();
		await handler({ env: 'foo.test' });
		expect(readYaml(composeFile)).not.toHaveProperty('version');
	});

	it('does not add duplicates when it runs twice', async () => {
		writeCompose();
		await handler({ env: 'foo.test' });
		const first = readFileSync(composeFile, 'utf-8');
		await handler({ env: 'foo.test' });
		expect(readFileSync(composeFile, 'utf-8')).toBe(first);
	});

	it.each([false, true])('keeps a custom command and warns (verbose: %s)', async (verbose) => {
		const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
		jest.spyOn(console, 'log').mockImplementation(() => {});
		writeCompose("    command: 'php-fpm -F'\n");

		await handler({ env: 'foo.test', verbose });

		expect(phpfpm().command).toBe('php-fpm -F');
		expect(phpfpm().volumes).not.toContain(VOLUME);
		expect(existsSync(join(dir, 'config', 'loopback'))).toBe(false);
		const warn = verbose ? consoleError : mockSpinner.warn;
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][0]).toContain('forwarder was not added');
		expect(start).toHaveBeenCalledTimes(1);
	});
});
