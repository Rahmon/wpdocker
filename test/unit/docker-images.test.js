'use strict';

const path = require('path');
const { readYaml } = require('../../src/utils/yaml');
const { globalImages } = require('../../src/docker-images');

describe('global DNS service', () => {
	it('routes .test and .localhost to the gateway', () => {
		const compose = readYaml(path.join(__dirname, '../../global/docker-compose.yml'));

		expect(compose.services.dns.command).toBe(
			'-A /test/10.0.0.3 -A /localhost/10.0.0.3 --log-facility=-',
		);
		expect(compose.services.gateway.networks.wplocaldocker.ipv4_address).toBe('10.0.0.3');
	});
});

describe('global MariaDB service', () => {
	const compose = readYaml(path.join(__dirname, '../../global/docker-compose.yml'));
	const { mysql } = compose.services;

	it('uses the same image in docker-images.js and the global docker-compose.yml', () => {
		expect(mysql.image).toBe(globalImages.mysql);
	});

	it('enables auto-upgrade for existing data volumes', () => {
		expect(String(mysql.environment.MARIADB_AUTO_UPGRADE)).toBe('1');
	});

	it('gives MariaDB time to shut down cleanly when stopped', () => {
		expect(mysql.stop_grace_period).toBe('1m');
	});

	it('mounts the custom config into a directory MariaDB reads', () => {
		expect(mysql.volumes).toContain(
			'./config/mysql/config.cnf:/etc/mysql/conf.d/wp-local-docker.cnf:ro',
		);
	});
});
