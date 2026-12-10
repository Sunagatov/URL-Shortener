# =============================================================================
# BUILD STAGE
# =============================================================================
FROM eclipse-temurin:25-jdk-alpine AS build

WORKDIR /app
COPY build.gradle.kts settings.gradle.kts gradle.properties ./
COPY gradle ./gradle/
COPY gradlew ./
COPY src ./src/
RUN chmod +x gradlew && ./gradlew bootJar --no-daemon -x test

# Optional for local development; production pins both the monthly source and
# its digest in Vault. A failed download/digest check must fail the image build.
ARG GEOIP_DB_URL=""
ARG GEOIP_DB_SHA256=""
RUN mkdir -p /geoip && \
    if [ -n "$GEOIP_DB_URL" ]; then \
      case "$GEOIP_DB_URL" in https://download.db-ip.com/free/dbip-city-lite-*.mmdb.gz) ;; *) exit 1 ;; esac && \
      test "${#GEOIP_DB_SHA256}" -eq 64 && \
      wget -T 60 -O /tmp/geoip.mmdb.gz "$GEOIP_DB_URL" && \
      echo "$GEOIP_DB_SHA256  /tmp/geoip.mmdb.gz" | sha256sum -c - && \
      gzip -dc /tmp/geoip.mmdb.gz > /geoip/GeoLite2-City.mmdb && \
      rm /tmp/geoip.mmdb.gz; \
    fi

# =============================================================================
# RUNTIME STAGE
# =============================================================================
FROM eclipse-temurin:25-jre-alpine

LABEL maintainer="Zufar Sunagatov" \
      description="URL Shortener Service"

WORKDIR /app

COPY --from=build /app/build/libs/*.jar app.jar
COPY --from=build /geoip /opt/geoip

EXPOSE 8080

ENTRYPOINT ["java", \
    "-XX:+UseContainerSupport", \
    "-XX:MaxRAMPercentage=60.0", \
    "-XX:+ExitOnOutOfMemoryError", \
    "-XX:+UseG1GC", \
    "-Djava.security.egd=file:/dev/./urandom", \
    "-jar", "app.jar"]
