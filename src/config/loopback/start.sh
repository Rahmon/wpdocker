#!/bin/bash
# curl 8.5 ignores DNS for *.localhost and connects to 127.0.0.1, not the gateway.
if command -v perl > /dev/null; then
	(
		while true; do
			perl /opt/wpdocker/forward.pl
			sleep 5
		done
	) &
fi

exec /entrypoint-dev.sh
