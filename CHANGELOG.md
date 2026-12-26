# Changelog

## [1.9.0](https://github.com/druewilding/chess/compare/v1.8.0...v1.9.0) (2026-12-26)


### Features

* Add Pawn Storm Chess, where each side starts with 16 pawns ([#84](https://github.com/druewilding/chess/issues/84)) ([4f8657d](https://github.com/druewilding/chess/commit/4f8657d580f3f4ed0aa30320163aec9fb9082dcb))
* Keep damage when a piece levels up in Gladiator Chess ([#85](https://github.com/druewilding/chess/issues/85)) ([e1ccf59](https://github.com/druewilding/chess/commit/e1ccf595274281ae027c0214645a0553598d8c85))

## [1.8.0](https://github.com/druewilding/chess/compare/v1.7.0...v1.8.0) (2026-12-26)


### Features

* Add Damage Chess, where stronger pieces take more than one hit ([#80](https://github.com/druewilding/chess/issues/80)) ([d4a4716](https://github.com/druewilding/chess/commit/d4a4716795e39b098199e64e1eba0db04309d095))
* Add Gladiator Chess, where pieces take damage and heal by leveling up ([#81](https://github.com/druewilding/chess/issues/81)) ([d47c80d](https://github.com/druewilding/chess/commit/d47c80d059572a59c8b5eb6182cb3c9a79986357))
* Add Level-Up Chess, where a piece that captures twice can upgrade ([#79](https://github.com/druewilding/chess/issues/79)) ([caeda22](https://github.com/druewilding/chess/commit/caeda2256a1142bb7c2ad99781fdbd79be0681a0))
* Cancel a move choice or close the game over box with × or Esc ([#82](https://github.com/druewilding/chess/issues/82)) ([d07d183](https://github.com/druewilding/chess/commit/d07d183e15a90d7cfb747dbe8f0d2e67f35a9bb9))

## [1.7.0](https://github.com/druewilding/chess/compare/v1.6.0...v1.7.0) (2026-12-26)


### Features

* Always offer the choice to become the captured piece in Greedy Chess ([#77](https://github.com/druewilding/chess/issues/77)) ([d88a7b3](https://github.com/druewilding/chess/commit/d88a7b374dfcef3816725aee75e7439c442663f3))

## [1.6.0](https://github.com/druewilding/chess/compare/v1.5.0...v1.6.0) (2026-12-25)


### Features

* Add Greedy Chess, where a piece can become the piece it captures ([#75](https://github.com/druewilding/chess/issues/75)) ([202812b](https://github.com/druewilding/chess/commit/202812beb533a2b44c958d2d98c8212d4c1ef78c))

## [1.5.0](https://github.com/druewilding/chess/compare/v1.4.0...v1.5.0) (2026-12-23)


### Features

* Use links without .html ([#73](https://github.com/druewilding/chess/issues/73)) ([06fa068](https://github.com/druewilding/chess/commit/06fa068097cf84262fa30df374cdac757f6ea892))

## [1.4.0](https://github.com/druewilding/chess/compare/v1.3.0...v1.4.0) (2026-12-23)


### Features

* Add share previews for links to the site ([#71](https://github.com/druewilding/chess/issues/71)) ([44a818f](https://github.com/druewilding/chess/commit/44a818f97f87aea47de9665ea75373ff2fe6b7fb))

## [1.3.0](https://github.com/druewilding/chess/compare/v1.2.0...v1.3.0) (2026-12-23)


### Features

* Share finished games, and list your past games ([#68](https://github.com/druewilding/chess/issues/68)) ([626417a](https://github.com/druewilding/chess/commit/626417ad3e23041ad2ded137da04cabc5caa6060))


### Chores

* **deps:** Bump firebase-admin from 14.6.0 to 14.7.0 in /functions ([#66](https://github.com/druewilding/chess/issues/66)) ([9182164](https://github.com/druewilding/chess/commit/918216485d858985a5db76262dbcace225266cb2))
* **deps:** Bump firebase-functions from 7.4.0 to 7.4.1 in /functions ([#67](https://github.com/druewilding/chess/issues/67)) ([ac685c9](https://github.com/druewilding/chess/commit/ac685c900aa864a84ed9059c6bfca75af1118637))
* Update @playwright/test to 1.66.1 ([#69](https://github.com/druewilding/chess/issues/69)) ([54fc39a](https://github.com/druewilding/chess/commit/54fc39af7174cc0990d5240d22bef04950780b6b))
* Update dependencies ([#65](https://github.com/druewilding/chess/issues/65)) ([c2b69f9](https://github.com/druewilding/chess/commit/c2b69f932a51110a452521f8e30034616edd10b9))

## [1.2.0](https://github.com/druewilding/chess/compare/v1.1.0...v1.2.0) (2026-12-13)


### Features

* Mark captures by filling the corners of the square ([#58](https://github.com/druewilding/chess/issues/58)) ([fc90290](https://github.com/druewilding/chess/commit/fc902901f49d33d5bdebb2eeed384ff4b0f0ef0e))
* Preview the guilt chips while a move waits for confirmation ([#57](https://github.com/druewilding/chess/issues/57)) ([843ba18](https://github.com/druewilding/chess/commit/843ba18e3706f362980e5241b57526f4bf5fefd9))
* Restart a guilty piece's wait when it moves to a different bishop ([#63](https://github.com/druewilding/chess/issues/63)) ([1993035](https://github.com/druewilding/chess/commit/19930355e5d2ef59285ceceab457e6de6cb13aa1))


### Bug Fixes

* Keep resign and draw off after the game ends, in history review too ([#59](https://github.com/druewilding/chess/issues/59)) ([5ef1731](https://github.com/druewilding/chess/commit/5ef1731d6e38b46c219145bfc8303d34970301c9))


### Documentation

* Reword the Guilty Chess rules ([#62](https://github.com/druewilding/chess/issues/62)) ([efbc6c8](https://github.com/druewilding/chess/commit/efbc6c88594b34ddbb55a971ec326a7c2c3b6292))
* Show the Superchess amazon in the centre, in a real game ([#60](https://github.com/druewilding/chess/issues/60)) ([6e5aa87](https://github.com/druewilding/chess/commit/6e5aa872d5bf0617383c16b3ccdcbf7266c31d63))

## [1.1.0](https://github.com/druewilding/chess/compare/v1.0.0...v1.1.0) (2026-12-11)


### Features

* Add Guilty Chess, where capturing pieces need a bishop to absolve them ([315e70d](https://github.com/druewilding/chess/commit/315e70d3b267ba9d55d7689bdcfc05ada281741f))
* List the variants alphabetically on the home page ([#55](https://github.com/druewilding/chess/issues/55)) ([5d1c9f4](https://github.com/druewilding/chess/commit/5d1c9f433a00cd98c43ea9f6ad3e81cc6fdefa7d))
* Work offline with a network-first service worker ([315e70d](https://github.com/druewilding/chess/commit/315e70d3b267ba9d55d7689bdcfc05ada281741f))


### Bug Fixes

* Run the push notification function on Node.js 24 ([315e70d](https://github.com/druewilding/chess/commit/315e70d3b267ba9d55d7689bdcfc05ada281741f))
* Show the icon on push notifications ([315e70d](https://github.com/druewilding/chess/commit/315e70d3b267ba9d55d7689bdcfc05ada281741f))


### Testing

* Improve test cases ([#52](https://github.com/druewilding/chess/issues/52)) ([b4a6e90](https://github.com/druewilding/chess/commit/b4a6e9033ef47ee31892b824f496dfe44785160d))


### Chores

* Add an npm run dev script that serves the site on port 6772 ([#53](https://github.com/druewilding/chess/issues/53)) ([11014dc](https://github.com/druewilding/chess/commit/11014dc40ef91d3fce61964235cde97e432bede5))
* **deps:** Bump firebase-admin from 12.7.0 to 14.6.0 in /functions ([#50](https://github.com/druewilding/chess/issues/50)) ([bed3a03](https://github.com/druewilding/chess/commit/bed3a032a0d35a21d48baeb5b3e9600f8b58bb17))
* Update playwright and eslint-config-plus-prettier ([#48](https://github.com/druewilding/chess/issues/48)) ([596936d](https://github.com/druewilding/chess/commit/596936d59b9e5fa140754953eb9a6649d931a82b))


### Continuous Integration

* Update the dev tools monthly with the shared Update please workflow ([#49](https://github.com/druewilding/chess/issues/49)) ([3a16016](https://github.com/druewilding/chess/commit/3a1601687db9cb3cc6ad295e64b9ae901c4858c5))

## 1.0.0 (2026-12-11)


### ⚠ BREAKING CHANGES

* Pushing to main no longer deploys; only releases go live.

### Continuous Integration

* Release with release please and deploy releases with the shared workflows ([#46](https://github.com/druewilding/chess/issues/46)) ([067d1a3](https://github.com/druewilding/chess/commit/067d1a30964393632fc0bc1212696e078d750273))
