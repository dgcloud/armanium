#!/bin/sh
# Checks that nginx itself refuses every path Tomcat could resolve to the Solr
# tracking API, and that legitimate API paths still reach Alfresco.
# Usage: sh nginx-block-check.sh [base-url]   (default http://localhost:8082)
# nginx's own 403 body contains "<center>nginx"; Tomcat's contains "HTTP Status".
base=${1:-http://localhost:8082}
fail=0

# probe <expectation> <method> <path>
#   expectation: nginx403 = refused by nginx; reach = answered by Alfresco/Tomcat
probe() {
  out=$(curl -s --path-as-is -X "$2" -w '\n%{http_code}' "$base$3")
  code=${out##*
}
  case $out in
    *'<center>nginx'*) who=nginx ;;
    *'HTTP Status'*) who=tomcat ;;
    *) who=alfresco ;;
  esac
  if [ "$1" = nginx403 ]; then
    [ "$who" = nginx ] && [ "$code" = 403 ] && ok=OK || ok=FAIL
  else
    [ "$who" != nginx ] && [ "$code" != 403 ] && [ "$code" != 000 ] && ok=OK || ok=FAIL
  fi
  [ "$ok" = OK ] || fail=1
  printf '%-4s %-9s %s %s -> %s %s\n' "$ok" "$1" "$2" "$3" "$code" "$who"
}

# Group 1: used to reach Tomcat, must be refused by nginx
# Group 2: canonical and already-blocked variants, must stay blocked
for p in \
  '/alfresco/service;x/api/solr/aclchangesets' '/alfresco/s;x/api/solr/a' \
  '/alfresco/service/;x/api/solr/a' '/alfresco/service/api;x/solr/a' \
  /alfresco/service%3Bx/api/solr/a /alfresco/service/api%3Bx/solr/a \
  '/alfresco/x/..;/service/api/solr/a' '/alfresco/service/x/..;/api/solr/a' \
  '/alfresco/service/api/..;/api/solr/a' '/alfresco/service/api/x/..;/solr/a' \
  /alfresco/SERVICE/api/solr/a /alfresco/Service/API/Solr/a /alfresco/WCS/api/solr/a \
  /alfresco/service/api/solr/a /alfresco/s/api/solr/a /alfresco/wcservice/api/solr/a \
  /alfresco/wcs/api/solr/a '/alfresco/service/api/solr;x/y' /alfresco//service/api/solr/a \
  /alfresco/service/./api/solr/a /alfresco/service/x/../api/solr/a \
  /alfresco/service/api%2Fsolr/a /alfresco/service/api/solr%3Bx/a
do probe nginx403 GET "$p"; done

# Group 3: must keep working through the proxy
probe reach GET /alfresco/api/-default-/public/alfresco/versions/1/probes/-ready-
probe reach GET /alfresco/api/-default-/public/alfresco/versions/1/nodes/-root-
probe reach GET /alfresco/service/api/server
probe reach POST /alfresco/api/-default-/public/search/versions/1/search
probe reach GET /alfresco/api/-default-/public/alfresco/versions/1/nodes/solr
probe reach GET /alfresco/api/-default-/public/alfresco/versions/1/nodes/x/children/solr.txt

[ "$fail" = 0 ] && echo "ALL OK" || echo "FAILURES"
exit "$fail"
