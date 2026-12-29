package com.zufar.urlshortener.analytics.service

import com.zufar.urlshortener.analytics.dto.*
import com.zufar.urlshortener.analytics.entity.EventType
import com.zufar.urlshortener.urls.entity.UrlMapping
import org.springframework.data.mongodb.core.query.Criteria
import org.springframework.stereotype.Service
import java.time.Duration
import java.time.Instant

@Service
class UrlAnalyticsQueryService(
    private val aggregationService: AnalyticsAggregationService
) {

    fun summary(mapping: UrlMapping, from: Instant, to: Instant, timezone: String, includeBots: Boolean, eventType: EventType?): AnalyticsSummaryResponse {
        val rangeDuration = Duration.between(from, to)
        val previousFrom = from.minus(rangeDuration)
        val previousTo = from

        val clicksInRange = aggregationService.countEvents(mapping.visitCriteria(from, to, includeBots, eventType))
        val previousPeriodClicks = aggregationService.countEvents(mapping.visitCriteria(previousFrom, previousTo, includeBots, eventType))
        val totalClicks = aggregationService.countEvents(mapping.visitCriteria(mapping.createdAt, null, includeBots, eventType))
        val uniqueVisitors = aggregationService.estimateUniqueVisitors(mapping.visitCriteria(from, to, includeBots, eventType))

        return AnalyticsSummaryResponse(
            urlHash = mapping.urlHash,
            selectedRange = AnalyticsDateRange(from, to, timezone),
            metrics = aggregationService.buildMetrics(totalClicks, clicksInRange, previousPeriodClicks, uniqueVisitors),
            filters = AnalyticsFilters(eventType = eventType?.name, includeBots = includeBots)
        )
    }

    fun timeseries(mapping: UrlMapping, from: Instant, to: Instant, timezone: String, includeBots: Boolean, eventType: EventType?): AnalyticsTimeseriesResponse {
        val bucket = aggregationService.selectBucket(from, to)
        val points = aggregationService.aggregateTimeseries(mapping.visitCriteria(from, to, includeBots, eventType), bucket, timezone)
        return AnalyticsTimeseriesResponse(urlHash = mapping.urlHash, bucket = bucket, points = points)
    }

    fun breakdown(mapping: UrlMapping, from: Instant, to: Instant, dimension: String, includeBots: Boolean, limit: Int, eventType: EventType?): AnalyticsBreakdownResponse {
        val field = aggregationService.dimensionToField(dimension)
        val items = aggregationService.aggregateBreakdown(mapping.visitCriteria(from, to, includeBots, eventType), field, limit)
        return AnalyticsBreakdownResponse(dimension = dimension, items = items)
    }
}

// An alias can be reused while earlier visits are still retained. Bind each report
// to the authorized owner and the lifetime of this particular mapping.
internal fun UrlMapping.visitCriteria(from: Instant, to: Instant?, includeBots: Boolean, eventType: EventType?): Criteria {
    val criteria = Criteria.where("urlHash").`is`(urlHash)
        .and("userId").`is`(requireNotNull(userId))
        .and("occurredAt").gte(maxOf(createdAt, from))
    if (to != null) criteria.lt(to)
    if (!includeBots) criteria.and("isBot").`is`(false)
    if (eventType != null) criteria.and("eventType").`is`(eventType)
    return criteria
}
