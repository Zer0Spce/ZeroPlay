# Android player ad filtering

Android WebView player filtering combines ZeroPlay's built-in and learned host rules with a cached, supported subset of EasyList's network filters. The app refreshes the list over HTTPS about once a week and keeps using its built-in and last-cached rules if the update is unavailable.

Source: [EasyList General Block List](https://github.com/easylist/easylist/blob/master/easylist/easylist_general_block.txt). EasyList is dual licensed under GPL-3.0-or-later or CC BY-SA 3.0-or-later. Attribution: The EasyList authors (https://easylist.to/). The Android parser uses only anchored host and URL patterns; it skips resource-option rules and cosmetic rules that require metadata or browser-engine support ZeroPlay does not provide.

This improves coverage of known ad-network requests. It cannot reliably remove ads embedded in the video stream or ads served from the same URL as the playable media.
