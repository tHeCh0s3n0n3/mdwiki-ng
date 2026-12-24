MDWiki-ng
---------

[![CodeQL](https://github.com/tHeCh0s3n0n3/mdwiki-ng/actions/workflows/codeql-analysis.yml/badge.svg)](https://github.com/tHeCh0s3n0n3/mdwiki-ng/actions/workflows/codeql-analysis.yml) [![Build](https://github.com/tHeCh0s3n0n3/mdwiki-ng/actions/workflows/build_mdwiki-ng.yml/badge.svg)](https://github.com/tHeCh0s3n0n3/mdwiki-ng/actions/workflows/build_mdwiki-ng.yml)

This is a reimagining of [Dynalon's mdwiki project](https://github.com/Dynalon/mdwiki) which has served me well for a while but has become unmaintained.

Features ported over
--------------------
MDWiki-ng has the following features from the original project:

* Can use the `navigation.md` special file to set the navigation bar at the top
* Can use any Markdown file as the page conent
* Will automatically open `home.md` if no file is specified
* Single file deployment, all you need is the `index.html` file

Differences
-----------
The following is done slightly differently

* The site title is taken from the first heading of `navigation.md` instead of a dedicated `config.json` file
* The page title is taken from the first heading of the file you are viewing and is prepended to the site title
* Syntax highlighting in code blocks is included by default
* Built on top of the [Halfmoon](https://gethalfmoon.com/) front-end framework instead of bootstrap
  * Uses Halfmoon's built-in light and dark themes and persists the choice across visits
* Everything is built into the `index.html`. __No external dependencies__ at all (not even from CDNs)
* All linked files __must__ be at the same directory level as/lower than `index.html`. You cannot link to a file elsewhere in the directory structure.

Local Filesystem Usage (`file://`)
----------------------------------
Because modern browsers block local HTML files opened over `file://` from silently reading neighboring files on disk, MDWiki-ng automatically detects `file://` mode and prompts you to select (or drag and drop) your wiki folder. Once selected, MDWiki-ng reads `navigation.md`, `index.md` (with fallback to `home.md` / `README.md`), linked Markdown pages in subdirectories, and local images directly from that folder without needing a web server or insecure browser flags. When hosted over `http://` or `https://`, MDWiki-ng fetches Markdown files automatically as usual.
