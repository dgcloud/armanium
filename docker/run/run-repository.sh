#!/usr/bin/env bash
# Start (or restart) the Alfresco repository container using the CUSTOM image.
# Re-running this script recreates ONLY this container (picking up a rebuilt
# image) and leaves every other container running.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

docker rm -f loftux-alfresco >/dev/null 2>&1 || true
docker run -d \
    --name loftux-alfresco \
    --network "$NET" --network-alias alfresco \
    -p "${HTTP_PORT}:8080" \
    -e JAVA_TOOL_OPTIONS="-Dencryption.keystore.type=JCEKS -Dencryption.cipherAlgorithm=DESede/CBC/PKCS5Padding -Dencryption.keyAlgorithm=DESede -Dencryption.keystore.location=/usr/local/tomcat/shared/classes/alfresco/extension/keystore/keystore -Dmetadata-keystore.password=mp6yc0UD9e -Dmetadata-keystore.aliases=metadata -Dmetadata-keystore.metadata.password=oKIWzVdEdA -Dmetadata-keystore.metadata.algorithm=DESede" \
    -e JAVA_OPTS="-Ddb.driver=org.postgresql.Driver -Ddb.username=alfresco -Ddb.password=alfresco -Ddb.url=jdbc:postgresql://postgres:5432/alfresco -Dsolr.host=solr6 -Dsolr.port=8983 -Dsolr.http.connection.timeout=1000 -Dsolr.secureComms=secret -Dsolr.sharedSecret=${SOLR_SHARED_SECRET} -Dsolr.base.url=/solr -Dindex.subsystem.name=solr6 -Dshare.host=localhost -Dshare.port=8081 -Dalfresco.host=localhost -Dalfresco.port=${HTTP_PORT} -Dcsrf.filter.enabled=false -Dmessaging.broker.url=failover:(nio://activemq:61616)?timeout=3000&jms.useCompression=true -Dmessaging.broker.username=admin -Dmessaging.broker.password=admin -Ddeployment.method=DOCKER_COMPOSE -DlocalTransform.core-aio.url=http://transform-core-aio:8090/ -XX:MinRAMPercentage=50 -XX:MaxRAMPercentage=80" \
    -v loftux-alf-data:/usr/local/tomcat/alf_data \
    "${REPOSITORY_IMAGE}:${IMAGE_TAG}"
echo "alfresco (repository) started -> http://localhost:${HTTP_PORT}/alfresco"
