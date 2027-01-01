# STRATOS development workflow

After each completed change to STRATOS, run the relevant checks, review the diff and stage only the intended project files. Inspect the staged file list with `git diff --cached --name-only` and check for secrets, licensed GRID data and private outputs. Keep these out of Git.

Commit and push each verified change to the configured upstream for this project at https://github.com/k0l1n1/Cloud9xJetBrains.git unless the user requests otherwise. Verify the remote commit. Do not force-push or include unrelated work.
