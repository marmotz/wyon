# Decisions

Log of the validated functional decisions.

| # | Decision | Source |
|---|---|---|
| D1 | The software adapts to the author, not the other way round (architect, gardener, inspired) | Discussion 1 |
| D2 | "Ideas and world" pillar: essential | Discussion 1 |
| D3 | "Structure" pillar: essential; organising with the mouse (drag and drop, drawn links) | Discussion 1 |
| D4 | "Writing" pillar: entirely with the keyboard, basic literary styles, automatic indent | Discussion 1 |
| D5 | Quick capture: free page without a framework, categorised afterwards | Discussion 1 |
| D6 | Progress tracking: validated | Discussion 1 |
| D7 | Export to all common formats | Discussion 1 |
| D8 | Writing aids: foundation without AI, no AI built into WYON | Discussion 1, clarified in 3 |
| D9 | Key word: **freedom**. Nothing is mandatory (fields, order, online or offline mode) | Discussion 2 |
| D10 | No mandatory data in sheets; consistency checks work with what exists, otherwise they do not check. Useful information is suggested, never imposed | Discussion 2 |
| D11 | One project per work at first; keep in mind a library shareable between projects (sagas) | Discussion 2 |
| D12 | Collaborative work in scope, built in small bricks | Discussion 2 |
| D13 | Multilingual: interface and typography of the work; French and English at first | Discussion 2 |
| D14 | Local files in readable text format, controlled by the author | Discussion 2 |
| D15 | Synchronisation: neither online nor offline is ever mandatory | Discussion 2 |
| D17 | A categorised capture note becomes the target element directly; the capture note no longer exists | Discussion 3 |
| D18 | Co-author: uses WYON, access to the whole project, automatic merge of changes | Discussion 3 |
| D19 | Reviewer and editor: access to the work only, read-only; their changes are **suggestions** that the authors accept, refuse or modify, with possible discussion | Discussion 3 |
| D20 | Co-writing conflicts: smart merge if possible, otherwise comparison screen with a choice | Discussion 3 |
| D21 | Synchronisation is not a priority for a solo author, **required** as soon as co-writing is offered | Discussion 3 |
| D22 | No AI in WYON. External AI chosen and run by the user; WYON provides format documentation and skills | Discussion 3 |
| D23 | Tolerant reading of files: an imperfect file never becomes unreadable, nothing is lost | Discussion 3 |
| D24 | Consistency checks on free text: skills for an external AI, outside WYON | Discussion 3 |
| D25 | Exchange with editors and reviewers: annotated Word export and import of the feedback into WYON | Discussion 4 |
| D26 | First collaborative brick: **Word handling only**. Co-writing and synchronisation afterwards, without urgency | Discussion 4 |
| D27 | **Single desktop application** at first; no website and no web reading access for now | Discussion 4 |
| D28 | AI consistency skills, by priority: overall story consistency, physical description of characters, chronology, settings and places | Discussion 4 |
| D29 | AI action skills: create a blank sheet, edit fields, etc. No MCP server: the AI uses skills to produce compatible files | Discussion 4 |
| D30 | **Configurable** version history: by number (up to unlimited) and/or by duration | Discussion 4 |
| D31 | Sheet types: character, place, object, organisation, event, scene, idea, environment, documentation. No custom sheet for the moment | Discussion 5 |
| D32 | The same entity that differs by period or universe = several sheets linked together, no evolving fields | Discussion 5 |
| D33 | Scenes have two orders: chronological and narrative | Discussion 5 |
| D34 | On Word import, feedback stays visible and attached to the passage even if the text has changed since the export | Discussion 5 |
| D35 | Export = version as if finished (title, chapters, text, footnotes). Footnotes easy to add in the editor | Discussion 5 |
| D36 | Imported feedback is attributed to a person designated at import; authors reply in WYON; on export, choice of the target people whose feedback and replies are included in the Word file | Discussion 5 |
| D37 | History: 10 versions by default, no default duration, configurable | Discussion 5 |
| D38 | Manuscript templates: British English, American English and French | Discussion 5 |
| D39 | Progress status, links and appearances in scenes: common to **all** sheets | Discussion 5 |
| D40 | Character: one or several identities, each with first name, last name and contextual nicknames | Discussion 5 |

