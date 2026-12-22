#!/bin/sh
# Boardpond command line: the app's own executable, started with arguments.
# Copied to Boardpond.app/Contents/Resources/boardpond (a script there is sealed by the app's signature); Settings can put a `boardpond` command on PATH.
here=$(cd "$(dirname "$0")" && pwd -P)
exec "$here/../MacOS/boardpond" "$@"
