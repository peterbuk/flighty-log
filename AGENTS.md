# Notes for coding agents

This project turns a Flighty CSV export into an animated map video. `README.md` has the setup, commands, options and file guide.

- The person may be new to coding. Use plain words, and show pictures or video rather than code.
- Check changes with `node make.mjs examples/sample.csv --stills=0,4,8,-1` before making a full video.
- `window.seek(t)` draws any moment, so every frame must depend only on `t`.
- Changes must work for anyone's export: one flight or many, with or without trip names.
- Never commit flight data or finished videos. `examples/sample.csv` is made up and is the only CSV in the repo. The pictures in `docs/` are made from it.
- Don't delete folders while working. Use a new folder for each output, and leave cleanup to the end, after listing what would be deleted and asking.
