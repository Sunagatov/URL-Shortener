plugins {
    kotlin("jvm") version "2.4.21"
    kotlin("plugin.spring") version "2.4.21"
    id("org.springframework.boot") version "4.1.2"
    id("io.spring.dependency-management") version "1.1.7"
    id("org.sonarqube") version "7.5.0.8588"
    jacoco
}

extra["opentelemetry.version"] = "1.67.0"

group = "com.zufar"
version = "0.0.1"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(25)
    }
}

repositories {
    mavenCentral()
}

val mockitoVersion = "5.24.0"
val mockitoKotlinVersion = "6.4.0"
val springdocVersion = "3.2.0"
val commonsValidatorVersion = "1.11.0"
val caffeineVersion = "3.3.1"
val bucket4jVersion = "8.22.0"
val jjwtApiVersion = "0.13.0"
val logstashLogbackEncoderVersion = "9.0"
val uaParserVersion = "1.6.1"
val maxmindGeoipVersion = "5.2.0"
val maxmindDbReaderVersion = "4.2.0"


dependencies {
    // Spring Boot MVC
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-actuator")

    // Database
    implementation("org.springframework.boot:spring-boot-starter-data-mongodb")

    // Security
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-mail")

    // JWT
    implementation("io.jsonwebtoken:jjwt-api:$jjwtApiVersion")
    runtimeOnly("io.jsonwebtoken:jjwt-impl:$jjwtApiVersion")
    runtimeOnly("io.jsonwebtoken:jjwt-jackson:$jjwtApiVersion")

    // Password Encoding
    implementation("org.springframework.security:spring-security-crypto")
    implementation("org.bouncycastle:bcprov-jdk18on:1.86")

    // Logging
    implementation("org.springframework.boot:spring-boot-starter-logging")
    implementation("net.logstash.logback:logstash-logback-encoder:$logstashLogbackEncoderVersion")

    // Jackson
    implementation("tools.jackson.module:jackson-module-kotlin")
    implementation("org.jetbrains.kotlin:kotlin-reflect")

    // OpenAPI
    implementation("org.springdoc:springdoc-openapi-starter-webmvc-scalar:$springdocVersion")

    // Validation
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("commons-validator:commons-validator:$commonsValidatorVersion") {
        exclude(group = "commons-logging", module = "commons-logging")
    }

    // Caching
    implementation("org.springframework.boot:spring-boot-starter-cache")
    implementation("com.github.ben-manes.caffeine:caffeine:$caffeineVersion")

    // Rate Limiting
    implementation("com.bucket4j:bucket4j_jdk17-core:$bucket4jVersion")

    // Monitoring
    implementation("io.micrometer:micrometer-registry-prometheus")
    implementation("org.springframework.boot:spring-boot-starter-opentelemetry")

    // User-Agent Parsing
    implementation("com.github.ua-parser:uap-java:$uaParserVersion")

    // GeoIP
    implementation("com.maxmind.geoip2:geoip2:$maxmindGeoipVersion")
    implementation("com.maxmind.db:maxmind-db:$maxmindDbReaderVersion")

    // Testing
    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testImplementation("org.mockito:mockito-core:$mockitoVersion")
    testImplementation("org.mockito.kotlin:mockito-kotlin:$mockitoKotlinVersion")
    testImplementation("org.jetbrains.kotlin:kotlin-test")
}

kotlin {
    compilerOptions {
        freeCompilerArgs.addAll(
            "-Xjsr305=strict",
            "-Xannotation-default-target=param-property"
        )
    }
}

tasks.withType<Test> {
    useJUnitPlatform()
    // These tests opt in to a disposable loopback MongoDB. Changing that
    // endpoint must not reuse a run that skipped the integration cases.
    inputs.property("mongoIntegrationUri", providers.environmentVariable("URL_SHORTENER_TEST_MONGO_URI").orElse(""))
}

tasks.named<Jar>("jar") {
    enabled = false
}

sonarqube {
    properties {
        property("sonar.projectKey", "Sunagatov_URL-Shortener")
        property("sonar.organization", "zufar")
        property("sonar.host.url", "https://sonarcloud.io")
        property("sonar.login", System.getenv("SHORTY_URL_SONAR_TOKEN"))
        property("sonar.sources", "src/main/kotlin")
        property("sonar.tests", "src/test/kotlin")
        property("sonar.language", "kotlin")
        property("sonar.jacoco.reportPaths", "${layout.buildDirectory}/jacoco/test.exec")
    }
}

tasks.named("sonarqube") {
    dependsOn("jacocoTestReport")
}

jacoco {
    toolVersion = "0.8.16"
}
tasks.jacocoTestReport {
    reports {
        xml.required.set(true)
        html.required.set(true)
    }
}
