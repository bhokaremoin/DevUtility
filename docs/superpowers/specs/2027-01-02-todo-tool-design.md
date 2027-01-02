# Todo tool: design

Date: 2027-01-02
Status: design and look approved 2027-01-02; Mac experiments done, Google sign-in and iPhone push still to do

## Intent

One place for daily tasks, seen next to the day's meetings, on every device the owner uses: two Macs
and an iPhone. Adding a task must be fast enough to do without thinking, and each task remembers
everything that happened to it.

**Goals**

- Add a task in one line, with an optional day, time, duration, reminder and repeat.
- See tasks and Google Calendar meetings together in a day and a week view.
- The same tasks on every device, usable offline.
- Reminders that can be relied on, including on a phone that has not opened the app for days.
- A complete history: when a task was created, every change in between, and when it was done.

**Not in the first version:** subtasks, attachments, priority levels beyond one star, deadlines
separate from the planned day, tags, a month grid, shared lists, writing to Google Calendar, Android,
a web version, a home-screen widget.

**It would be a failure if** a task or its history were lost, a real meeting could be changed by this
app, company meeting data reached the cloud, or the app changed tasks in ways the owner did not ask for.

## Product decisions

Decided by the owner unless marked *(call)*: those were chosen while writing this and can be overridden.

### Where it lives

| Topic | Decision |
|---|---|
| Mac | Third DevUtility tool: own menu-bar icon, panel and shortcut, DevUtility key number `3`. |
| iPhone | A Todo tile in Toolbox (repo `daily-tools`), installed ad hoc with over-the-air updates. |
| Panel | Opens centered, with the cursor in the add field. Stays open until closed explicitly, like Snippets. 1000×680, minimum 640×420 *(call)*. |
| Shortcut | `⌃⌥T`. If another DevUtility shortcut already has these keys, Todo starts without one *(call)*. |

### A task

| Field | Rule |
|---|---|
| Title | The only required field. An empty title is refused with a message. |
| List | Exactly one. Starts as the device's default list. |
| Day | Optional. Without it the task is in "No date". |
| Start time | Optional, needs a day. Without it the task shows at the top of its day. |
| Duration | Optional, needs a start time. Drawn as 30 minutes when not set. |
| Reminder | Optional, off by default: at the start time, some minutes before it, or at a chosen date and time. |
| Repeat | Optional, needs a day: daily, chosen weekdays, weekly or monthly. |
| Important | A star. Starred tasks come first within their day. |
| Notes | Plain text. |

Status is one of `open`, `done`, `skipped`. Only a repeating occurrence can be skipped.

- **Times are wall-clock times** *(call)*: a task at 10:00 is at 10:00 wherever the device is. Meetings are
  moments in time and move with the time zone.
- **Clearing a day** also clears the start time, duration and repeat, and a reminder relative to the
  start time. The form says so before saving *(call)*.
- **Monthly on the 29th to 31st** uses the last day of shorter months *(call)*.

### Unfinished tasks

An open task whose day has passed shows in **Overdue** at the top of today, and keeps its original day.
Actions: move to today, pick a day, done, delete, and "Move all to today". Moving to today keeps the
start time if it is still ahead, otherwise clears it along with its duration, and the task then sits at
the top of today *(call)*. Nothing moves by itself. A task moved 3 or more times shows "moved N times".

### Repeating tasks

- Each occurrence is its own task with its own done mark and history.
- At most one occurrence of a series is open. When the next occurrence's day arrives, an older open one
  becomes `skipped`, recorded in the history as automatic. Exception *(call)*: one the owner moved to today
  or later stays open until that day has passed.
- Consequence *(call)*: a missed **daily** task is not in Overdue, because today's occurrence has
  replaced it; a missed **weekly** one stays in Overdue until its next day comes.
- Finishing an occurrence early does not create the next one until its own day.
- Editing or deleting asks: "Only this one" or "This and future ones". The second ends the current
  series the day before and starts a new one, so past occurrences never change.
- Future occurrences are drawn in the calendar as previews. Editing a preview creates that occurrence.

### Lists

Starts with **Work** and **Personal**. Lists can be added, renamed, recolored and deleted. Deleting one
asks which list receives its tasks; the last list cannot be deleted. Each device keeps its own default
list and its own filter. The filter hides tasks, it does not protect them: every device stores them all.

