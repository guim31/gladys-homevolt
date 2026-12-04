# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-04

### Added

- Reads a Homevolt home battery (Tibber) over its local API, on the local network: one device per system
  with battery level, energy available, charging and discharging power, energy charged and discharged,
  system temperature and status.
- With the Homevolt current clamps: grid power, grid import and export counters, solar power and
  production counter, house consumption.
- Refresh every 10 s to 1 min (15 s by default), only the changed values sent to Gladys.
- Dashboard widget "Homevolt battery" (battery gauge, grid/solar/house tiles, status list).
- Scene triggers: the battery reaches a level, or drops below one, once per crossing.
- "Test the connection" action, and documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-homevolt/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-homevolt/releases/tag/v1.0.0
