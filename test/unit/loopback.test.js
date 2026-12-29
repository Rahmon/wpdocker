'use strict';

const { addLoopback } = require('../../src/loopback');

const COMMAND = ['bash', '/opt/wpdocker/start.sh'];
const VOLUME = './config/loopback:/opt/wpdocker:cached';
const WORDPRESS = './wordpress:/var/www/html:cached';

describe('addLoopback', () => {
	it('adds the volume and the command', () => {
		const phpfpm = { image: 'php', volumes: [WORDPRESS] };
		expect(addLoopback(phpfpm)).toBe(true);
		expect(phpfpm).toEqual({ image: 'php', volumes: [WORDPRESS, VOLUME], command: COMMAND });
	});

	it('changes nothing on a repeated run', () => {
		const phpfpm = { volumes: [WORDPRESS] };
		addLoopback(phpfpm);
		const first = JSON.parse(JSON.stringify(phpfpm));
		expect(addLoopback(phpfpm)).toBe(true);
		expect(phpfpm).toEqual(first);
	});

	it('recognizes the volume with other options and the command as a string', () => {
		const volumes = ['./config/loopback:/opt/wpdocker'];
		const phpfpm = { volumes, command: COMMAND.join(' ') };
		expect(addLoopback(phpfpm)).toBe(true);
		expect(phpfpm).toEqual({ volumes, command: COMMAND });
	});

	it('restores a missing volume when the command is already there', () => {
		const phpfpm = { volumes: [WORDPRESS], command: COMMAND };
		expect(addLoopback(phpfpm)).toBe(true);
		expect(phpfpm.volumes).toEqual([WORDPRESS, VOLUME]);
	});

	it.each([
		['command as a string', { command: 'php-fpm -F' }],
		['command as a list', { command: ['php-fpm', '-F'] }],
		['entrypoint', { entrypoint: '/my-entrypoint.sh' }],
		['volume at the same path', { volumes: ['./mine:/opt/wpdocker:cached'] }],
	])('leaves a custom %s alone', (name, custom) => {
		const phpfpm = { volumes: [WORDPRESS], ...custom };
		const before = JSON.parse(JSON.stringify(phpfpm));
		expect(addLoopback(phpfpm)).toBe(false);
		expect(phpfpm).toEqual(before);
	});
});
