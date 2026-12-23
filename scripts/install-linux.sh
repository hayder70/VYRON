#!/bin/sh
# Installs VYRON for the current user only.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
bin="$HOME/.local/bin"
apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$bin" "$apps"
install -m 755 "$here/vyron-linux-x86_64" "$bin/vyron"
printf '[Desktop Entry]\nType=Application\nName=VYRON\nExec="%s/vyron"\nTerminal=false\nCategories=Utility;\n' "$bin" > "$apps/vyron.desktop"
echo "Installed to $bin/vyron"
