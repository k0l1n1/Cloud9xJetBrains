# Security

STRATOS is a local tool for one trusted coach. It has no login or tenant isolation.

- **Keep a GRID installation on loopback.** The services bind to `127.0.0.1`. The API refuses requests for unknown host names, so another website open in the same browser cannot read the data through DNS rebinding. Set `STRATOS_HOSTS` only for a host name you control.
- **Host only the fictional sample.** [Dockerfile.demo](Dockerfile.demo) contains no GRID data and sets `STRATOS_READ_ONLY=1`, which refuses every request that would change something.
- **No outside AI service.** Answers come from counted records. The optional local model receives the question text and must run on loopback.
- **Private files stay out of Git.** `.gitignore` and `.dockerignore` exclude feeds, Parquet, databases, environment files, keys, reports and recordings. Review `git diff --cached --name-only` before each commit.

Report a problem privately through GitHub’s **Security** tab. Do not attach match data.
