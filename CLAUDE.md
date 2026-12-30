# Pi Player — working rules

**Resuming in a new session or on another machine: read `docs/RESUME.md` first.** It has the setup, the open items and what is running.

Spec: `docs/spec.md`. Backend: `backend/` (FastAPI). Target runtime is a Raspberry Pi (`kppi1`).

## Do not run Python on the Windows host (for now)
This Windows machine has no Python and the user does not want any run here. Do not install Python, run
`python`/`pip`/`uvicorn`/`pytest`, or create venvs locally. Syntax checks, imports, tests and running the
server all happen on the Pi over SSH.

## Use the Pi over SSH
- `ssh pi` works (host alias in `~/.ssh/config`, user `krishna`). Use `ssh -o BatchMode=yes pi '<cmd>'`.
- Deploy = commit, then `git push pi main`. The Pi's bare repo `~/repos/pidev.git` has a post-receive hook
  that checks out `main` into `~/projects/pidev`. Never edit files on the Pi directly; edit here and push.
- Backend on the Pi: `~/projects/pidev/backend`, venv at `.venv`. Data/config in `~/.config/pi-audio/`
  (`player.db`, `speakers.json`).
- Check: `ssh pi 'cd ~/projects/pidev/backend && python3 -m compileall -q pi_player && .venv/bin/python -c "import pi_player.main"'`
- Run: mpv (`--idle --no-video --input-ipc-server=/tmp/mpvsocket`) plus
  `.venv/bin/uvicorn pi_player.main:app --host 127.0.0.1 --port 8000`; then `curl localhost:8000/api/...` over ssh.
- Background processes started over ssh hang the session unless stdin/stdout/stderr are all redirected
  (`nohup ... </dev/null >/tmp/x.log 2>&1 &`).
- Logs: `/tmp/pi-player.log` when run by hand, `journalctl --user -u pi-player` once under systemd.

## Ask before
- Playing real audio (changes the Pi's default sink / volume and makes sound in the house).
- `sudo` or `apt install` on the Pi, enabling systemd services, `loginctl enable-linger`.
- Leaving test data behind: delete anything created while testing (especially schedules, which fire for real).

## Conventions
- Keep `*.sh`, `*.service`, `*.py` LF (see `.gitattributes`); they run on Linux.
- Commit messages end with the Co-Authored-By line given by the harness.

Full deploy/test workflow (git hook, ssh recipes, what needs approval): `.claude/skills/pi-deploy/SKILL.md`.

Feature/test status table: `docs/features.md`. Update the matching row whenever you test or change a feature.

Ideas and future work: `docs/todo.md`.
