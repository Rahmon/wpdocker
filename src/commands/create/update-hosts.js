const { resolve, join } = require('path');

const config = require('../../configure');
const { isLocalhostDomain } = require('../../helpers');

module.exports = function makeUpdateHosts(which, sudo, spinner) {
	return async (hosts) => {
		const manageHosts = await config.get('manageHosts');
		if (manageHosts !== true) {
			return;
		}

		const hostsToAdd = hosts.filter((host) => !isLocalhostDomain(host));
		if (hostsToAdd.length === 0) {
			return;
		}

		const node = await which('node');
		const hostsScript = join(resolve(__dirname, '../../..'), 'hosts.js');

		await new Promise((resolve) => {
			const command = `${node} "${hostsScript}" add ${hostsToAdd.join(' ')}`;
			sudo.exec(command, { name: 'WP Docker' }, (err) => {
				if (err) {
					if (spinner) {
						spinner.warn(
							'Something went wrong adding host file entries. You may need to add the /etc/hosts entries manually.',
						);
					} else {
						console.log(
							'Something went wrong adding host file entries. You may need to add the /etc/hosts entries manually.',
						);
					}
				} else {
					if (spinner) {
						spinner.succeed('Added domains to the hosts file...');
					}
				}

				resolve();
			});
		});
	};
};
