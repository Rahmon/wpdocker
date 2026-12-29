'use strict';

const path = require('path');

const mockConfig = { get: jest.fn() };
jest.mock('../../../src/configure', () => mockConfig);

const makeUpdateHosts = require('../../../src/commands/create/update-hosts');

const HOSTS_SCRIPT = path.resolve(__dirname, '../../../hosts.js');

describe('makeUpdateHosts', () => {
	let which;
	let sudo;
	let spinner;

	beforeEach(() => {
		mockConfig.get.mockReset().mockResolvedValue(true);
		which = jest.fn().mockResolvedValue('/usr/bin/node');
		sudo = { exec: jest.fn((command, options, callback) => callback()) };
		spinner = { succeed: jest.fn(), warn: jest.fn() };
	});

	const updateHosts = (hosts) => makeUpdateHosts(which, sudo, spinner)(hosts);
	const expectAdded = (hosts) => {
		expect(sudo.exec).toHaveBeenCalledTimes(1);
		expect(sudo.exec).toHaveBeenCalledWith(
			`/usr/bin/node "${HOSTS_SCRIPT}" add ${hosts}`,
			{ name: 'WP Docker' },
			expect.any(Function),
		);
	};

	it('adds every .test hostname', async () => {
		await updateHosts(['foo.test', 'www.foo.test']);

		expectAdded('foo.test www.foo.test');
		expect(spinner.succeed).toHaveBeenCalledTimes(1);
	});

	it('does not call sudo when every hostname is .localhost', async () => {
		await updateHosts(['foo.localhost', 'www.Foo.LOCALHOST']);

		expect(sudo.exec).not.toHaveBeenCalled();
		expect(spinner.succeed).not.toHaveBeenCalled();
		expect(spinner.warn).not.toHaveBeenCalled();
	});

	it('adds only the hostnames that are not .localhost on a mixed site', async () => {
		await updateHosts(['foo.localhost', 'foo.test']);

		expectAdded('foo.test');
	});

	it('still adds bare localhost', async () => {
		await updateHosts(['localhost']);

		expectAdded('localhost');
	});

	it('does not call sudo when manageHosts is false', async () => {
		mockConfig.get.mockResolvedValue(false);

		await updateHosts(['foo.test', 'foo.localhost']);

		expect(mockConfig.get).toHaveBeenCalledWith('manageHosts');
		expect(sudo.exec).not.toHaveBeenCalled();
	});

	it('warns when sudo fails', async () => {
		sudo.exec.mockImplementation((command, options, callback) => callback(new Error('failed')));

		await updateHosts(['foo.test']);

		expect(spinner.warn).toHaveBeenCalledTimes(1);
		expect(spinner.succeed).not.toHaveBeenCalled();
	});
});
