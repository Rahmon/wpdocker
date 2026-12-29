'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

jest.mock('crypto', () => ({ ...jest.requireActual('crypto'), randomInt: jest.fn() }));

const { randomInt } = require('crypto');
const config = require('../../../src/configure');
const { isLocalhostDomain } = require('../../../src/helpers');
const randomHostname = require('../../../src/commands/create/random-hostname');

describe('randomHostname', () => {
	let sitesPath;

	beforeEach(() => {
		sitesPath = fs.mkdtempSync(path.join(os.tmpdir(), 'wpdocker-random-'));
		jest.spyOn(config, 'get').mockResolvedValue(sitesPath);
		randomInt.mockReset();
	});

	afterEach(() => {
		jest.restoreAllMocks();
		fs.rmSync(sitesPath, { recursive: true, force: true });
	});

	it('returns a readable .localhost hostname', async () => {
		randomInt.mockImplementation(jest.requireActual('crypto').randomInt);

		const hostname = await randomHostname();

		expect(hostname).toMatch(/^[a-z]+-[a-z]+-\d{4}\.localhost$/);
		expect(isLocalhostDomain(hostname)).toBe(true);
	});

	it('picks another name when the environment already exists', async () => {
		[0, 0, 1111, 0, 0, 2222].forEach((value) => randomInt.mockReturnValueOnce(value));
		fs.mkdirSync(path.join(sitesPath, 'amber-badger-1111-localhost'));

		expect(await randomHostname()).toBe('amber-badger-2222.localhost');
	});
});
