# Not yet in use

Code that exists on the branch but is not wired into the engine, listed here so nobody
reads it as done. Each entry says what it is, what calls it today, and what has to happen
before it counts.

## recorder.recoverSession(sessionDir)  — src/recorder.js
Written, not called. Intended to run when the engine resumes an open session after a crash:
scan the session's recordings, mark what is on disk as recovered, remux the MKVs that have
no MP4 beside them, and journal `recording.recovered`.
Calls today: none.
To count: called from engine start when a session is resumed, with a test that kills the
engine mid-session and asserts the segment state and the journal entry.

## streaming.reconcile()  — src/streaming.js
Written, not called. Intended to run on the live refresh loop: if streaming is active but
OBS reports no active stream, retry with backoff, journal each attempt, and give up after
six with a clear reason instead of leaving the panel showing `live`.
Calls today: none.
To count: called from the refresh loop, with a test that stops the OBS double's stream and
asserts the retry, the journal entries and the give-up state.

## Where the labels are
Both functions carry a `NOT WIRED` comment at the definition. The comment and this file are
removed in the same commit that wires and tests them.
