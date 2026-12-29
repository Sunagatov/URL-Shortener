export {
  createUrl,
  deleteUrl,
  getUrlDetails,
  reportAbuse,
  updateUrl,
} from '@/shared/api/urlMappingsApi';

export type {
  AbuseReportRequest,
  AbuseReportResponse,
  CreateUrlRequest,
  PaginatedResponse,
  UrlMapping,
} from '@/shared/api/urlMappingsApi';
