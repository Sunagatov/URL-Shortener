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

// Moderation also applies to anonymous links. A delayed action must not
// affect a new use of the alias, even if the destination is identical.
private const val LINK_IDENTITY =
    "'_id': ?#{[0].urlHash}, 'createdAt': ?#{[0].createdAt}, 'userId': ?#{[0].userId}"

interface UrlRepository : MongoRepository<UrlMapping, String> {

    @Query("{$LINK_IDENTITY}")
    @Update("{'\$set': {'disabled': true, 'disabledReason': ?1, 'disabledAt': ?2}}")
    fun disable(mapping: UrlMapping, reason: String, disabledAt: Instant): Long

    @Query("{$LINK_IDENTITY, 'originalUrl': ?#{[0].originalUrl}, 'disabled': {'\$ne': true}}")
    @Update("{'\$set': {'disabled': true, 'disabledReason': 'destination_failed_redirect_validation', 'disabledAt': ?1}}")
    fun disableInvalidDestination(mapping: UrlMapping, disabledAt: Instant): Long

    @Query("{$LINK_IDENTITY, 'disabled': {'\$ne': true}}")
    @Update("{'\$set': {'safetyInterstitialRequired': true, 'safetyInterstitialReason': 'abuse_reported'}}")
    fun requireSafetyInterstitial(mapping: UrlMapping): Long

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
