'use strict';

const { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('fs');
const { tmpdir } = require('os');
const { join } = require('path');
const { spawnSync } = require('child_process');

const fsExtra = require('fs-extra');

const { srcPath } = require('../../../src/env-utils');
const makeCopyConfigs = require('../../../src/commands/create/copy-configs');

const source = join(srcPath, 'config', 'loopback');

describe('loopback forwarder files', () => {
	let dir;

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'wpdocker-loopback-'));
	});

	afterEach(() => {
		rmSync(dir, { recursive: true, force: true });
	});

	it('are copied into a new site', async () => {
		const spinner = { succeed: jest.fn() };
		const copyConfigs = makeCopyConfigs(spinner, { copy: fsExtra.copy });
		await copyConfigs({ paths: { '/': dir }, domain: 'foo.localhost' });

		for (const file of ['start.sh', 'forward.pl']) {
			const copied = join(dir, 'config', 'loopback', file);
			expect(existsSync(copied)).toBe(true);
			expect(readFileSync(copied, 'utf-8')).toBe(readFileSync(join(source, file), 'utf-8'));
		}
	});

	it('start PHP when perl is not available', () => {
		// `/entrypoint-dev.sh` exists only in the container image.
		const entrypoint = join(dir, 'entrypoint.sh');
		writeFileSync(entrypoint, '#!/bin/bash\necho "php started"\n', { mode: 0o755 });
		const script = readFileSync(join(source, 'start.sh'), 'utf-8');
		expect(script).toContain('exec /entrypoint-dev.sh');

		const start = join(dir, 'start.sh');
		writeFileSync(start, script.replace('/entrypoint-dev.sh', entrypoint));

		const result = spawnSync('/bin/bash', [start], {
			env: { PATH: dir },
			encoding: 'utf-8',
			timeout: 5000,
		});
		expect(result.stderr).toBe('');
		expect(result.stdout).toBe('php started\n');
		expect(result.status).toBe(0);
	});
});
