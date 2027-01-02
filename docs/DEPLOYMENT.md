# Deployment

## Licensed data

Run STRATOS on loopback only. Do not host GRID data. `/api/v1/health` reports the service and `/api/v1/ready` reports whether games are loaded. Docker Compose uses a separate state volume.

## Public demonstration

[Dockerfile.demo](../Dockerfile.demo) serves fictional teams in read-only mode. It needs no GRID files or secrets.

```powershell
docker build -f Dockerfile.demo -t stratos-demo .
```

```powershell
docker run --rm -p 3127:3127 stratos-demo
```

On a container host, set `STRATOS_HOSTS` to the public host name, such as `stratos.example.com`. The server uses `PORT` when the host sets it. Allow at least 1 GB of memory. Saved preparations stay in each visitor’s browser. Round notes and server reports are refused.

CI builds the image, loads a report and checks that writes are refused. No public host has been set up or tested.
