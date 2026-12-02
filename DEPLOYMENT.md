# TownNeed deployment storage

TownNeed uses self-hosted local file storage for uploaded images and support
attachments. The active backend writes files under `public/uploads`, and
`docker-compose.yml` mounts the named `uploads_data` volume there so files
survive container rebuilds and restarts.

Cloudinary credentials are not required for the active production server.
The `CLOUDINARY_*` variables can be left out of GitHub Actions Secrets.

For a future multi-server deployment, this storage can be replaced with an
open-source S3-compatible service such as MinIO.
