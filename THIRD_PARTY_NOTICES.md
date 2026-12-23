# Third-party notices

What ships inside the app, with the licence names and copyright lines taken from each package's own files. The full licence texts ship with the packages (`node_modules/<package>/LICENSE`) and, for Electron and Chromium, in the app bundle (`LICENSE`, `LICENSES.chromium.html`).

## DM Sans

The interface typeface is DM Sans (text and headings), distributed through `@fontsource/dm-sans` and bundled with the app.

> Copyright 2014 The DM Sans Project Authors (https://github.com/googlefonts/dm-fonts)

Licensed under the SIL Open Font License, Version 1.1 (https://openfontlicense.org). The full licence text ships with the package as `node_modules/@fontsource/dm-sans/LICENSE`.

## IBM Plex Mono

The mono typeface (labels, key caps, small print) is IBM Plex Mono, distributed through `@fontsource/ibm-plex-mono` and bundled with the app.

> Copyright 2017 IBM Corp. All rights reserved.

Licensed under the SIL Open Font License, Version 1.1 (https://openfontlicense.org). The full licence text ships with the package as `node_modules/@fontsource/ibm-plex-mono/LICENSE`.

## Black Ops One

The display typeface (page headlines, the wordmark, project card names) is Black Ops One, distributed through `@fontsource/black-ops-one` and bundled with the app.

> Copyright 2022 The PinyonScript Project Authors (https://github.com/SorkinType/Black-Ops)

Licensed under the SIL Open Font License, Version 1.1 (https://openfontlicense.org). The full licence text ships with the package as `node_modules/@fontsource/black-ops-one/LICENSE`.

## coolicons

The app icon's glyph is `qr-code-fill-sharp` from coolicons (https://github.com/krystonschwarze/coolicons), copied into `shared/appIcon.ts`. MIT licensed, Copyright (c) 2026 Kryston Schwarze.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Electron and Chromium

Electron is MIT licensed, Copyright (c) Electron contributors and Copyright (c) 2013-2020 GitHub Inc. Chromium and the other components Electron includes are distributed under their own licences, listed in `LICENSES.chromium.html` in the app bundle.

## React

`react` and `react-dom` are MIT licensed, Copyright (c) Meta Platforms, Inc. and affiliates.

## react-activity-calendar

The dashboard's activity calendar. MIT licensed, Copyright (c) 2021 Jonathan Gruber.

## dnd kit

`@dnd-kit/core`, `@dnd-kit/sortable` and `@dnd-kit/utilities` (drag and drop on the Tasks board) are MIT licensed, Copyright (c) 2021, Claudéric Demers.

## Swiper

The pinned projects slider on the Projects screen and the dashboard is Swiper (`swiper/react`, `swiper/modules` and `swiper/css`, version 14.5.0). MIT licensed, Copyright (c) 2019 Vladimir Kharlampidi.

## Floating UI

`@floating-ui/react`, `@floating-ui/react-dom`, `@floating-ui/dom`, `@floating-ui/core` and `@floating-ui/utils` (the activity calendar's tooltips) are MIT licensed, Copyright (c) 2021-present Floating UI contributors.

## tabbable

Used by Floating UI. MIT licensed, Copyright (c) 2015 David Clark.

## date-fns

Date maths in the activity calendar. MIT licensed, Copyright (c) 2021 Sasha Koss and Lesha Koss.

## fast-xml-parser

Reads the RSS and Atom feeds of the News section. MIT licensed, Copyright (c) 2017 Amit Kumar Gupta.

## node-html-parser

Reads the web pages of the News section's scraped sources. MIT licensed, Copyright 2019 Tao Qiufeng.

## ai

The Vercel AI SDK (`ai`): every model call, and the chat's message stream. Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2023 Vercel, Inc.

## @ai-sdk/react

The chat screen's state (`useChat`). Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2023 Vercel, Inc.

## @ai-sdk/openai-compatible

Local servers, OpenRouter and DeepSeek. Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2023 Vercel, Inc.

## @ai-sdk/anthropic

Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2023 Vercel, Inc.

## @ai-sdk/openai

Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2023 Vercel, Inc.

## @ai-sdk/google

Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2023 Vercel, Inc.

## zod

The shapes of the chat's tools and of the news agent's structured answers. MIT licensed, Copyright (c) 2025 Colin McDonnell.

## AI Elements

The chat screen's components in `renderer/apps/chat/elements/` are copied from Vercel AI Elements (https://ai-sdk.dev/elements) and changed (`elements/README.md` lists how). Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2023 Vercel, Inc.

## shadcn/ui

The primitives in `renderer/apps/chat/ui/` and `lib/` follow shadcn/ui (https://github.com/shadcn-ui/ui). MIT licensed, Copyright (c) 2023 shadcn.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## streamdown

Draws the model's markdown. Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2023 Vercel, Inc.

## remend

Completes unfinished markdown, as Streamdown does, when links are counted. Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2023 Vercel, Inc.

## unified and remark

`unified`, `remark-parse`, `remark-gfm` and `remark-rehype` parse a stored chat answer to find its links. MIT licensed, Copyright (c) Titus Wormer.

## use-stick-to-bottom

Keeps the chat at its newest message. MIT licensed, Copyright (c) 2024 - present StackBlitz.

## Radix Collapsible

`@radix-ui/react-collapsible` (tool and reasoning blocks in the chat). MIT licensed, Copyright (c) 2022 WorkOS.

## class-variance-authority

Licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0), Copyright 2022 Joe Bell.

## clsx

MIT licensed, Copyright (c) Luke Edwards.

## tailwind-merge

MIT licensed, Copyright (c) 2021 Dany Castillo.

## Tailwind CSS

Generates the chat screen's styles at build time (`tailwindcss`, `@tailwindcss/vite`); the generated CSS ships in the app. MIT licensed, Copyright (c) Tailwind Labs, Inc.

## Gruvbox colour palette

The Gruvbox theme's colours come from the Gruvbox palette (https://github.com/morhetz/gruvbox). MIT licensed, Copyright (c) 2012 Pavel Pertsev.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Nord colour palette

The Nord theme's colours come from the Nord palette (https://github.com/nordtheme/nord). MIT licensed, Copyright (c) 2016-present Sven Greb <development@svengreb.de>.

## Catppuccin colour palette

The Catppuccin theme's colours come from the Catppuccin palette (https://github.com/catppuccin/palette). MIT licensed, Copyright (c) 2021 Catppuccin.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Monokai colour palette

The Monokai theme's colours are derived from the classic Monokai colour scheme by Wimer Hazenberg (https://monokai.nl). No licence text accompanies the palette; the light variants are original derivations.


## Pixelarticons

The app's icons are Pixelarticons (https://github.com/halfmage/pixelarticons), copied from `@iconify-json/pixelarticons` by `scripts/make-pixel-icons.mjs`. MIT licensed, Copyright (c) Gerrit Halfmann.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Solarized colour palette

The Solarized theme in the Theme pack plugin uses colours from the Solarized palette (https://github.com/altercation/solarized). MIT licensed, Copyright (c) 2011 Ethan Schoonover.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Tokyo Night colour palette

The Tokyo Night theme in the Theme pack plugin follows Tokyo Night by enkia (https://github.com/enkia/tokyo-night-vscode-theme) for its dark variants. MIT licensed, Copyright (c) 2018-present Enkia. Its light variants and a few shared values follow Tokyo Night Day from tokyonight.nvim by folke (https://github.com/folke/tokyonight.nvim), licensed under the Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0); the colours were adjusted for contrast.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Rosé Pine colour palette

The Rosé Pine theme in the Theme pack plugin uses colours from the Rosé Pine palette (https://github.com/rose-pine/rose-pine-theme). MIT licensed, Copyright (c) 2023 Rosé Pine.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Everforest colour palette

The Everforest theme in the Theme pack plugin uses colours from the Everforest palette (https://github.com/sainnhe/everforest). MIT licensed, Copyright (c) 2019 sainnhe.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
