# Deployment

The production launcher binds to loopback. Check /api/v1/health for service health and /api/v1/ready for game availability. The Docker Compose stack has a separate state volume. Starting containers does not transfer existing host state. Use separate ports when verifying containers alongside a native installation. Keep the service private. No internet-facing authentication or external data-processing approval is provided.
