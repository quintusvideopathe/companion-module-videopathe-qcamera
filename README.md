# QCamera for Bitfocus Companion

Control the QCamera Android production camera over its HTTP API. This module targets
QCamera 2026.10.0 and requires Companion 4.2 or later (module API 1.14, Node 22).

Enter the camera's IP address or hostname and HTTP port. QCamera displays its
remote-control address in its settings and normally uses port 2030. The connection
checks `/api/status` before reading the available commands from `/api/commands`.

The module provides controls for recording, optics, exposure, white balance,
focus marks, viewfinder overlays, audio, tally connection and programme return.
Stream running state, health, receiver counts and format are reported by QCamera.
Operate stream output from the camera itself. See [HELP.md](companion/HELP.md)
for button setup and readouts.

## Development

Use Node 22.20 or newer within Node 22 and Yarn 4.12.0.

```sh
corepack enable
yarn install --immutable
yarn check
yarn lint
yarn test
yarn package
```

The package is `videopathe-qcamera-1.0.0.tgz`. The tests use a local HTTP server
with the camera's request and response format.
