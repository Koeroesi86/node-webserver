#!/bin/sh
# starts the filesystem MCP server for this repository with node on the PATH: a desktop client (Bionic, LM Studio) does not get it from the shell profile
root=$(cd "$(dirname "$0")/../.." && pwd)
export PATH="$(ls -d "$HOME"/.nvm/versions/node/v24.*/bin 2>/dev/null | sort -V | tail -1):/usr/bin:/bin:$PATH"
exec npx -y @modelcontextprotocol/server-filesystem "$root"