### Adding

One field that understands a small, documented grammar, with the parts it understood shown below it
before saving. Clicking a recognized part turns it back into plain title text.

| Part | Examples |
|---|---|
| Day | `today`, `tomorrow`, `fri`, `next monday`, `5 jan`, `in 3 days` |
| Time | `3pm`, `15:00`, `at 9` |
| Duration | `for 30m`, `for 1h 30m` |
| Repeat | `every day`, `every friday`, `every mon wed`, `every month` |
| Reminder | `remind 10m before`, `remind at 9am` |
| List | `#work` |
| Important | `!` as a word of its own |

- A time without a day means today, or tomorrow if that time has passed *(call)*.
- A weekday means the next such day, never today. `next monday` is the Monday of next week *(call)*.
- `at 9` means 09:00 and `at 3` means 15:00: hours 1 to 6 without am/pm are afternoon *(call)*.
- An unknown `#list` stays in the title and a message says the list does not exist.
- It is a rule-based parser on the device. No AI service.

Every field can also be set with pickers in the task's detail view.

### Calendar

- **Mac:** Today shows the task list on the left and the hours on the right. A switch shows a week.
  Tasks can be dragged onto an hour or moved by dragging their block, snapping to 15 minutes *(call)*.
  The pickers do the same without dragging.
- **iPhone:** the day's list and hour timeline, with a strip of dates on top. Times are set with pickers.
- Both have a small month picker for jumping to a date.
- Overlapping tasks and meetings share the width side by side.
- Meetings look different from tasks and cannot be dragged, edited or ticked.

### History, Completed and Deleted

- Every change is one entry: what changed, old value, new value, when, and on which device. Covered:
  created, title, notes, list, day, start time, duration, reminder, repeat, star, done, reopened,
  skipped, deleted, restored.
- Text edits are saved as one entry when the field loses focus, the panel closes or the app goes to the
  background, whichever is first.
- Entries cannot be edited, and are kept forever.
- **Completed:** searchable, grouped by the day tasks were done. Skipped occurrences are not in it.
- **Deleted:** tasks can be restored with their history, or removed for good after a confirmation.
  Removing for good erases the title, notes and history on every device; only an empty marker stays, so
  that a device that was offline does not bring the task back.

### Reminders

| Device | How |
|---|---|
| Mac | DevUtility schedules its own notifications with macOS. |
| iPhone | The cloud sends a push notification at the reminder time. The app schedules none itself, so none is doubled. |

- Buttons: **Done** and **Snooze 10 min**. Clicking the notification opens the task.
- Done, snooze and edits reach other devices when they sync. Devices that ring at the same moment all ring.
- Each device has a switch for its own reminders.
- The iPhone's Done and Snooze work from the lock screen without Face ID *(call)*: they reveal no more
  than the notification does. Opening the task still asks for Face ID.
- Signed out, only the Mac rings, because the cloud does not know the tasks.
- The cloud uses the time zone the iPhone last reported. After a flight, the phone corrects it the next
  time Toolbox opens.

### Google Calendar

- Settings has Connect, Disconnect and a checkbox per calendar. A device can have several accounts.
- Each device signs in by itself and reads straight from Google. Meetings are cached on that device and
  never reach Supabase. Disconnecting deletes the sign-in and the cache.
- Read-only permission: the app cannot change a meeting.
- A meeting shows title, time, place, attendees, a Join button for a video link and "Open in Google
  Calendar".
- Refreshed when the panel or app opens and every 5 minutes while visible *(call)*. When a refresh fails,
  the cached meetings stay with "Last updated …"; when Google rejects the sign-in, it says "Reconnect".

### Account

- Optional. Without it Todo works fully on one Mac. Signing in adds sync.
- Sign-in by emailed link. Looking for an easier way on the work laptop, such as approval from the
  phone, belongs to step 2.
- Signing in on a device that already has tasks merges them into the account.
- Signing out keeps the tasks on the device and stops syncing. Signing in with a different account is
  refused until the local tasks are removed, so two people's tasks never mix *(call)*.
- **Only the owner can sign in at first** *(call)*. DevUtility is public, so an open sign-up would let
  strangers store data in the owner's Supabase project. Others see "Sync isn't available yet".

### Look (approved from a clickable mockup)

