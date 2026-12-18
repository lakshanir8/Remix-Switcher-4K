# Choosing between still frames and live frames, on a real OBS

The panel has both paths built. Show page, Connection, **Monitor frames**:

- **Still, 2 s**: one frame request every two seconds. Cheapest, and enough to see what is on a bus.
- **Live, as fast as it answers**: one request in flight at a time, never faster than the engine
  answers, with the achieved rate shown in the monitor footer.

Which one an operator gets by default is a judgement that needs a real OBS, because every request
costs OBS a source screenshot of the program scene. Record the answers below on the bench machine
and the default follows from them.

## What to observe, action then expected observation

1. **Open Control with Still selected, program on a live camera.** Expect the program picture to
   update about every two seconds, and the OBS CPU figure to stay where it was before the panel
   was opened, within a couple of points.
2. **Switch to Live and leave it for one minute.** Expect the footer to report a rate, and that
   rate to hold steady rather than climb and fall. Note the number: it is the ceiling this
   machine can give a panel.
3. **With Live running, watch OBS's own stats window.** Expect render time and skipped frames to
   stay where they were on Still. If skipped frames appear on the program output while Live runs,
   Live is too expensive on this machine and Still is the default.
4. **Cut between two scenes with Live running.** Expect the program monitor to show the new scene
   within about a second, and the footer rate not to collapse.
5. **Open a second panel on a tablet, both on Live.** Expect each panel's rate to halve rather
   than the engine to stall. If the engine's own output suffers, the default must be Still with
   Live as an explicit choice.
6. **Leave Live running for ten minutes.** Expect no memory growth in the engine process and no
   drift in the reported rate. Note the memory figure at the start and the end.

Write the numbers here when they exist. Until then Still is the default and Live is the
operator's choice.
