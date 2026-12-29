const { randomInt } = require('crypto');

const fsExtra = require('fs-extra');

const envUtils = require('../../env-utils');

const ADJECTIVES = [
	'amber',
	'brave',
	'bright',
	'calm',
	'clever',
	'cosmic',
	'eager',
	'gentle',
	'golden',
	'happy',
	'jolly',
	'kind',
	'lucky',
	'mellow',
	'nimble',
	'polite',
	'quick',
	'quiet',
	'sunny',
	'swift',
];

const NOUNS = [
	'badger',
	'bison',
	'comet',
	'coral',
	'dolphin',
	'falcon',
	'forest',
	'fox',
	'harbor',
	'heron',
	'island',
	'lynx',
	'maple',
	'meadow',
	'otter',
	'panda',
	'planet',
	'river',
	'tiger',
	'willow',
];

const pick = (words) => words[randomInt(words.length)];

module.exports = async function randomHostname() {
	let hostname;

	do {
		hostname = `${pick(ADJECTIVES)}-${pick(NOUNS)}-${randomInt(1000, 10000)}.localhost`;
	} while (await fsExtra.pathExists(await envUtils.envPath(hostname)));

	return hostname;
};
