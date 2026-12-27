package com.zufar.urlshortener.urls.repository

import com.zufar.urlshortener.urls.entity.UrlMapping
import org.springframework.data.domain.Page
import org.springframework.data.domain.Pageable
import org.springframework.data.mongodb.repository.MongoRepository
import org.springframework.data.mongodb.repository.Query
import org.springframework.data.mongodb.repository.Update
import java.time.Instant
import java.util.Optional

// Aliases may be reused. Match the exact owned link seen during authorization.
private const val OWNED_ACTIVE_LINK =
    "{'_id': ?#{[0].urlHash}, 'userId': {'\$eq': ?#{[0].userId}, '\$ne': null}, " +
    "'createdAt': ?#{[0].createdAt}, 'expirationDate': {'\$gt': ?1}, 'disabled': {'\$ne': true}}"

interface UrlRepository : MongoRepository<UrlMapping, String> {

    @Query("{'_id': ?0}")
    @Update("{'\$set': {'disabled': true, 'disabledReason': ?1, 'disabledAt': ?2}}")
    fun disable(urlHash: String, reason: String, disabledAt: Instant): Long

    @Query("{'_id': ?0, 'originalUrl': ?1, 'disabled': {'\$ne': true}}")
    @Update("{'\$set': {'disabled': true, 'disabledReason': 'destination_failed_redirect_validation', 'disabledAt': ?2}}")
    fun disableInvalidDestination(urlHash: String, originalUrl: String, disabledAt: Instant): Long

    @Query("{'_id': ?0, 'disabled': {'\$ne': true}}")
    @Update("{'\$set': {'safetyInterstitialRequired': true, 'safetyInterstitialReason': 'abuse_reported'}}")
    fun requireSafetyInterstitial(urlHash: String): Long

    @Query(value = OWNED_ACTIVE_LINK, delete = true)
    fun deleteOwnedActive(mapping: UrlMapping, now: Instant): Long

    @Query(OWNED_ACTIVE_LINK)
    @Update(pipeline = ["{'\$set': {'originalUrl': ?2, 'targetHost': ?3, " +
        "'safetyInterstitialRequired': {'\$cond': [{'\$eq': ['\$safetyInterstitialReason', 'abuse_reported']}, true, ?4]}, " +
        "'safetyInterstitialReason': {'\$cond': [{'\$eq': ['\$safetyInterstitialReason', 'abuse_reported']}, 'abuse_reported', ?5]}}}"])
    fun updateDestination(
        mapping: UrlMapping,
        now: Instant,
        originalUrl: String,
        targetHost: String?,
        requiresWarning: Boolean,
        warningReason: String?
    ): Long

    fun findByUrlHash(urlHash: String): Optional<UrlMapping>

    fun findAllByUserIdAndExpirationDateAfter(userId: String,
                                              now: Instant,
                                              pageable: Pageable): Page<UrlMapping>

    fun countByCreatorKeyAndCreatedAtAfter(creatorKey: String, createdAt: Instant): Long

    fun countByTargetHostAndCreatedAtAfter(targetHost: String, createdAt: Instant): Long
}