- **Mac:** the add field spans the top, the task list is on the left and the calendar on the right. Task
  details and meetings open in a pane on the right, over part of the calendar, so the list stays visible.
  In the week view the list gets narrower. Header: Day and Week switch, Completed, Deleted, Settings.
- **Free time:** the day view labels gaps of 45 minutes or more between 9:00 and 18:00 ("2 h free"), from
  now on for today.
- **Tasks and meetings:** tasks are solid blocks in their list's color; meetings are grey and striped;
  future repeats have a dashed outline.
- **iPhone:** one scroll with tasks first, then the hours. The add field stays at the bottom. It uses
  Toolbox's own colors, light and dark.

## Architecture

```
  Mac (DevUtility)                 Cloud (Supabase)              iPhone (Toolbox)
  Todo panel                                                     Todo screens
     |                                                              |
  todo core (TypeScript, shared)                                 todo core
     |                                                              |
  SQLite  <---- sync ---->  Postgres, one owner's rows  <--- sync -> SQLite
     |                          |
  macOS notifications       reminder job, every minute ---- push ---> iOS notification

  Google Calendar ---- read only ----> each device separately, cached there
```

### Parts

| Part | Responsibility |
|---|---|
| Todo core | Quick-add parser, repeat rules, overdue and ordering, history entries, sync engine, repositories. No UI and no platform imports. Talks to storage through a small `Database` interface, as in Gym Tracker. |
| DevUtility UI | `src/tools/todo/`, one `ToolRegistry` entry, a `toggleTodo` shortcut name. |
| DevUtility native | SQLite access, notifications, Keychain, sign-in callbacks, dragging if JS alone cannot do it. |
| Toolbox UI | Screens under `src/app/tools/`, logic in `src/tools/todo/`. |
| Supabase | Tables, row level security, the reminder job. |
| Google client | One `CalendarSource` interface with a Google implementation and a fake for tests. |

**Sharing the core** *(call)*: it is written in this repo under `src/tools/todo/core/` and copied into
Toolbox by a script that records the source commit. A test in Toolbox fails when the copy was edited by
hand. A published package would add a release step to every change, for two consumers with one owner.

### Data

Every synced table has `id`, `created_at`, `updated_at`, `deleted_at`, following Gym Tracker. In
Postgres the primary key is `(user_id, id)`.

| Table | Holds |
|---|---|
| `lists` | name, color, position |
| `tasks` | title, notes, list, day, start time, duration, reminder, star, status, done at, snoozed until, series, occurrence day |
| `task_series` | the repeat rule, the values new occurrences start with, first and last day |
| `task_history` | task, kind, field, old value, new value, time, device name, automatic or not. Append-only. |
| `devices` | name, push token, time zone, reminders on or off |
| `reminder_deliveries` | cloud only: which reminder went to which device, so none is sent twice |

Device-only: default list, filter, reminder switch, connected Google accounts, meeting cache. Sign-in
tokens (Supabase and Google) are in the Keychain, never in SQLite or AsyncStorage.

- **A change and its history entry are written in one transaction.** One function per action; screens
  never write to tables directly.
- **Fixed ids where two devices could create the same thing:** an occurrence's id is derived from its
  series and day, an automatic skip's entry from the occurrence, and the two starting lists have fixed
  ids. Two offline devices then produce one row, not two.

### Sync

Gym Tracker's design: triggers queue local changes, `syncNow` uploads then downloads by the server's
timestamp, and the later `updated_at` wins for the whole task. History rows are only ever added, so both
devices' edits remain visible even when one lost. Runs after a change, when a window or the app opens,
and every minute while the Mac app runs *(call)*. Settings shows the last sync and any error.

A whole-task rule means that changing the title on one offline device and the day on another keeps only
the later of the two. The history shows the lost edit, so it can be redone.

### Reminder job

A scheduled job runs each minute, finds reminders that are due in the phone's time zone and sends them
through Expo's push service. It works out repeating tasks from `task_series` with the same core code, so
a daily reminder rings even when no device has been opened to create that day's occurrence. Reminders
more than 15 minutes late, for example after an outage, are sent marked "Missed" *(call)*.

## Approaches considered

