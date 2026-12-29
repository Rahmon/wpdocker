'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const hostile = require('hostile');

const mockCompose = {
	down: jest.fn(),
	upAll: jest.fn(),
	pullAll: jest.fn(),
	isRunning: jest.fn(),
};

const mockGateway = {
	ensureLocalhostDns: jest.fn(),
	startGlobal: jest.fn(),
	stopGlobal: jest.fn(),
	restartGlobal: jest.fn(),
};

const mockDatabase = {
	deleteDatabase: jest.fn(),
};

const mockEnvUtils = {
	getPathOrError: jest.fn(),
	envPath: jest.fn(),
	envSlug: jest.fn(),
	getEnvHosts: jest.fn(),
	getAllEnvironments: jest.fn(),
};

const mockConfig = {
	get: jest.fn(),
	getSslCertsDirectory: jest.fn(),
};

const mockFsExtra = {
	remove: jest.fn(),
};

const mockInquirer = {
	prompt: jest.fn(),
};

const mockWhich = jest.fn();
const mockSudo = { exec: jest.fn() };

jest.mock('../../src/configure', () => mockConfig);
jest.mock('../../src/database', () => mockDatabase);
jest.mock('../../src/env-utils', () => mockEnvUtils);
jest.mock('../../src/gateway', () => mockGateway);
jest.mock('../../src/utils/docker-compose', () => mockCompose);
jest.mock('fs-extra', () => mockFsExtra);
jest.mock('inquirer', () => mockInquirer);
jest.mock('which', () => mockWhich);
jest.mock('@vscode/sudo-prompt', () => mockSudo);

const environment = require('../../src/environment');

function makeSpinner() {
	return {
		start: jest.fn(),
		succeed: jest.fn(),
		warn: jest.fn(),
	};
}

const ENV_NAME = 'mysite-test';
const ENV_PATH = '/sites/mysite-test';
const ENV_SLUG = 'mysite-test';
const ENV_HOSTS = ['mysite.test', 'www.mysite.test'];
const SSL_DIR = '/home/user/.wplocaldocker/global/ssl-certs';

beforeEach(() => {
	mockEnvUtils.getPathOrError.mockResolvedValue(ENV_PATH);
	mockEnvUtils.envPath.mockImplementation(async (env) => `/sites/${env}`);
	mockEnvUtils.envSlug.mockReturnValue(ENV_SLUG);
	mockEnvUtils.getEnvHosts.mockResolvedValue(ENV_HOSTS);
	mockEnvUtils.getAllEnvironments.mockResolvedValue([ENV_NAME]);
	mockGateway.startGlobal.mockResolvedValue();
	mockGateway.stopGlobal.mockResolvedValue();
	mockGateway.restartGlobal.mockResolvedValue();
	mockCompose.upAll.mockResolvedValue();
	mockCompose.down.mockResolvedValue();
	mockCompose.pullAll.mockResolvedValue();
	mockCompose.isRunning.mockResolvedValue(false);
	mockDatabase.deleteDatabase.mockResolvedValue();
	mockFsExtra.remove.mockResolvedValue();
	mockConfig.getSslCertsDirectory.mockResolvedValue(SSL_DIR);
	mockConfig.get.mockResolvedValue(false);
	mockInquirer.prompt.mockResolvedValue({ confirm: true });
	mockWhich.mockResolvedValue('/usr/local/bin/node');
	mockSudo.exec.mockImplementation((cmd, opts, cb) => cb(null, 'ok'));
});

