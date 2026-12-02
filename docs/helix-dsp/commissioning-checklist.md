# HELIX DSP commissioning checklist

**Do not change live DSP settings under this document alone.** Work with the qualified installer and preserve a restorable backup. Record actual measurements; blank values mean unverified.

1. [ ] Record vehicle speaker inventory and installed drivers.
2. [ ] Install the remaining passenger-side woofer (separate authorization/installer work).
3. [ ] Separate tweeter wiring for independent DSP channels; confirm wiring before amplifier enable.
4. [ ] Inventory every physical HELIX input/output and identify connected vehicle signals.
5. [ ] Export and checksum current DSP PC-Tool configuration; confirm restore procedure.
6. [ ] Verify electrical connections, polarity labels and amplifier channel connections with power isolated by installer procedure.
7. [ ] Record input sensitivity and gains from measurement; do not infer values.
8. [ ] Configure speaker-specific high/low-pass filters only from manufacturer data and acoustic measurement.
9. [ ] Protect tweeters with validated high-pass before enabling their amplifier channels.
10. [ ] Configure and verify original Tesla input routing.
11. [ ] Add optical Pi input only after bench-safe signal limits and routing tests.
12. [ ] Configure DIRECTOR digital source volume and safe startup level; verify model/firmware compatibility.
13. [ ] Verify Tesla warning and alert sounds are audible, unmodified and uninterrupted.
14. [ ] Measure speaker polarity and phase.
15. [ ] Measure and configure time alignment.
16. [ ] Perform acoustic measurements at documented seat/microphone positions.
17. [ ] Apply EQ based on recorded measurements and agreed target curve.
18. [ ] Validate frequency response and speaker balance at safe levels.
19. [ ] Verify simultaneous Tesla music and engine sound; test isolated digital mute.
20. [ ] Export final DSP file, measurements, firmware/software versions and restoration steps.

## Speaker-to-channel assignment matrix

| Speaker/driver | HELIX output | Physical wire verified by | Input/virtual channel | HPF/LPF measured | Polarity measured | Delay measured | Gain measured | Status/evidence |
|---|---|---|---|---|---|---|---|---|
| Front left tweeter | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Open |
| Front right tweeter | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Open |
| Front left midrange | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Open |
| Front right midrange | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Open |
| Front woofer | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Open |
| Passenger-side woofer | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Not installed |
| Rear left / fill | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Open |
| Rear right / fill | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Open |
| Subwoofer | TBD | TBD | TBD | TBD | TBD | TBD | TBD | Open |

Rows are placeholders only; actual vehicle speaker layout and amplifier assignment must be inventoried.

## Source coexistence decision for issue #1

**Current decision — NO-GO for optical procurement or installation.** No installed-model mixing record exists. Preserve the existing preset and factory routing. Record one outcome per case, tester, date, DSP model, serial redaction, firmware, compatible PC-Tool version, source priority/auto-detection settings, backup filename/checksum, independent reference channel, observation and evidence path. A test failure keeps the gate closed.

| Authorized test case | Evidence required to pass |
|---|---|
| Identify equipment, archive and restore baseline | Exact label and revision, supported PC-Tool/firmware combination, verified restore procedure, analog levels and original channel routing. |
| Establish concurrent sources on isolated bench | Distinct analog reference and low-level optical stereo PCM present together at the intended output. Capture both contributions with optical playing, silent but locked, disconnected and reacquired. |
| Adjust digital level then mute | Digital contribution changes to the measured level or silence while analog reference level, routing and timing remain consistent with baseline. Repeat after changing menus, reconnecting and power cycling. |
| Compare original vehicle music and warning behavior | Installer-approved functional comparison at baseline and with Pi off, muted, active, stalled and unplugged. Capture alert routing and levels. Abort for any alert interruption or attenuation. |
| Restore and sign | Restore original configuration and retest baseline. Tester signs a GO only with every case passing and the qualification/authorization recorded. Installation approval remains a separate decision. |

For a confirmed V TWELVE DSP MK2 the manual describes stereo PCM optical input, manual source activation by default and optional DCM automatic activation on a digital signal. On an offline working copy identify the SCP remote selection in DCM and the exact adapter required by the physical connector. Inspect auto activation, source priority and level limits before a qualified bench test. Keep source volume conservative. On a confirmed compatible DIRECTOR, inspect the Digital volume page and the Auto Source setting. Opening that page can select digital when Auto Source is enabled. Global Mute/ATT affects master volume. Test an actual digital-only mute independently, including loss of optical lock. The minimum Digital setting (−60 dB) is attenuation. [MK2 manual](https://www.audiotec-fischer.de/media/pdf/d3/17/06/HELIX-V-TWELVE-DSP_MK2_148x210mm_02-12-21_web.pdf) · [DIRECTOR functions](https://www.audiotec-fischer.de/knowledge-base/DIRECTOR/funktionen/) · [Configuration](https://www.audiotec-fischer.de/knowledge-base/DIRECTOR/konfiguration/)

If optical selection interrupts analog, retire that candidate for the installed preset. For a confirmed MK2 the manual permits high-level input on one channel and line-level input on a **different** channel. A qualified designer could assess an unused analog input pair and an appropriately isolated source as a new design. Verify available channels, ground noise, gain structure, DSP routing, independent mute and warning continuity under the same gate. Never combine high- and low-level connections on one channel. An independent phone speaker remains an available demonstration path.
