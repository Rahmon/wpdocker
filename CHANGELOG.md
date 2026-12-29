# Changelog

All notable changes to this project will be documented in this file, per [the Keep a Changelog standard](http://keepachangelog.com/).

## [Unreleased]
### Added

### Changed

### Fixed

### Removes

## [1.6.0] - 2026-12-29
### Added
- `wpdocker create --random` creates a site with a random `.localhost` hostname, using the quick create defaults
- `.localhost` sites: hostnames ending in `.localhost` are not added to the hosts file, so creating and deleting these sites never asks for the admin password; see [Sites Without a Hosts Entry](README.md#sites-without-a-hosts-entry)
- New sites include a small forwarder in the PHP container, so that PHP 8.4 and 8.5 can call `.localhost` sites (their curl version always connects `*.localhost` to the container itself)

### Changed
- The hostname prompts of `wpdocker create` mention `.localhost`
- The global DNS service also resolves `*.localhost` to the gateway. Existing installs get this rule the first time a `.localhost` site is created or started, unless the `dns` command was customized
- `wpdocker upgrade` adds the forwarder to existing sites, unless their `phpfpm` service has a custom startup configuration. Only needed for sites on PHP 8.4 or 8.5 that call `.localhost` sites

### Fixed
- Docker Compose no longer warns that the `version` attribute is obsolete. New sites don't include it, and `wpdocker upgrade` removes it from existing sites. For the global services, remove the `version` line from `~/.wplocaldocker/global/docker-compose.yml` by hand

## [1.5.0] - 2026-12-24
### Changed
- Global MariaDB image upgraded from 10.3 to 11.8. Existing installs stay on 10.3 until the global services configuration is updated; see [Upgrading MariaDB](README.md#upgrading-mariadb)

### Fixed
- Custom MariaDB settings in `global/config/mysql/config.cnf` are now applied (the file was mounted into a directory MariaDB doesn't read). This raises `max_allowed_packet` to 1G and `innodb_buffer_pool_size` to 512M
- MariaDB now gets up to 1 minute to shut down when the global services stop, instead of being killed by Docker's stop timeout, which could leave its data needing crash recovery

### Removes
- `max_connections = 20` from the global MariaDB config, so the MariaDB default (151) is used

## [1.4.0] - 2026-11-11
### Added
- Quick create: `wpdocker create <hostname>` (and `wpdocker new <hostname>`) creates a complete environment with no prompts, using the same defaults as the interactive flow

### Changed
- Default PHP version for new environments is now 8.3 (was 7.4)

### Fixed

### Removes

## [1.3.0] - 2026-09-25
### Added
- PHP 8.4 and 8.5 options
- Unit and integration test suite (Jest)
- CI workflow running lint, format check and tests
- Pre-commit hook (lint, format, unit tests) via husky

### Changed
- Code formatting with Prettier
- Removed @10up/eslint-config and babel-eslint dev dependencies

### Fixed
- Xdebug ini path in the README volume mount example

### Removes

## [1.2.0] - 2026-05-29
### Added

### Changed
- DNS image to 4km3/dnsmasq
- sudo-prompt package to @vscode/sudo-prompt

### Fixed

### Removes

## [1.1.0] - 2025-09-17
### Added
- PHP 8.3 option

### Changed
- wplocaldocker network subnet

### Fixed

### Removes

## [1.0.0] - 2024-12-22
Initial fork from 10updocker

[Unreleased]: https://github.com/Rahmon/wpdocker/compare/main...develop