| D41 | Appearances can be entered in advance (list or drag to a scene), even if the scene is not written. Documentation: URL, images, sounds, videos, viewable in WYON | Discussion 6 |
| D42 | A link to a character with several identities lets you choose the identity | Discussion 6 |
| D43 | Chronology in relative order (before, after, at the same time), without mandatory dates | Discussion 6 |
| D44 | Footnotes: per-project setting, footnotes by default | Discussion 6 |
| D45 | People (reviewers, editors) specific to each project | Discussion 6 |
| D46 | British and American English are distinct, including in the interface, each with its own localisation | Discussion 6 |

| D47 | While writing a scene, the linked sheets (including planned appearances) are shown automatically in a consultable panel | Discussion 7 |
| D48 | Documentation media embedded in the project | Discussion 7 |
| D49 | Order relations symmetrical and consistent by construction; two timelines (chronological and narrative); no conflict possible from the interface | Discussion 7 |
| D50 | On opening the project, consistency check of the files; problems (manual or AI edits) are reported without blocking or being fixed on their own | Discussion 7 |
| D51 | Global settings: application language, history. Per-project settings: footnotes, language of the work, manuscript template | Discussion 7 |
| D52 | Suggested fields of the sheet types: validated | Discussion 7 |

| D53 | Sheets linked to a scene: opened immediately and automatically in the panel while writing | Discussion 8 |
| D54 | Sheet panel: manual opening, closing (even of automatic sheets), navigation by links, collapsing, reordering, pinning | Discussion 8 |
| D55 | On opening: a window listing consistency errors with tools to fix them; never blocking. Errors: contradictory order, link to a non-existent sheet, non-existent field, unauthorised format. Problems shown again on the sheet concerned (field in red). Sheet entirely unreadable: the author is warned | Discussion 8 |
| D56 | Next topic: the UX (screens and navigation), starting from a proposal in [ux/screens.md](ux/screens.md) | Discussion 8 |
| D57 | No size limit for embedded media. Synchronisation is not provided at first (required only for co-writing, phase 2): the author synchronises their files with their own tools | Discussion 8 |

| D58 | Screen organisation validated: one window, areas (project home, inbox, story bible, plan, writing, feedback, progress), sheet panel and quick capture everywhere | Discussion 9 |
| D59 | Action palette reachable by shortcut: immediate access to an area, a sheet, an action | Discussion 9 |
| D60 | Link map view (mind map) of all sheets, the main tool for creating links with the mouse | Discussion 9 |
| D61 | Configurable start-up (project list or opening the last project); each project has a home page with statistics | Discussion 9 |
| D62 | The text container is free: a work can fit in a single container (poem, article, short story) or have several, at as many levels as wanted. The term "scene" is to be replaced with a neutral term | Discussion 9 |
| D63 | Plan views essential at first: tree, cards, chronological timeline, narrative timeline | Discussion 9 |

| D64 | Every action doable with the mouse has its equivalent in the action palette and a keyboard shortcut, configurable in the application settings | Discussion 10 |
| D65 | Link map: everything shown by default, filters by type, by text search, by linked sheet | Discussion 10 |
| D66 | Project home statistics validated: words written, progress by status, goals, recent activity, pending problems | Discussion 10 |

| D67 | Vocabulary: **Section** = group (contains sections and texts, can be nested); **Text** = written content, leaf of the tree. Replaces "scene": the sheet type "Scene" becomes "Text (and Section)" | Discussion 11 |
| D68 | A section or a text can receive a free label ("part", "chapter", "scene", "poem") without changing its behaviour | Discussion 11 |

| D69 | Editor: one text at a time, tabs to switch between texts, sheet panel alongside; shortcut to create a new text (outside the plan: the author places it afterwards) | Discussion 12 |
| D70 | Actions on selected text (shortcut, palette, right-click): link to a sheet, create a sheet from the text (choice of type, sheet opened on the side, to be filled in now or later), add a note | Discussion 12 |
| D71 | Notes: created by shortcut, button, palette or right-click; superscript marker; visual distinction between footnotes and author notes; comments shown in the margin; list of notes per text, section or work | Discussion 12 |
| D72 | Versions: a version is recorded when the author leaves the text; meanwhile they are editing the next version | Discussion 12 |
| D73 | Version list: date, time, number of additions and deletions; a click shows the difference from the current version | Discussion 12 |
| D74 | Fine-grained restore: apply a change from the old version to the current one, or edit the current version directly from the difference screen | Discussion 12 |
| D75 | Appearance: centred and justified text, no distraction-free mode for the moment, several themes (light preferred, dark too) | Discussion 12 |
| D76 | Fonts: main criterion readability, then aesthetics; list to be established after research | Discussion 12 |
| D77 | Basic styles and dialogue conventions according to the language of the work (French, British English, American English), to be checked against a typographic reference; default shortcuts decided action by action (only for frequent actions) | Discussion 12 |