describe('environment', () => {
	describe('start', () => {
		it('calls startGlobal and upAll without pulling when pull=false', async () => {
			const spinner = makeSpinner();
			await environment.start(ENV_NAME, spinner, false);

			expect(mockEnvUtils.getPathOrError).toHaveBeenCalledWith(ENV_NAME, spinner);
			expect(mockGateway.startGlobal).toHaveBeenCalledWith(spinner, false);
			expect(mockCompose.pullAll).not.toHaveBeenCalled();
			expect(mockCompose.upAll).toHaveBeenCalledWith({ cwd: ENV_PATH, log: false });
		});

		it('pulls images before upAll when pull=true', async () => {
			const spinner = makeSpinner();
			await environment.start(ENV_NAME, spinner, true);

			expect(mockCompose.pullAll).toHaveBeenCalledWith({ cwd: ENV_PATH, log: false });
			expect(mockCompose.upAll).toHaveBeenCalledWith({ cwd: ENV_PATH, log: false });
		});

		it('sets log=true when no spinner is provided', async () => {
			await environment.start(ENV_NAME, null, false);

			expect(mockCompose.upAll).toHaveBeenCalledWith({ cwd: ENV_PATH, log: true });
		});

		it('calls spinner.start and spinner.succeed', async () => {
			const spinner = makeSpinner();
			await environment.start(ENV_NAME, spinner, false);

			expect(spinner.start).toHaveBeenCalled();
			expect(spinner.succeed).toHaveBeenCalled();
		});
	});

	describe('stop', () => {
		it('calls compose.down with the env cwd', async () => {
			const spinner = makeSpinner();
			await environment.stop(ENV_NAME, spinner);

			expect(mockEnvUtils.getPathOrError).toHaveBeenCalledWith(ENV_NAME, spinner);
			expect(mockCompose.down).toHaveBeenCalledWith({ cwd: ENV_PATH, log: false });
		});

		it('sets log=true when no spinner is provided', async () => {
			await environment.stop(ENV_NAME, null);

			expect(mockCompose.down).toHaveBeenCalledWith({ cwd: ENV_PATH, log: true });
		});
	});

	describe('restart', () => {
		it('calls compose.down before upAll when isRunning=true', async () => {
			mockCompose.isRunning.mockResolvedValue(true);
			const callOrder = [];
			mockCompose.down.mockImplementation(() => {
				callOrder.push('down');
				return Promise.resolve();
			});
			mockCompose.upAll.mockImplementation(() => {
				callOrder.push('upAll');
				return Promise.resolve();
			});
			const spinner = makeSpinner();

			await environment.restart(ENV_NAME, spinner);

			expect(callOrder).toEqual(['down', 'upAll']);
		});

		it('skips compose.down when isRunning=false', async () => {
			mockCompose.isRunning.mockResolvedValue(false);
			const spinner = makeSpinner();
			await environment.restart(ENV_NAME, spinner);

			expect(mockCompose.down).not.toHaveBeenCalled();
			expect(mockCompose.upAll).toHaveBeenCalled();
		});

		it('calls startGlobal and then upAll', async () => {
			const spinner = makeSpinner();
			await environment.restart(ENV_NAME, spinner);

			expect(mockGateway.startGlobal).toHaveBeenCalledWith(spinner);
			expect(mockCompose.upAll).toHaveBeenCalledWith({ cwd: ENV_PATH, log: false });
		});
	});

	describe('deleteEnv', () => {
		it('returns early without removing anything when confirm=false', async () => {
			mockInquirer.prompt.mockResolvedValue({ confirm: false });
			const spinner = makeSpinner();
			await environment.deleteEnv(ENV_NAME, spinner);

			expect(mockFsExtra.remove).not.toHaveBeenCalled();
			expect(mockDatabase.deleteDatabase).not.toHaveBeenCalled();
		});

		it('removes env directory, certificates, and database when confirm=true', async () => {
			mockInquirer.prompt.mockResolvedValue({ confirm: true });
			const spinner = makeSpinner();
			await environment.deleteEnv(ENV_NAME, spinner);

			expect(mockFsExtra.remove).toHaveBeenCalledWith(ENV_PATH);
			expect(mockFsExtra.remove).toHaveBeenCalledWith(`${SSL_DIR}/${ENV_SLUG}.crt`);
			expect(mockFsExtra.remove).toHaveBeenCalledWith(`${SSL_DIR}/${ENV_SLUG}.key`);
			expect(mockDatabase.deleteDatabase).toHaveBeenCalledWith(ENV_SLUG);
		});

		it('calls compose.down with -v commandOptions', async () => {
			mockInquirer.prompt.mockResolvedValue({ confirm: true });
			await environment.deleteEnv(ENV_NAME, null);

			expect(mockCompose.down).toHaveBeenCalledWith({
				cwd: ENV_PATH,
				log: true,
				commandOptions: ['-v'],
			});
		});

		it('calls getSslCertsDirectory with false to skip dir creation', async () => {
			mockInquirer.prompt.mockResolvedValue({ confirm: true });
			await environment.deleteEnv(ENV_NAME, null);

			expect(mockConfig.getSslCertsDirectory).toHaveBeenCalledWith(false);
		});

		it('calls sudo.exec to remove host entries when manageHosts=true', async () => {
			mockConfig.get.mockResolvedValue(true);
			mockInquirer.prompt.mockResolvedValue({ confirm: true });
			const spinner = makeSpinner();
			await environment.deleteEnv(ENV_NAME, spinner);

			expect(mockWhich).toHaveBeenCalledWith('node');
			expect(mockSudo.exec).toHaveBeenCalled();
		});

		it('does not call sudo.exec when manageHosts=false', async () => {
			mockConfig.get.mockResolvedValue(false);
			mockInquirer.prompt.mockResolvedValue({ confirm: true });
			await environment.deleteEnv(ENV_NAME, null);

			expect(mockSudo.exec).not.toHaveBeenCalled();
		});

		it('calls spinner.warn when sudo.exec callback receives an error', async () => {
			mockConfig.get.mockResolvedValue(true);
			mockInquirer.prompt.mockResolvedValue({ confirm: true });
			mockSudo.exec.mockImplementation((cmd, opts, cb) => cb(new Error('sudo failed')));
			const spinner = makeSpinner();
			await environment.deleteEnv(ENV_NAME, spinner);

			expect(spinner.warn).toHaveBeenCalled();
		});

		describe('hosts file entries', () => {
			const HOSTS_SCRIPT = path.resolve(__dirname, '../../hosts.js');
			const realHostsFile = hostile.HOSTS;
			let tmpDir;

			beforeEach(() => {
				tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wpdocker-hosts-'));
				hostile.HOSTS = path.join(tmpDir, 'hosts');
				mockConfig.get.mockResolvedValue(true);
				mockSudo.exec.mockClear();
			});

			afterEach(() => {
				hostile.HOSTS = realHostsFile;
				fs.rmSync(tmpDir, { recursive: true, force: true });
			});

			const deleteWith = async (envHosts, lines) => {
				fs.writeFileSync(hostile.HOSTS, ['127.0.0.1 localhost', ...lines, ''].join('\n'));
				mockEnvUtils.getEnvHosts.mockResolvedValue(envHosts);
				const spinner = makeSpinner();
				await environment.deleteEnv(ENV_NAME, spinner);
				return spinner;
			};
			const expectRemoved = (hosts) => {
				expect(mockSudo.exec).toHaveBeenCalledTimes(1);
				expect(mockSudo.exec).toHaveBeenCalledWith(
					`/usr/local/bin/node "${HOSTS_SCRIPT}" remove ${hosts}`,
					{ name: 'WP Docker' },
					expect.any(Function),
				);
			};

			it('removes every .test hostname without reading the hosts file', async () => {
				const get = jest.spyOn(hostile, 'get');
				await deleteWith(ENV_HOSTS, []);

				expectRemoved('mysite.test www.mysite.test');
				expect(get).not.toHaveBeenCalled();
				get.mockRestore();
			});

			it('does not call sudo for .localhost hostnames without an entry', async () => {
				const spinner = await deleteWith(
					['foo.localhost', 'www.foo.localhost'],
					['# 127.0.0.1 foo.localhost www.foo.localhost', '127.0.0.1 barfoo.localhost'],
				);

				expect(mockSudo.exec).not.toHaveBeenCalled();
				expect(spinner.start).not.toHaveBeenCalledWith('Removing host file entries...');
				expect(spinner.warn).not.toHaveBeenCalled();
			});

			it.each(['127.0.0.1', '::1'])(
				'removes a leftover .localhost entry for %s',
				async (ip) => {
					await deleteWith(
						['foo.localhost', 'www.foo.localhost'],
						[`${ip} foo.localhost www.foo.localhost`],
					);

					expectRemoved('foo.localhost www.foo.localhost');
				},
			);

			it('removes only the other hostnames of a mixed site', async () => {
				await deleteWith(['foo.localhost', 'foo.test'], ['127.0.0.1 foo.test']);

				expectRemoved('foo.test');
			});

			it('removes the whole leftover entry of a mixed site', async () => {
				await deleteWith(
					['foo.localhost', 'foo.test'],
					['127.0.0.1 foo.localhost foo.test'],
				);

				expectRemoved('foo.localhost foo.test');
			});

			it('leaves out a .localhost entry that was added separately', async () => {
				await deleteWith(
					['foo.localhost', 'foo.test'],
					['127.0.0.1 foo.localhost', '127.0.0.1 foo.test'],
				);

				expectRemoved('foo.test');
			});

			it('does not call sudo for a leftover entry when manageHosts=false', async () => {
				mockConfig.get.mockResolvedValue(false);
				await deleteWith(['foo.localhost'], ['127.0.0.1 foo.localhost']);

				expect(mockSudo.exec).not.toHaveBeenCalled();
			});
		});
	});

	describe('startAll', () => {
		it('calls startGlobal once up-front and start for each environment', async () => {
			mockEnvUtils.getAllEnvironments.mockResolvedValue(['site-a', 'site-b']);
			const spinner = makeSpinner();
			await environment.startAll(spinner, false);

			expect(mockEnvUtils.getAllEnvironments).toHaveBeenCalled();
			// startGlobal: 1 from startAll + 1 per start() call = 3 total
			expect(mockGateway.startGlobal).toHaveBeenCalledTimes(3);
			expect(mockCompose.upAll).toHaveBeenCalledTimes(2);
		});
	});

	describe('DNS rule for .localhost', () => {
		let callOrder;

		beforeEach(() => {
			callOrder = [];
			mockGateway.ensureLocalhostDns.mockImplementation((hosts) => {
				callOrder.push(['dns', hosts]);
			});
			mockGateway.startGlobal.mockImplementation(async () => {
				callOrder.push(['startGlobal']);
			});
			mockEnvUtils.getEnvHosts.mockImplementation(async (envPath) =>
				envPath === '/sites/site-b' ? ['b.localhost', 'c.localhost'] : ['a.test'],
			);
		});

		afterEach(() => {
			mockGateway.ensureLocalhostDns.mockReset();
		});

		it.each(['start', 'restart'])('%s checks the hostnames before startGlobal', async (fn) => {
			mockEnvUtils.getPathOrError.mockResolvedValue('/sites/site-b');
			await environment[fn]('site-b', makeSpinner());

			expect(callOrder).toEqual([['dns', ['b.localhost', 'c.localhost']], ['startGlobal']]);
		});

		it.each(['startAll', 'restartAll'])(
			'%s checks every site before the first startGlobal',
			async (fn) => {
				mockEnvUtils.getAllEnvironments.mockResolvedValue(['site-a', 'site-b']);
				await environment[fn](makeSpinner());

				expect(callOrder[0]).toEqual(['dns', ['a.test', 'b.localhost', 'c.localhost']]);
				expect(callOrder.filter(([name]) => name === 'startGlobal')).not.toHaveLength(0);
			},
		);

		it.each([false, undefined])('start works when the hostnames are %s', async (envHosts) => {
			mockEnvUtils.getEnvHosts.mockResolvedValue(envHosts);
			await environment.start(ENV_NAME, makeSpinner());

			expect(callOrder).toEqual([['dns', []], ['startGlobal']]);
		});
	});

	describe('stopAll', () => {
		it('stops each environment then calls stopGlobal', async () => {
			mockEnvUtils.getAllEnvironments.mockResolvedValue(['site-a', 'site-b']);
			const spinner = makeSpinner();
			await environment.stopAll(spinner);

			expect(mockCompose.down).toHaveBeenCalledTimes(2);
			expect(mockGateway.stopGlobal).toHaveBeenCalledWith(spinner);
		});
	});

	describe('restartAll', () => {
		it('restarts each environment then calls restartGlobal', async () => {
			mockEnvUtils.getAllEnvironments.mockResolvedValue(['site-a', 'site-b']);
			const spinner = makeSpinner();
			await environment.restartAll(spinner);

			expect(mockCompose.upAll).toHaveBeenCalledTimes(2);
			expect(mockGateway.restartGlobal).toHaveBeenCalledWith(spinner);
		});
	});

	describe('deleteAll', () => {
		it('calls deleteEnv for each environment', async () => {
			mockEnvUtils.getAllEnvironments.mockResolvedValue(['site-a', 'site-b']);
			mockInquirer.prompt.mockResolvedValue({ confirm: false });
			const spinner = makeSpinner();
			await environment.deleteAll(spinner);

			expect(mockEnvUtils.getAllEnvironments).toHaveBeenCalled();
			expect(mockInquirer.prompt).toHaveBeenCalledTimes(2);
		});
	});
});