| Topic | Chosen | Instead of |
|---|---|---|
| Storage and sync | Supabase with a local copy: works offline, proven in Gym Tracker | iCloud (Apple only, native on both sides); own AWS backend (a server to run for one user) |
| Calendar | Google directly: fresher, view-only permission | Apple's calendar access: simpler and more likely to pass company rules, but no view-only permission. It is the fallback if the company blocks the app. |
| iPhone reminders | Sent from the cloud | Scheduled on the phone: misses tasks added on a Mac until the app opens |
| Mac storage | SQLite | AsyncStorage, which the other tools use: it rewrites everything on each change, and history only grows |

## Facts that shape the work

- **Supabase free plan:** two active projects, and a project with little database activity for a week is
  paused. The reminder job should keep this one active; confirm it. Check how many projects are active
  before creating one.
- **Google:** while the OAuth app is in "Testing", sign-ins expire after seven days, so it must be set to
  "In production". Google then probably shows an "unverified app" warning; the experiment confirms it.
- **Google sign-in differs by platform:** loopback address with PKCE on the Mac; Google has ended that
  flow for iOS clients, so the iPhone needs its own client ID.
- **Company accounts:** a Google Workspace administrator can block outside apps.
- **Toolbox:** push needs a real device build, not Expo Go. Notifications, SQLite and Google sign-in are
  native additions, so the app version must be raised and a new ad hoc build installed.
- **DevUtility runs without Hermes and on the old architecture.** Check every library against that.
- **macOS may end the app without warning** (`NSSupportsSuddenTermination`), so nothing may wait in
  memory to be saved.
- **Public repo:** no project IDs, keys, emails or company names in code, docs or test data. Release
  builds get their configuration at build time.

## Order of work

**0. Experiments** (throwaway code, before anything depends on them)

1. Google sign-in with the work account on the work laptop.
2. Dragging a task onto an hour in React Native for macOS.
3. A push from Supabase reaching the iPhone, with its buttons working while Toolbox is closed.
4. SQLite in the Mac app: an existing library, or a small Swift module over the system's SQLite.

Results so far (2027-01-02, local branch `spike/todo-mac`, not for merging):

- **Dragging works with React Native's own `PanResponder`**, no native drag code. The Todo panel must not
  be movable by its background: with `isMovableByWindowBackground` on, as in the other panels, the drag
  moves the window instead. With it off, a drop landed on the exact quarter hour. Make this a
  `ToolDefinition` field. Check that the header still moves the window.
- **SQLite: a small Swift module over the system's SQLite.** Rollback, Unicode, constraint errors and data
  surviving a relaunch all worked; 2000 writes in one transaction took about 80 ms. `op-sqlite` 19 needs a
  `callInvoker` hook that React Native 0.76 does not have, and `react-native-quick-sqlite` is deprecated.
- **Testing a drag:** the runner had no permission to post mouse events in the new build folder, and macOS
  drops them silently. `XCUICoordinate.click(forDuration:thenDragTo:…)` drags without that permission.

Experiments 1 and 3 need the owner and do not block step 2; they come before steps 4 and 3.

**1. Mockup** of the whole design, Mac and iPhone, for approval.

**2. Mac todo:** everything above on one Mac, without account, sync or Google. Tables already have the
columns sync needs.

**3. Sync and iPhone:** Supabase, sign-in, Toolbox screens, cloud reminders, second Mac.

**4. Google Calendar** on the Macs and the iPhone.

Each of steps 2 to 4 gets its own plan, tests, review and release.

## Existing installs

- Clipboard and Snippets data and shortcuts are untouched. Todo uses a new database file.
- The update adds a menu-bar icon and takes `⌃⌥T`, so Settings opens once, as it did for the DevUtility key.
- macOS asks for notification permission when the first reminder is set, not at launch. If refused, the
  reminder field says reminders are off and links to System Settings.

## Testing

- **Jest:** parser, repeat rules (month ends, leap years, clock changes), overdue, history entries, and
  sync between two in-memory devices, including both offline at once.
- **XCUITest:** every behavior above that a Mac user can see, through page objects.
- **Maestro:** the main path and the main failure on the iPhone.
- **Fixed clock:** the E2E build accepts a start date and time, so tests never depend on today.
- **No real services:** Google and Supabase are replaced by local fakes. The reminder job is tested against
  a local Supabase.
- `--e2e-reset` also deletes the Todo database.

## Left to the builder

Exact table columns and indexes, the SQLite library, how dragging is done, error wording, and the visual
design, which the mockup settles within the existing slate and indigo theme.
