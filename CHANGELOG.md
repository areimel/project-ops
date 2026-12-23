# Changelog

## Unreleased
- AI (off by default): switch it on in Settings > Features, then add a connection in Settings > AI: your own server (Unsloth Studio, Ollama, LM Studio or any OpenAI-compatible one), or OpenRouter, DeepSeek, Anthropic, OpenAI or Google with your API key; each job can use its own model, and keys are stored encrypted and never shown again
- A Chat screen (Settings > Features > AI chat) with an assistant that can look up your projects, tasks, news and services, changes nothing, and keeps your conversations
- An AI news agent (Settings > Features > AI news agent) scores news for how much it matters to you, with a short summary; "For you" hides the noise, and alerts show on the dashboard and the Resources badge
- The news agent writes a daily report at the hour you pick in Settings > AI, and Research on a story reads its article and writes a brief with numbered sources
- Plugins can ask your model for text (`ctx.ai`); an AI job sends its text to the provider of the profile it uses, and chats, assessments and reports are not exported
- Plugins: a plugin is a folder in the app's data folder. Settings > Plugins installs one from a folder, switches it on or off without a restart, removes it, and opens the plugins folder; a plugin that only adds themes works at once
- A theme pack plugin is included in the repository (`plugins/theme-pack`): Solarized, Tokyo Night, Rosé Pine and Everforest, each light and dark, soft and hard; install it from its folder, then pick the themes in Settings > Appearance
- A plugin that runs code can add a screen, commands and a settings section. Restricted mode is on by default and keeps every such plugin from running; turning it off and switching a plugin on each ask first, and a plugin that gains code in an update is switched off until you allow it
- Safe mode (start the app with `--safe-mode`) loads no plugin for that run, so a plugin that causes trouble can be switched off with the "Switch every plugin off" button in Settings > Plugins
- Settings > Features switches Tasks, Resources, News and Usage meters on and off; a feature that is off is hidden and idle and its data is kept, and Ctrl/Cmd+1 to 9 follow the screens that remain
- Community plugins (experimental, off by default in Settings > Features): browse and install plugins from a list kept in this repository, with each file checked before it is installed
- The app tells you when a new version is out: a notice in the footer, a row in Needs attention and a one-time message, all opening the update dialog with the release notes
- On Linux, Install in the update dialog downloads the new version, checks it, asks for your password and restarts the app; Skip this version hides that release until a newer one
- Where the app cannot install the update itself, the dialog shows the terminal commands to copy and a link to the release page
- Settings > About shows the update state, checks now, and turns the daily check off; "Check for updates" is in the palette and the Help menu
- A real app icon: an orange QR-code mark on charcoal, in the dock, the taskbar, the tray and the installer
- Settings > Appearance picks the app icon: Charcoal (orange on charcoal), Orange (charcoal on orange) or Light (orange on white); on Linux the dock may only show the change after a restart
- A settings change that cannot be saved is no longer shown as made: the app says so, keeps the saved value, and an import whose settings cannot be saved is undone
- The scan folders are rescanned on their own: on by default, every 15 minutes, with the first scan shortly after the app starts. Settings > Projects turns it off or sets the interval (1 minute to 2 hours); pressing Rescan restarts the wait
- A News section on the Resources screen: status and release news from built-in sources (the status pages of GitHub, Cloudflare, Netlify, Vercel, npm and others, and the Node.js, PHP and Electron release feeds and more) or from your own https addresses
- An incident on a status page stays open until the service says it is over; an open incident shows in red, leads the news strip, adds a row to Needs attention and counts on the Resources badge
- A news strip in the footer on every screen scrolls the latest items: click an item to open it, or the lead to open the News section; it pauses on hover and focus, has a pause button and stays still when reduced motion is on, and Settings > News hides it
- The dashboard shows the five most pressing news items beside Recent and the Resources links
- Settings > News sets how often the sources are fetched (15 minutes to 6 hours, or off); "Refresh news" in the palette fetches them now
- A source's Test button shows what it would read before you save it; an address on this computer or a private network is refused
- News items are a cache: they are not exported, and reset clears them; the news sources are exported
- The footer is a status bar: the screen's count, when the data was last refreshed, a refresh button and the short version (vX.X.X); the app name and screen name leave it
- Pinned projects sit in one row at the top of the Projects screen and on the dashboard: a slider of large cards with previous and next buttons, so pins no longer push the grid down
- The search, sort and size bar sits directly above the grid and stays at the top while the grid scrolls; it and the filter rail change only the grid, and the counts leave pinned projects out
- A search or filter that matches only pinned projects says so in the grid and points to the Pinned row; a tag or category clicked on a pinned card filters the grid and brings the bar to the top
- The footer's refresh button rescans your projects, refreshes the usage meters and fetches the news, all at once; Last refreshed shows the oldest of the three, with each in its tooltip
- Rescan leaves the sidebar's quick actions (F5 still rescans); the news strip's pause button sits right after its lead
- Settings is split into pages (General, Projects, Appearance, Features, Plugins, News, Data, About, and one per plugin) with a sub-nav; General holds dark mode, the editor and terminal, close to tray and the update check

