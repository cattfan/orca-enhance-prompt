# Contract: the users file

The shape of `specs/001-full-project-review/review/users.md`: whose place the review took, what real users have said, what happened on each journey, and what users need. Field meanings and rules are in [../data-model.md](../data-model.md).

## The walks

Which journey is walked as which kind of user. This is the minimum; a walk may be added, none left out.

| Journey | Walked as |
|---------|-----------|
| J01 The first run up to a first enhanced prompt | K1 |
| J02 Enhancing and sending to an agent | K2, K7 |
| J03 Enhancing when the agent is in the chat view | K3 |
| J04 Choosing the context and seeing what was sent | K2, K5 |
| J05 Setting up, testing and switching models, and a model that fails | K1, K2 |
| J06 Automatic enhancement from the terminal | K4 |
| J07 Rules, structures and styles | K2 |
| J08 Attaching a file or an image | K2 |
| J09 Finding, reusing and removing a past prompt | K2 |
| J10 Skills, commands and spec-driven workflows | K6 |
| J11 The privacy switches and "delete everything" | K5 |
| J12 When something goes wrong | K1, K2, K4 |
| J13 After an update, and sending feedback | K2 |
| J14 A request written in another language | K7 |

Nineteen walks. The kinds of user: K1 the new user, K2 the daily user, K3 the chat-view user, K4 the hands-off user, K5 the careful user, K6 the workflow user, K7 the user in another language (spec FR-025).

## users.md

Headings, in this order and with these exact texts (the checks in [../quickstart.md](../quickstart.md) search for them):

```markdown
# Full Project Review: Users

## Kinds of user
### K1 The new user
**Comes for**: ...
**Set-up**: <language, sidebar width, theme, models, switches>
**Journeys**: J01, J05, J12
### K2 The daily user
...
### K7 The user in another language

## Feedback read
**Items found**: <number>
**Where**: <what was read: issues, pull requests and their comments, changelog entries>

| id | source | said | status | maps to |
|----|--------|------|--------|---------|
| FB-01 | ... | ... | answered · open · out of scope | ... |

## Journeys
### J01 as K1: The first run up to a first enhanced prompt
**Where**: <how it was walked>
**Outcome**: completed | completed with trouble | not completed | could not be walked

1. <what the user does> → <what they see>
2. ...

**Findings**: F-NNN | none · **Needs**: N-NN | none
**Not verified**: <what could not be walked, and what it would take> | none

## Needs
### N-01 <the need in the user's words>

- **Rank**: 1
- **Who**: K2, K7
- **Situation**: <when the need arises>
- **Evidence**: user report | journey | promise not kept | offered elsewhere: <the reference>
- **Weight**: <n> kinds of user · every use | sometimes | rarely · cannot finish | works around | minor
- **Touches**: none | <the promise or principle>

| Way to answer it | What it costs | Users approve again? |
|------------------|---------------|----------------------|
| A (recommended) ... | ... | yes · no |

**Why A**: <one or two sentences>
```

Rules a reader can check:

- All seven `### KN` sections are present. Every walk of the table above has a `### JNN as KN:` section with one `**Outcome**` line.
- A step says what the user sees, in the user's words and the user's language where the panel shows it, not what the code does.
- A walk that ended `completed with trouble` or `not completed` names at least one finding or need.
- `**Items found**` is a number, also when it is 0, and the table has that many rows.
- Every `### N-NN` has an `**Evidence**` line that starts with one of the four kinds and gives a reference. Ranks run from 1 without gaps.
- No need carries a "Changed" line: none is built.
