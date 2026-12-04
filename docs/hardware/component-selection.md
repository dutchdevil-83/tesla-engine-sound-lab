# Component selection and purchasing evidence

## Supplier check on 2026-12-01

| Portal ID | Candidate and quantity | Displayed unit price | Availability and compatibility |
|---|---|---:|---|
| HW-005 | HiFiBerry Digi2 Pro v2.2, KW-2797, one conditional | €59.99 | Out of stock. Verify Pi PCB revision and the HELIX mixing gate. [Kiwi listing](https://www.kiwi-electronics.com/nl/hifiberry-digi2-pro-v2-2-10694) |
| HW-009 | TOSLINK 1 m, CBL-TOS-5-1, one conditional bench cable | €4.79 | Five listed. Measure the installed route and check optical connectors and bend radius. [Kiwi listing](https://www.kiwi-electronics.com/en/optical-audio-cable-toslink-1-meter-834) |
| HW-006 | HELIX DIRECTOR for Control Input, zero required until compatibility/ownership confirmed | €249.00 | Listed ready for dispatch. The equipment inventory requires a control port and adapter check. [ARS24 listing](https://www.ars24.com/en/helix-director-for-control-input) |

Prices include the VAT displayed by each shop and exclude shipping. The Digi2 listing used the shop's France delivery view. Destination tax, stock and costs can change. Owned items have no new-purchase estimate. The converter, protective devices, storage, enclosure, harness and speaker parts depend on the qualified electrical and speaker design. Quantities remain open where a survey or measurement determines them.

## Optical bench record

1. Record the Pi model, board revision, RAM, OS, kernel, audio overlay, HAT revision and amplifier model from physical labels and software inventory. Retain private originals and publish redacted IDs. HiFiBerry reported detection problems for earlier Digi2 boards with the Pi 4 Rev 1.5. Its current v2.2 page documents compatibility with later Pi 4 hardware. [Manufacturer product page](https://www.hifiberry.com/shop/boards/digi2-pro/) · [Earlier detection issue](https://www.hifiberry.com/blog/compatibility-issues-of-the-digi2-pro-and-raspberry-pi-4-rev-1-5/)
2. On the bench, record a stable external supply, audio device identity, actual ALSA format and optical receiver lock. Use 48 kHz stereo linear PCM. Run every profile, stale-input mute, known bounded reference and controlled restart. Follow the [Pi 4 bench procedure](../testing/pi4-bench-image-and-audio-setup.md).
3. Retain benchmark JSON, duration, negotiated block size, callback interval/overrun distributions, driver underruns, temperature, throttling flags and CPU/memory over time. Check dropped lock or pops across stream start, stop and unplug. Name the receiver used. The installed HELIX and end-to-end delay each require separate acceptance.