| D78 | All notes (footnotes, author notes, feedback) are shown in the margin, distinguished by icon and colour; a single display mode | Discussion 13 |
| D79 | Author notes: resolved state (checkbox); linking possible to a sheet, not to a field | Discussion 13 |
| D80 | Difference between versions: side-by-side or inline display, as chosen; Git-like highlighting, clarity for the author above all | Discussion 13 |
| D81 | Starting fonts: sans-serif, modern and pretty | Discussion 13 |
| D82 | Typography: global profiles reusable across works, starting from an established standard, editable and multipliable (even several per language); everything is configurable (dashes, spaces, hyphenation, indents, line spacing, paragraph spacing, etc.) | Discussion 13 |
| D83 | Shortcuts: every action gets one at first; remove some if there are too many | Discussion 13 |

| D84 | Starting statuses: "To complete" and "Done", no "final"; list editable by the author in the application settings | Discussion 14 |
| D85 | Progress tracking validated: counting (manuscript, footnotes included, total and net of the day), goals (day, computed from the deadline or entered; project with a possible date; section or text) | Discussion 14 |
| D86 | The manuscript template is merged into the typography profile: a single concept "typography and layout profile", in two parts (text rules, layout) | Discussion 14 |
| D87 | Starting profiles (French, British English, American English) based on the research results, to be confirmed against a reference | Discussion 14 |

| D88 | Writing streak retained (optional); writing calendar in the style of GitHub contributions, colour according to the quantity written per day | Discussion 15 |
| D89 | Fonts: all candidates offered, Atkinson Hyperlegible Next by default, choice in the application settings | Discussion 15 |
| D90 | Typography and layout profile: two-part split validated; starting rules to be checked against a reliable reference before implementation | Discussion 15 |

| D91 | Inbox validated: classification into a new sheet, a new text in the plan or addition to an existing sheet; splitting a note by selection; recoverable trash; counter without reminders; quick capture only while WYON is open (no global shortcut) | Discussion 16 |

| D92 | Correction of D91: a capture note becomes a new sheet or a new text; it is **not** added to an existing sheet | Discussion 17 |
| D93 | Word exchange validated: invisible anchors in the export (text comparison as a fallback), one file can contain the annotations of several people (automatic separation by Word author name, association with people of the project), pure formatting changes ignored at first, re-export with previous feedback and its status | Discussion 17 |

| D94 | Text edited without tracked changes in Word: WYON compares the received file with the exported version and derives suggestions from it | Discussion 18 |
| D95 | End of the functional phase: synthesis in [synthesis.md](synthesis.md); the technical phase will follow, derived from the needs | Discussion 18 |
| D96 | Synchronisation goes through a **server managed by WYON** (account, simple connection), **optional**: an author who is alone or prefers their own tools does not need it. A subscription is a lead, not a decision. Clarifies D21 and D27: it is a synchronisation service, without a web interface | Technical 10 |
| D97 | The server is a **paid service (SaaS) operated by WYON**: no self-hosting, protocol neither published nor publicly documented. Data on it is **end-to-end encrypted**: the server never reads the manuscripts. Clarifies D96 (the subscription pays for the service, never for access to the data) | Technical 11 |
| D98 | Interface: **Inter** font (embedded) for the application and the editor by default, 5 warm colour palettes (Honey by default, Terracotta, Sage, Plum, Powder pink), each in light and dark, selectable in the application settings. Replaces Atkinson Hyperlegible Next as the default of D89 (still offered) | User feedback on the UI |
| D99 | The inbox disappears, which completes D91 and D92: quick capture asks for classification right away (Text at the root of the plan, or a sheet type, last choice preselected) and creates the element directly. No more note splitting or note trash; remaining notes become idea sheets when the project opens | User feedback on the UI |

Note: in rows D31, D33, D39, D41, D47, D53 and D62 above, "scene" is the original word; it now reads "text" (see D67).

D16 (optional AI on files) is replaced by D22.

D96 clarifies D27: the application remains desktop only, without a website; the server only synchronises.

D99 completes D91 and D92: the inbox no longer exists.
