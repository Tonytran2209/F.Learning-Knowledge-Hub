# Hub runtime libraries

These pinned production builds are served locally so opening the Hub does not depend on third-party JavaScript CDNs. No build step or new server dependency is required.

| Library | Version | Upstream source | License |
| --- | --- | --- | --- |
| React | 18.2.0 | https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js | LICENSE-react.txt (MIT) |
| ReactDOM | 18.2.0 | https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js | LICENSE-react.txt (MIT) |
| HTM | 3.1.1 | https://unpkg.com/htm@3.1.1/dist/htm.umd.js | LICENSE-htm.txt (Apache-2.0) |

To update: download the desired production build and its license, name the file `<library>-<version>.<first 12 hex characters of SHA-256>.js`, and update the script URL in `public/hub.html`. Never replace the bytes at an existing hashed URL: the server gives these files a one-year immutable cache lifetime. HTML and unversioned scripts continue to revalidate.

`npm test` verifies the filenames against their content hashes and checks HTTP gzip, ETag and cache behavior.