## 0.12.0 - 2026-12-09
- A sidebar on every screen lists the screens (Dashboard, Projects, Tasks, Resources); the screen buttons leave the title bar
- Fold the sidebar to an icon rail to get more room; the choice is remembered, and a narrow window starts folded
- The sidebar's counts show what needs you: attention items on the Dashboard, missing folders on Projects, overdue or open tasks on Tasks, and services at or near their limit on Resources
- Quick actions in the sidebar: New task and Add folder open their screen with the dialog or folder picker, and Rescan runs where you are, with the last scan time below
- The dashboard has no left column: Needs attention sits beside Launches, and Recent beside the Resources links, in the main body

## 0.11.0 - 2026-12-09
- Every project has a serial such as DT-0023, shown on its card, in the table and on its page; the letters follow the project's category
- Click a serial to copy it; search finds a project by its serial or its number alone
- Settings > Projects sets the letters for each category (blank keeps the automatic letters)
- Existing projects are numbered in the order they were added

## 0.10.0 - 2026-12-08
- A new Resources screen (Ctrl/Cmd+4): the owner's links move here from the dashboard, with the services and their usage meters beside them
- Live usage meters for GitHub Actions minutes (this month) and Cloudflare Workers requests (today), refreshed in the background every few hours (set in Settings; 0 turns it off)
- Services have custom meters, renewal dates and notes; a custom service's meters are typed in by hand
- API tokens are stored encrypted with the system keyring, are never shown again once saved, and are never exported; without a keyring, live usage is refused
- Usage flags on the dashboard's Needs attention: a meter near or over its limit, a renewal within a week, and a failed fetch

## 0.9.0 - 2026-12-08
- Notes and to-dos are removed from the dashboard; their table is deleted on upgrade, so export your data first if you want to keep them (an export made before this version still imports, and its notes are ignored)
- The dashboard's situation board now holds the activity panel and, beside it, a task feed: the open tasks most in need of attention (overdue first, then due today, due within a week, then in progress, to do and backlog), up to eight, with a check box to mark one done (Undo is offered) and buttons to add a task or open the board
- With no projects, the dashboard shows the task feed where the notes were

## 0.8.0 - 2026-12-08
- One bar at the top of the window: the app's header is the title bar, with its own minimize, maximize or restore, and close buttons on the right (close turns red on hover); the separate system title bar and menu bar are gone
- The menu bar's contents (File, Edit, View, Go, the current screen, Window and Help) are in a Menu button in the header, next to Settings; the developer items show in development builds only
- The header and its window buttons dim when the window is not focused

