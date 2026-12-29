const LOOPBACK_TARGET = '/opt/wpdocker';
const LOOPBACK_VOLUME = `./config/loopback:${LOOPBACK_TARGET}:cached`;
const LOOPBACK_COMMAND = ['bash', `${LOOPBACK_TARGET}/start.sh`];

// Returns false for a custom startup: overriding it could stop PHP from starting.
function addLoopback(phpfpm) {
	const { command, entrypoint } = phpfpm;
	const currentCommand = Array.isArray(command) ? command.join(' ') : command;
	if (entrypoint || (currentCommand && currentCommand !== LOOPBACK_COMMAND.join(' '))) {
		return false;
	}

	const volumes = phpfpm.volumes || [];
	const mounted = volumes.find((volume) => volume.split(':')[1] === LOOPBACK_TARGET);
	if (mounted && mounted.split(':')[0] !== LOOPBACK_VOLUME.split(':')[0]) {
		return false;
	}

	phpfpm.command = [...LOOPBACK_COMMAND];
	phpfpm.volumes = mounted ? volumes : [...volumes, LOOPBACK_VOLUME];

	return true;
}

module.exports = { LOOPBACK_COMMAND, LOOPBACK_VOLUME, addLoopback };
