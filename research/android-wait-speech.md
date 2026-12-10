# How the Android boppin app tells a screen reader about a wait that shows no words

Research for [How does the Android boppin app tell a screen reader about a wait that shows no words?](https://github.com/IIxauII/boppin/issues/297),
a ticket of [Map: a Paste box in thumb's reach, and the record as the wait](https://github.com/IIxauII/boppin/issues/247).
Read on 2026-12-10. Nothing was run: no build, no emulator, no phone, no TalkBack.

## The answer in short

The record carries the words. It stays in the accessibility tree the whole time as a polite live region with no
description. When the wait starts its content description becomes "bopping", at 2 s it becomes the second line,
and when the wait ends the description goes away. No words show, and nothing is spoken through the deprecated
announcement.

This is the lead from [What tells the wait besides the turning record?](https://github.com/IIxauII/boppin/issues/261).
The documentation backs it, and the source of Compose and of TalkBack shows the path the words take. Whether a
phone really speaks them, and when, only TalkBack on a phone can show.

## How to read the claims

Each claim says where it comes from:

- **Stated**: Android's or Compose's documentation says it.
- **Source**: read in the source code that is named. It is what that version does, not a promise.
- **Inferred**: a conclusion drawn here from the two.

What was read:

| What | Version | Where |
| --- | --- | --- |
| Android's documentation | as published on 2026-12-10 | developer.android.com |
| Android's `View.java`, `AccessibilityEvent.java` | Android 8.0, 16, 17 and `main` | [AOSP][view16] |
| Compose UI, Foundation | 1.13.1, what the Android boppin app's Compose BOM 2026.12.00 pins ([BOM][bom]) | the sources jars on Google's Maven ([UI][ui-jar], [Foundation][foundation-jar]) |
| TalkBack | 16.2 ([`version.gradle`][tb-version]), pushed 2026-03-18 | [google/talkback][tb] at commit `229212f` |
| Accessibility Test Framework | 4.1.1, what Compose 1.13.1's test artifact depends on ([pom][a11y-pom]) | [its repository][atf] at commit `c65cab0` |

The TalkBack on a given phone can be older or newer than the source read here.

## 1. What Android 16 deprecates

**Stated.** Android 16 deprecates "accessibility announcements, characterized by the use of
`announceForAccessibility` or the dispatch of `TYPE_ANNOUNCEMENT` accessibility events", because they "can create
inconsistent user experiences for users of TalkBack" and alternatives serve more assistive technologies
([Android 16 behaviour changes, "Deprecating disruptive accessibility announcements"][a16]).

**Stated.** Both are marked deprecated in API level 36. The method's own text: "The event generated with this API
carries no semantic meaning, and accessibility services may choose to ignore it" ([`View.java`, Android 16][view16-announce];
[`TYPE_ANNOUNCEMENT`][event16-announce]).

**Stated.** What Google names in its place ([same page][a16], and the method's documentation):

| For | View | Compose |
| --- | --- | --- |
| "significant UI changes like window changes" | `Activity.setTitle`, `setAccessibilityPaneTitle` | `Modifier.semantics { paneTitle = … }` |
| "changes to critical UI" | `setAccessibilityLiveRegion` | `Modifier.semantics { liveRegion = LiveRegionMode.Polite }` or `Assertive`, "used sparingly as they may generate announcements every time a View is updated" |
| "state changes to views" | `setStateDescription` | `stateDescription` |
| errors | `CONTENT_CHANGE_TYPE_ERROR` with `setError` | `error(…)` |

**Not stated.** That the live region's element must show. The page speaks of a view; "a visible element" was this
map's reading. Section 2 finds what stands behind it in Compose's source.

**What it still does on Android 8 to 16.**

- **Source.** The method's body is the same in Android [8.0][view8-announce], [16][view16-announce] and
  [17][view17-announce]: when an accessibility service is on, it sends one `TYPE_ANNOUNCEMENT` event with the text.
  Android 16 changed the marking, not the behaviour.
- **Stated.** The behaviour changes pages of Android 16 and of Android 17
  ([all][a17-all], [targeting 17][a17-target]) describe no change in what the call does.
- **Source.** TalkBack 16.2 still speaks such an event: the event's text, with a vibration
  ([`EventTypeAnnouncementFeedbackRule`][tb-announce]).
- **Inferred.** Today the announcement would be spoken on Android 8 to 17. The risk is a later TalkBack, or
  another screen reader, that takes up the offer to ignore it.
- **Source.** Compose UI 1.13.1 has no announcement of its own: `announceForAccessibility` and `TYPE_ANNOUNCEMENT`
  appear nowhere in [its sources][ui-jar]. The Android boppin app would call the deprecated method on
  `LocalView.current`.

## 2. A live region on the record, with no text that shows

The question: is "bopping" spoken when the wait starts, and the second line when the description changes at 2 s?

### What the documentation promises

**Stated.** A live region "indicates to accessibility services whether they should automatically notify the user
about changes to the view's content description or text" ([`setAccessibilityLiveRegion`][view16-live]). Android 8.0
says the same ([`View.java`, Android 8.0][view8-live]). Compose repeats it for a node: "changes to the node's
content description or text" ([`liveRegion`][compose-live]).

**Stated.** Polite: "updates to the region should be presented to the user"; "a screen reader may queue changes as
announcements that don't disrupt ongoing speech". Assertive interrupts and is "only for critical, time-sensitive
information" ([`setAccessibilityLiveRegion`][view16-live]).

**Stated.** "Don't use live regions for frequently-updating UI elements (e.g., progress bars)"
([same][view16-live]); "Live regions shouldn't be used on content that updates frequently, such as countdown
timers" ([Compose semantics guide][compose-semantics]).

**Inferred.** A content description that changes is named beside text, so an element with a description and no
text is covered. Two changes in a wait of up to 15 s is not "frequent".

The documentation promises what services *should* do. It doesn't say what TalkBack says or when.

### What Compose 1.13.1 sends (Source)

All in `AndroidComposeViewAccessibilityDelegateCompat.android.kt` of the [UI sources jar][ui-jar], unless named.

- A node's `liveRegion` becomes the accessibility node's live region, polite or assertive (lines 862–869).
- When a node that was already in the tree gets a new content description, Compose sends
  `TYPE_WINDOW_CONTENT_CHANGED` with `CONTENT_CHANGE_TYPE_CONTENT_DESCRIPTION`, from that node (lines 2854–2861).
  A description that appears where there was none counts as new (line 2727).
- A property that is taken away sends a plain content change from the node (lines 3051–3062).
- A node that *enters* the tree gets no such event: its parent sends a subtree change (lines 3209–3215). A node
  that is newly laid out, or that moves, sends a subtree change from itself (`onLayoutChange`, lines 2538–2551;
  `NodeCoordinator.kt` lines 264, 469 and 675). That second event is what carries today's "bopping", a text that
  appears with its live region.
- Only nodes with a part on the screen that no sibling covers take part
  (`SemanticsOwner.kt`, `getAllUncoveredSemanticsNodesToIntObjectMap`, lines 168–366). A node of no size sends
  nothing. A transparent node is told to services as not visible (`SemanticsOwner.kt` lines 146–157; delegate
  line 852).

**Inferred.** This is what "a live region on a visible element" rests on in Compose: words on an element of no
size or no opacity don't reach a screen reader as a live region. The record qualifies: it shows, and it has a size.

### What TalkBack 16.2 does with it (Source)

- A content change whose source node is a live region is spoken: the node's whole description, which for a node
  with only a content description is that description
  ([`EventTypeWindowContentChangedFeedbackRule`, lines 129–137][tb-content]).
- Polite is queued and not cut off by newer speech; assertive interrupts ([lines 401–408][tb-content-queue]).
  Polite is not spoken while the microphone is in use ([lines 182–194][tb-content-mic]).
- A content change from a node that is no live region is spoken only when that node, or one above it, has
  TalkBack's focus ([lines 338–376][tb-content-focus]).
- The same words are skipped while they are queued or spoken, and for 1 s after
  ([`SpeechControllerImpl`][tb-skip]).
- The setting "Speak all progress updates" (Verbosity) is on by default
  ([default][tb-pref-default], [its words][tb-pref-words]). When someone turns it off, a second change from the
  same node within 30 s is not spoken ([`WindowContentChangeAnnouncementFilter`][tb-filter]). Touching the screen
  starts the count again.

### So (Inferred)

With the record kept in the tree as a polite live region:

| Moment | What Compose sends | What TalkBack 16.2 says |
| --- | --- | --- |
| The wait starts: description becomes "bopping" | content description change, from the record | "bopping", after what it is saying |
| 2 s: description becomes the second line | content description change, from the record | the second line; nothing for someone who turned "Speak all progress updates" off |
| The wait ends: description is taken away | plain content change, from the record | nothing: the record has no words |
| Someone moves TalkBack's focus onto the record in a wait | – | the line the record carries then |

Idle, the record has no description, so TalkBack doesn't stop on it, as today's design means it to.

**Only a phone can show:**

- that TalkBack speaks both lines at all, on the oldest and the newest Android the Android boppin app supports;
- when "bopping" is heard: it queues behind the key or the Suggestion that TalkBack is still naming;
- what a short wait sounds like. With no shortest time, an answer at 0.3 s can take the description away before
  TalkBack has read it, or "bopping" can come right before the Bop page's title;
- whether the record's flight makes TalkBack say a line twice (see "For the spec");
- what other screen readers and a braille display do with it.

## 3. The other documented routes

| Route | What the documentation says it is for | What TalkBack 16.2 says (Source, Inferred) | Verdict |
| --- | --- | --- | --- |
| **The record's description, record a polite live region** | "changes to critical UI" (Stated) | "bopping" at the start, the line at 2 s | Recommended |
| **The deprecated announcement** (`LocalView.current.announceForAccessibility`) | Nothing any more: deprecated in API 36, "services may choose to ignore" (Stated) | The exact words, at the start and at 2 s, with a vibration. Works on Android 8 to 17 today | Runner-up, as the fallback |
| **A pane title** on the screen or the record | "window-like" parts such as a bottom sheet; "significant UI changes like window changes" (Stated). Documented from Android 9 only; "TalkBack uses pane titles as identifiers" (Stated, [principles][principles]) | Takes the title as the window's title ([`WindowEventInterpreter`][tb-pane]). Spoken as a new screen. The same path sets TalkBack's focus anew after a screen change; whether it moves here was not traced | No: a wait is no new window, and Android 8 isn't covered |
| **A state description** on the record, no live region | "state changes to views" (Stated) | Nothing, unless TalkBack's focus is on the record: after a paste it is on the Paste box or the keyboard | No by itself |
| **A state description on a live region** | – | Spoken, as part of the node's description | Works, but the description is the simpler carrier: the record has no other name for a state to add to |
| **Progress semantics** (`Modifier.progressSemantics()`, an indeterminate `progressBarRangeInfo`) on the record | "custom components that track progress" (Stated, [Compose semantics guide][compose-semantics]) | Nothing at the start unless focused. On focus: the node is a progress bar with Compose's own state "In progress" ([strings][ui-strings]; delegate lines 1008–1023 and 3791–3819). The role's words and their order are TalkBack's and were not traced | No by itself. Added to the live region it would speak more than the two lines |
| **Words on an element that doesn't show** (no size, or transparent) | Not a documented route | Nothing reaches TalkBack as a live region (section 2) | No |

On progress semantics: Android 16 adds `RANGE_TYPE_INDETERMINATE` so that services "more consistently provide
feedback for progress indicators" ([Android 16 features][a16-features], Stated). Compose 1.13.1 doesn't set it: for
an indeterminate indicator it sets the class name and the state text only (Source, delegate lines 1008–1023).

## 4. What the Android Screens accessibility check would flag

[Android Screens checks accessibility and the largest text size](https://github.com/IIxauII/boppin/issues/211) is
not built yet. This assumes it uses Compose's documented way: `enableAccessibilityChecks()` from
`ui-test-junit4-accessibility`, which runs the Accessibility Test Framework
([Compose accessibility testing][compose-testing], Stated).

**Stated.** It needs API 34 or newer and doesn't work under Robolectric
([`AndroidComposeTestRuleExt.android.kt`][a11y-jar]). The checks run when a test performs an action or calls
`tryPerformAccessibilityChecks()`.

**Source.** The framework's fourteen checks ([`AccessibilityCheckPreset`][atf-preset]) look at one moment of the
screen: labels, contrast, touch target size, duplicate and redundant labels, class names, traversal order, text
size. None looks at live regions, at events, or at what is spoken when something changes.

**Inferred.** So no route is flagged *for how it speaks*, and the check can't tell a wait that is spoken from one
that isn't. A wait is checked at all only when a test holds one (a hand-written answer with `"holdSeconds"`) and
runs the checks during it.

Per route, during a wait (Inferred from the checks' source):

| Route | Flagged |
| --- | --- |
| The record's description, live region | Nothing, if the description holds none of the words below and the record offers no tap to accessibility. The label check passes: the record has a description ([`SpeakableTextPresentCheck`][atf-speakable]) |
| The deprecated announcement | Nothing: the tree is the same as with no words at all. The Kotlin compiler warns of the deprecated call |
| A pane title | Nothing: no check reads pane titles |
| A state description | Nothing: the framework counts a state description as spoken text ([`ViewHierarchyElementUtils`][atf-utils]) |
| Progress semantics | Nothing: "In progress" counts as spoken text. The node becomes a `ProgressBar` to the checks |
| Today's "bopping" text | The text contrast check looks at it, a muted grey, as at every text. With no words on the screen there is nothing for it to look at |

Three things to keep the recommended route clean:

- **No role on the record.** With `Role.Image` Compose names the node an `ImageView`
  (`SemanticsUtils.android.kt` line 121), and the image contrast check then measures the black record against a
  dark background ([`ImageContrastCheck`][atf-image]). Without a role that check doesn't run on it.
- **Words to keep out of the two lines**, in English: the framework warns when a content description names an
  element's type ("button", "checkbox"), a state ("checked", "selected" and their opposites) or an action
  ("click", "tap", "swipe") ([`RedundantDescriptionCheck`][atf-redundant]). "bopping" has none. The check runs in
  English only.
- **The record's tap.** See the next section.

The largest text size: the wait shows no words on any route, so nothing can wrap or be cut off.

### Beside the question: the record's tap is told to accessibility today

**Source.** In `TurningRecord.kt` on `main` the `clickable` modifier stands *before* `clearAndSetSemantics {}`.
Compose collapses a node's semantics modifiers from the last to the first and starts afresh at a clearing one
(`LayoutNode.kt` lines 468–489), so the clearing one takes out what stands after it and what is inside, not what
stands before it. `clearAndSetSemantics` says so itself: it clears the descendants' semantics "but not those of the
layout node itself" (`SemanticsModifier.kt` lines 161–167). `clickable` adds a click and marks the node as one a
screen reader stops on (Foundation's `Clickable.kt` lines 1993–2011).

**Inferred.** On the Paste box's screen the record is an element TalkBack can stop on, with a tap and no name. The
label check would report it as an error ([`SpeakableTextPresentCheck`][atf-speakable]). Not run; a failing check
or a phone would confirm it. Putting `clearAndSetSemantics` before `clickable` hides the tap from accessibility
and leaves the tap itself working.

## Recommended route

**The record carries the words as its content description and is a polite live region.**

Why:

- It is the replacement Google names for this case, and not deprecated.
- It says exactly the two lines and nothing else, as the decision asks.
- It tells every accessibility service, not only a screen reader: the words are on an element, so a braille
  display or someone exploring by touch finds them too.
- It needs no new library and no branch by Android version: live regions are in Android 8.
- Nothing shows, so the screens and their references don't change.

What it costs:

- Someone who turned TalkBack's "Speak all progress updates" off hears "bopping" and not the line at 2 s. That is
  the setting doing what it says.
- The record becomes something TalkBack can stop on during a wait.
- The record must not move by layout while it carries words (below).

**Runner-up: the deprecated announcement**, `LocalView.current.announceForAccessibility(…)` at the start and at
2 s. It speaks the exact words on Android 8 to 17 today and takes a different path through TalkBack, so it is the
fallback if a phone shows the live region silent or late. It is second because Google deprecated it, says services
may ignore it, and it reaches screen readers only.

Not picked: a pane title, a state description alone, progress semantics alone, hidden words (section 3).

## For the spec

A sketch, not compiled:

```kotlin
Spacer(
    modifier
        .clip(CircleShape)
        .clearAndSetSemantics {
            liveRegion = LiveRegionMode.Polite
            if (said != null) contentDescription = said
        }
        .then(if (tappable) Modifier.clickable(…) { tapped = !tapped } else Modifier)
        // drawing as today
)
```

- **The record keeps its place in the accessibility tree** before, during and after the wait, and only its
  description changes. A semantics modifier that is added when the wait starts makes a new node, which sends no
  event of its own (section 2).
- **The live region stays on; the description comes and goes.** Then the start sends one event, not two.
- **Polite**, as today's "bopping" is.
- **The record must not move, resize or change its layer while it carries words.** A node that moves sends a
  content change from itself, by layout offset and by a graphics layer's translation, scale or rotation alike
  (Source: `NodeCoordinator.kt` lines 455–469 and 664–676), at most every 100 ms. From a live region TalkBack
  speaks each one that isn't a duplicate within 1 s. Today's record turns while drawing, which sends nothing. For
  the flight: move a parent that has no semantics, or set the description when the record has landed.
- **The text of the second line** avoids the words in section 4.
- **A test can hold the semantics**: the record's node has `LiveRegionMode.Polite`, and its content description is
  "bopping" during a held wait and the second line after 2 s. Nothing automatic can hold the speech.
- **Once on a phone with TalkBack**, before the route is called working: the list under "Only a phone can show".

## What was and wasn't checked

- Read: the pages and source files linked here, at the versions in the table at the top; the Android boppin app's
  `PasteScreen.kt`, `TurningRecord.kt` and `BopPage.kt` on `main` at `7891686`.
- Not run: nothing was built or started. No emulator, no phone, no TalkBack, no accessibility check, no unit test.
- Not read: TalkBack's code past the files linked (how a pane title is spoken to the end, the words for roles),
  other screen readers, TalkBack versions other than 16.2, Android versions between 8.0 and 16.
- Line numbers in the Compose sources are those of the 1.13.1 jars.

[a16]: https://developer.android.com/about/versions/16/behavior-changes-all
[a16-features]: https://developer.android.com/about/versions/16/features
[a17-all]: https://developer.android.com/about/versions/17/behavior-changes-all
[a17-target]: https://developer.android.com/about/versions/17/behavior-changes-17
[principles]: https://developer.android.com/guide/topics/ui/accessibility/principles
[compose-semantics]: https://developer.android.com/develop/ui/compose/accessibility/semantics
[compose-testing]: https://developer.android.com/develop/ui/compose/accessibility/testing
[compose-live]: <https://developer.android.com/reference/kotlin/androidx/compose/ui/semantics/package-summary#(androidx.compose.ui.semantics.SemanticsPropertyReceiver).liveRegion()>
[view16]: https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/core/java/android/view/View.java
[view16-announce]: https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/core/java/android/view/View.java#8961
[view16-live]: https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/core/java/android/view/View.java#15505
[event16-announce]: https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android16-release/core/java/android/view/accessibility/AccessibilityEvent.java#564
[view8-announce]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-8.0.0_r1/core/java/android/view/View.java#6986
[view8-live]: https://android.googlesource.com/platform/frameworks/base/+/refs/tags/android-8.0.0_r1/core/java/android/view/View.java#10895
[view17-announce]: https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android17-release/core/java/android/view/View.java#9222
[bom]: https://dl.google.com/android/maven2/androidx/compose/compose-bom/2026.12.00/compose-bom-2026.12.00.pom
[ui-jar]: https://dl.google.com/android/maven2/androidx/compose/ui/ui-android/1.13.1/ui-android-1.13.1-sources.jar
[foundation-jar]: https://dl.google.com/android/maven2/androidx/compose/foundation/foundation-android/1.13.1/foundation-android-1.13.1-sources.jar
[a11y-jar]: https://dl.google.com/android/maven2/androidx/compose/ui/ui-test-junit4-accessibility-android/1.13.1/ui-test-junit4-accessibility-android-1.13.1-sources.jar
[a11y-pom]: https://dl.google.com/android/maven2/androidx/compose/ui/ui-test-junit4-accessibility-android/1.13.1/ui-test-junit4-accessibility-android-1.13.1.pom
[ui-strings]: https://github.com/androidx/androidx/blob/androidx-main/compose/ui/ui/src/androidMain/res/values/strings.xml
[tb]: https://github.com/google/talkback/tree/229212fdf5842191d0a93fc95d9ca1423b346866
[tb-version]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/version.gradle
[tb-announce]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/talkback/src/main/java/com/google/android/accessibility/talkback/compositor/rule/EventTypeAnnouncementFeedbackRule.java#L52-L71
[tb-content]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/talkback/src/main/java/com/google/android/accessibility/talkback/compositor/rule/EventTypeWindowContentChangedFeedbackRule.java#L129-L137
[tb-content-mic]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/talkback/src/main/java/com/google/android/accessibility/talkback/compositor/rule/EventTypeWindowContentChangedFeedbackRule.java#L182-L194
[tb-content-focus]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/talkback/src/main/java/com/google/android/accessibility/talkback/compositor/rule/EventTypeWindowContentChangedFeedbackRule.java#L338-L376
[tb-content-queue]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/talkback/src/main/java/com/google/android/accessibility/talkback/compositor/rule/EventTypeWindowContentChangedFeedbackRule.java#L401-L408
[tb-filter]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/talkback/src/main/java/com/google/android/accessibility/talkback/compositor/WindowContentChangeAnnouncementFilter.java#L14-L82
[tb-pref-default]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/talkback/src/main/res/values/donottranslate.xml#L1266
[tb-pref-words]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/talkback/src/main/res/values/strings.xml#L369-L374
[tb-pane]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/utils/src/main/java/com/google/android/accessibility/utils/input/WindowEventInterpreter.java#L1032-L1066
[tb-skip]: https://github.com/google/talkback/blob/229212fdf5842191d0a93fc95d9ca1423b346866/utils/src/main/java/com/google/android/accessibility/utils/output/SpeechControllerImpl.java#L111-L117
[atf]: https://github.com/google/Accessibility-Test-Framework-for-Android/tree/c65cab02b2a845c29c3da100d6adefd345a144e3
[atf-preset]: https://github.com/google/Accessibility-Test-Framework-for-Android/blob/c65cab02b2a845c29c3da100d6adefd345a144e3/src/main/java/com/google/android/apps/common/testing/accessibility/framework/AccessibilityCheckPreset.java#L70-L87
[atf-speakable]: https://github.com/google/Accessibility-Test-Framework-for-Android/blob/c65cab02b2a845c29c3da100d6adefd345a144e3/src/main/java/com/google/android/apps/common/testing/accessibility/framework/checks/SpeakableTextPresentCheck.java#L132-L153
[atf-utils]: https://github.com/google/Accessibility-Test-Framework-for-Android/blob/c65cab02b2a845c29c3da100d6adefd345a144e3/src/main/java/com/google/android/apps/common/testing/accessibility/framework/ViewHierarchyElementUtils.java#L100-L123
[atf-image]: https://github.com/google/Accessibility-Test-Framework-for-Android/blob/c65cab02b2a845c29c3da100d6adefd345a144e3/src/main/java/com/google/android/apps/common/testing/accessibility/framework/checks/ImageContrastCheck.java#L121-L141
[atf-redundant]: https://github.com/google/Accessibility-Test-Framework-for-Android/blob/c65cab02b2a845c29c3da100d6adefd345a144e3/src/main/java/com/google/android/apps/common/testing/accessibility/framework/checks/RedundantDescriptionCheck.java#L90-L101