## 0.7.0 - 2026-12-07
- Project cards come in three sizes: small (the card as it was), medium (now the default, with bigger type, the full description and every tag) and large
- Large cards show a file-plate header, the site details, the number of open tasks (a button that opens the project's page) and a 12-week activity strip, and have all three labelled open buttons; they use two columns on a wide card
- A Layout control in the Projects toolbar chooses Small, Medium, Large or Table; the choice is remembered with the filters and sort
- The table layout lists projects in dense rows with a sticky header; clicking the Name or Last commit heading sorts by it
- Pinned projects always show as large cards, on the Projects screen (in every layout) and on the dashboard

## 0.6.0 - 2026-12-07
- Each theme now has four looks: light or dark, each in a soft and a hard style; hard is the bolder, higher-contrast one and is the default, so the app looks as before after the upgrade
- The style is chosen per mode, so System mode can be soft by day and hard by night
- The danger red is bolder: a red fill for bars, dots and the danger button, and a separate readable red for error text and thin lines, so it no longer reads as pink in dark mode
- The styleguide has a Palettes sheet that shows every theme variant's colours and contrast at once
- A second theme, Gruvbox, in a soft and a hard style for light and dark; pick a theme for each mode in Settings or the header's Appearance menu
- Three more themes, Nord, Monokai and Catppuccin, each in a soft and a hard style for light and dark
- Light and dark each have their own theme, so the light theme and the dark theme can differ; an older single theme setting carries over to both
- The mode button in the title bar opens an Appearance menu when the mouse rests on it (or on a click) with the dark mode switch, Follow system, and the light and dark themes; Settings > Appearance has the same controls

## 0.5.0 - 2026-12-03
- Your data now lives in one local SQLite database, `project-ops.db`, in the app's data folder; the first start imports the old JSON files once, and each one is kept beside the database as a `.migrated` backup
- Settings are stored in the database too
- The app's end-to-end tests run the built app in a nested display with Playwright; they are not part of the automatic checks
- The loading indicator is now a bar of four orange blocks that light up in turn, easy to see in dark mode, and a screen that is still loading shows it centred

## 0.4.0 - 2026-12-03
- Tasks screen: a kanban board with four columns (Backlog, To do, In progress, Done); drag a card between columns or within one, or pick it up by its grip and move it with the keyboard
- Each task has a title, notes, a priority (low, normal or high), a due date, tags and an optional project; clear the done tasks at once, or remove one and undo it
- Tasks filter by project and search by text, and the board remembers the filter between runs
- A Tasks cell on each project's page lists that project's tasks
- The dashboard shows open and overdue task counts, and overdue tasks appear under Needs attention
- Tasks are part of export, import and reset

## 0.3.0 - 2026-11-26
- Dashboard redesigned as a status board: the top shows the project counts (total, active, paused, archived, uncommitted, missing), a one-line summary of what needs attention and the next launch, the last scan time and Rescan
- Needs attention on the dashboard: missing folders, projects with uncommitted changes, active projects with no commit in 30 days, and a row for projects with no category that opens them in the Projects grid
- Activity calendar on the dashboard: commits per day over the last year across all projects, GitHub style, with a tooltip per day, plus the latest commits, opens and edits; a scan or refresh now reads each repository's commit history for it
- Launches on the dashboard: a countdown to each upcoming site launch, and recent ones
- Stack and category breakdowns on the dashboard; a row opens the Projects grid filtered to it
- Recently opened projects on the dashboard are a compact list with open buttons; pinned projects keep the full card
- Notes and to-dos on the dashboard: add a to-do, or a multi-line note, check to-dos off, edit any item in place, remove one with Undo, and clear done to-dos; they are part of export, import and reset, and are stored unencrypted
- IBM Plex Mono for labels, serials and numerals across the app
- Headlines (page titles, the wordmark, project card names, empty states) use Black Ops One, bundled from `@fontsource/black-ops-one`.
- The dashboard fills the window: a sidebar on the left holds Needs attention, Recent, Launches and your links, and scrolls on its own beside the main board; fold it to a thin rail that still shows how many items need attention, and the choice is remembered

## 0.2.0 - 2026-11-22
- Dashboard: pinned and recent projects now show the same full card as the Projects screen, with copy path, pin and edit; a tag or category on a dashboard card opens the Projects screen filtered by it
- Project dossier page: open a project from its card name, a dashboard tile or a deep link to see its details laid out as one page, with its folder, git state, stack, links and a timeline
- Site details on each project: client, hosting, launch date, services used and notes, edited in the project dialog; notes are plain text and are not encrypted, so keep secrets out of them
- Search also finds projects by client, hosting or services
- "All projects" on the dossier returns to the grid with that project's card selected; the command palette has "Back to all projects"
- Deep link project-ops://open/projects/<id> now opens the project's dossier page instead of only scrolling to its card
- Project cards: the footer buttons are now in the order editor, terminal, folder
- Tags read in sentence case everywhere (the project page and the edit dialog), as typed
- A selected row in lists shows a 2 px accent bar
- The Editor button's accessible name now starts with "Editor"
- Status colours, toasts, the title block and the project stamp share one set of tones
- Form fields in the project and link dialogs can show an error message under the field
- Development builds have a Styleguide screen (Ctrl/Cmd+3) that catalogues every colour, component and pattern in dark and light; release builds do not include it

## 0.1.0 - 2026-11-18
- Project Ops: the starter template's eight demo apps are replaced by one screen that lists your coding projects as cards
- Scan folders in Settings: add parent folders such as ~/code_projects and each project inside is found, with its name, stack, git branch, last commit and uncommitted-changes marker
- Filter by category, tags (include or exclude), status and stack, search, and sort; filters are remembered between runs
- Edit a project's name, description, category, tags, status, pin and repo, site and docs links; rescans never overwrite your edits
- Open a project in the file manager, a code editor or a terminal, copy its path, and open its links; choose the editor and terminal in Settings
- Git runs only in repositories with a plain config, pinned to that folder; other repositories show branch and remote read from the .git folder
- Removing a project keeps it out of later scans, with Undo; a folder that disappears is marked missing
- Export, import and reset cover projects, scan folders and settings; exports contain folder paths from this computer
- Dashboard home screen: pinned projects and the projects you opened most recently as compact tiles, each one click from your editor, terminal or file manager
- Resource links on the dashboard: keep https links to hosting, domains and other tools under group headings; they are part of export, import and reset
- A Dashboard / Projects switch in the title bar
- One theme, Kojima, in light and dark with an accent colour override; the app opens on the dashboard
- Deep link project-ops://open/projects/<id> scrolls to a project
