# QCamera

Enter the QCamera Android device's IP address or hostname and the port shown
in **Settings → Remote**. The default HTTP port is **2030**. Connect on a
production network you control. QCamera serves this API without authentication.

## Actions and presets

- **Recording** starts, stops or toggles a take. The REC feedback follows
  the camera state, and the presets include an elapsed-time readout.
- **Camera and exposure** cover lens selection, zoom with optional ramp,
  torch, stabilisation, dual-camera selection, ISO, shutter and compensation.
  Setting ISO, shutter, kelvin or focus distance selects manual control in QCamera.
- **Focus marks** capture the current focus into A or B, set a mark in dioptres,
  clear it, or pull to it over an optional duration. Zero dioptres means infinity.
- **Viewfinder and colour** include peaking, zebra, false colour, monochrome,
  crosshair, spirit level, framing guides and sensor colour trims.
- **Tally** configures the switcher connection and shows Programme or Preview.
  Set an OBS password directly in QCamera. The camera retains that setting.
- **Programme return** selects an NDI, OMT, SRT or WHEP source and shows it as
  a floating widget or in place of the camera preview.
- **Audio** covers trim, pad, low cut, limiter, denoise, channels, mic profile,
  presets and meter thresholds. QCamera may refuse an input change during a take.

The **Advanced: Execute a QCamera command** action lists commands from the camera.
Supply parameters in a JSON object such as `{"value":2,"seconds":1.5}` for
`camera.zoom`. The camera decides which commands and hardware controls are
available. Watch the feedback or readout for the applied result.

## Monitoring

Recording, tally, viewfinder aids, manual controls, dual camera and programme
return have Companion feedbacks. For NDI, OMT, RTSP, SRT and WebRTC, the network
stream feedbacks report whether a stream is running and its health. For example,
use `stream_ndi_health`, `stream_ndi_receivers`, `stream_ndi_reason` and
`stream_ndi_format` on a status button. Start and stop streams in QCamera.

Other readouts include `recording_file`, `recording_elapsed`, `zoom`, `resolution`,
`iso`, `shutter`, `white_balance_kelvin`, `focus_mark_a`, `focus_mark_b`,
`tally_state` and `return_error`.
