#!/bin/bash
# stop the 8141 server, remove the credential of the COPY, start it again (first-run wizard comes back)
D=/c/Users/Nutchaxo/AppData/Local/Temp/claude/ce78ef91bcda473d/718bebc3-16ee-473c-81a1-4598b1beba42/scratchpad/docs
PY=/c/Users/Nutchaxo/AppData/Local/Programs/Python/Python312/python.exe
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8141 -State Listen -ErrorAction SilentlyContinue | % { Stop-Process -Id \$_.OwningProcess -Force }"
sleep 2
rm -f $D/demo-adm/api/admin_credential.json
cd $D/demo-adm && (nohup $PY dev_server.py --port 8141 --dev-trust-local > $D/server-adm.out 2>&1 &)
sleep 8
curl -s localhost:8141/api/auth.php?action=status; echo
