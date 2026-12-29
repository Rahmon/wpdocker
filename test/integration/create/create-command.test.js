'use strict';

const mockSpinner = { info: jest.fn() };
const mockAnswers = jest.fn();
const mockStep = () => () => async () => ({});

jest.mock('../../../src/utils/make-spinner', () => () => mockSpinner);
jest.mock('../../../src/utils/make-docker', () => () => ({ ping: async () => true }));
jest.mock('../../../src/utils/display-error', () => (message) => {
	throw new Error(message);
});
jest.mock('../../../src/gateway', () => ({
	ensureLocalhostDns: jest.fn(),
	startGlobal: jest.fn(),
}));
jest.mock('../../../src/environment', () => ({ start: jest.fn() }));
jest.mock('../../../src/commands/create/inquirer', () =>
	Object.assign(() => mockAnswers, {
		buildQuickSettings: jest.requireActual('../../../src/commands/create/inquirer')
			.buildQuickSettings,
	}),
);
jest.mock('../../../src/commands/create/random-hostname', () =>
	jest.fn(async () => 'brave-otter-4821.localhost'),
);
jest.mock('../../../src/commands/create/make-fs', () => () => async () => ({ '/': '/site' }));
jest.mock('../../../src/commands/create/make-cert', () => mockStep());
jest.mock('../../../src/commands/create/make-docker-compose', () => mockStep());
jest.mock('../../../src/commands/create/save-yaml-file', () => mockStep());
jest.mock('../../../src/commands/create/copy-configs', () => mockStep());
jest.mock('../../../src/commands/create/create-database', () => mockStep());
jest.mock('../../../src/commands/create/install-wordpress', () => mockStep());
jest.mock('../../../src/commands/create/save-json-file', () => mockStep());
jest.mock('../../../src/commands/create/update-hosts', () => mockStep());

const { ensureLocalhostDns, startGlobal } = require('../../../src/gateway');
const randomHostname = require('../../../src/commands/create/random-hostname');
const { handler } = require('../../../src/commands/create');

describe('create command', () => {
	const create = async (domain, type) => {
		mockAnswers.mockResolvedValue({ domain, php: '8.3', wordpress: type && { type } });
		await handler({});
	};

	beforeEach(() => {
		jest.clearAllMocks();
		jest.spyOn(console, 'log').mockImplementation(() => {});
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	it.each([
		['a .test site', 'foo.test'],
		['several .test hostnames', ['foo.test', 'bar.test']],
		['a mixed site', ['foo.localhost', 'foo.test']],
		['bare localhost', 'localhost'],
	])('shows the hosts file note for a subdomain multisite on %s', async (_, domain) => {
		await create(domain, 'subdomain');

		expect(mockSpinner.info).toHaveBeenCalledTimes(1);
		expect(mockSpinner.info).toHaveBeenCalledWith(expect.stringContaining('hosts file'));
	});

	it.each([
		['one hostname', 'foo.localhost'],
		['several hostnames', ['foo.localhost', 'Bar.LOCALHOST']],
	])('does not show the note when every hostname is .localhost: %s', async (_, domain) => {
		await create(domain, 'subdomain');

		expect(console.log).toHaveBeenCalledTimes(1);
		expect(mockSpinner.info).not.toHaveBeenCalled();
	});

	it.each([['single'], ['subdirectory'], [false]])(
		'does not show the note for other site types: %s',
		async (type) => {
			await create('foo.test', type);

			expect(console.log).toHaveBeenCalledTimes(1);
			expect(mockSpinner.info).not.toHaveBeenCalled();
		},
	);

	it('checks the DNS rule before starting the global services', async () => {
		await create('foo.localhost', 'single');

		expect(ensureLocalhostDns).toHaveBeenCalledWith(['foo.localhost'], mockSpinner);
		expect(ensureLocalhostDns.mock.invocationCallOrder[0]).toBeLessThan(
			startGlobal.mock.invocationCallOrder[0],
		);
	});

	it('creates a site with a random hostname and no prompts', async () => {
		await handler({ random: true });

		expect(mockAnswers).not.toHaveBeenCalled();
		expect(ensureLocalhostDns).toHaveBeenCalledWith(
			['brave-otter-4821.localhost'],
			mockSpinner,
		);
		expect(console.log).toHaveBeenCalledWith(
			expect.stringContaining('brave-otter-4821.localhost'),
		);
	});

	it('does not generate a hostname without --random', async () => {
		await handler({ hostname: 'foo.test', random: false });

		expect(randomHostname).not.toHaveBeenCalled();
		expect(ensureLocalhostDns).toHaveBeenCalledWith(['foo.test'], mockSpinner);
	});

	it('rejects a hostname together with --random', async () => {
		await expect(handler({ hostname: 'foo.test', random: true })).rejects.toThrow(
			'Use either a hostname or --random, not both.',
		);

		expect(startGlobal).not.toHaveBeenCalled();
	});
});
