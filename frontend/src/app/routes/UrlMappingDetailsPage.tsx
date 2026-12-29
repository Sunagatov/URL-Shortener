import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AccountPageLoadingState,
  AccountPageMessageState,
  AccountPageLayout,
} from '@/app/layout/AccountPageLayout';
import { routes } from '@/app/routes';
import { deleteUrl, getUrlDetails, updateUrl } from '@/features/urls/api/urlsApi';
import type { UrlMapping } from '@/features/urls/types/url';
import { getApiErrorMessage } from '@/shared/lib/apiErrors';
import { useClipboard } from '@/shared/lib/useClipboard';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { ConfirmModal, useToast } from '@/shared/ui';
import {
  UrlDetailsHeader,
  UrlInfoCard,
  UrlMetadataCard,
} from '@/features/urls/ui/details/UrlDetailsContent';
import { urlCopyMessages, urlDeleteMessages } from '@/features/urls/lib/urlMessages';
import { useAnalytics } from '@/features/analytics/model/useAnalytics';
import { AnalyticsControls, AnalyticsResults } from '@/features/analytics/ui/AnalyticsReport';

function LinkAnalytics({ urlHash }: { urlHash: string }) {
  const analytics = useAnalytics(urlHash);
  return (
    <div className="mt-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2
          className="text-lg font-bold tracking-tight text-[color:var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Analytics
        </h2>
        <AnalyticsControls analytics={analytics} />
      </div>
      <p className="mb-4 text-[10px] text-[color:var(--text-muted)]">
        Bot traffic excluded from analytics
      </p>
      <AnalyticsResults analytics={analytics} />
    </div>
  );
}

const UrlMappingDetailsPage: React.FC = () => {
  usePageTitle('URL Details');
  const { urlHash } = useParams<{ urlHash: string }>();
  return <UrlMappingDetails key={urlHash} urlHash={urlHash} />;
};

function UrlMappingDetails({ urlHash }: { urlHash: string | undefined }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [urlMapping, setUrlMapping] = useState<UrlMapping | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const { copiedValue, copyValue } = useClipboard();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const fetchUrlMapping = async () => {
      if (!urlHash) {
        const message = 'URL mapping id is missing.';
        setUrlMapping(null);
        setErrorMessage(message);
        toast.error(message);
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        const response = await getUrlDetails(urlHash, signal);
        if (signal.aborted) return;
        setUrlMapping(response);
        setErrorMessage(null);
      } catch (error: unknown) {
        if (signal.aborted) return;
        const message = getApiErrorMessage(error, 'Failed to fetch URL mapping details.');
        setUrlMapping(null);
        setErrorMessage(message);
        toast.error(message);
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    };

    void fetchUrlMapping();
    return () => controller.abort();
  }, [toast, urlHash]);

  const handleCopyUrl = async (url: string) => {
    const didCopy = await copyValue(url);

    if (!didCopy) {
      toast.error(urlCopyMessages.error);
      return;
    }

    toast.success(urlCopyMessages.success);
  };

  const handleToggleEdit = () => {
    if (!isEditing && urlMapping) {
      setEditValue(urlMapping.originalUrl);
      setEditError(null);
    }
    setIsEditing(value => !value);
  };

  const handleEditSave = async () => {
    if (!urlMapping || !editValue.trim()) return;
    setEditLoading(true);
    setEditError(null);
    try {
      const updated = await updateUrl(urlMapping.urlHash, editValue.trim());
      setUrlMapping(updated);
      setIsEditing(false);
      toast.success('URL updated successfully');
    } catch (error: unknown) {
      setEditError(getApiErrorMessage(error, 'Failed to update URL'));
    } finally {
      setEditLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!urlMapping) {
      return;
    }

    setIsDeleting(true);

    try {
      await deleteUrl(urlMapping.urlHash);
      setShowDeleteModal(false);
      navigate(routes.urlMappings);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, urlDeleteMessages.failedSingle));
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return <AccountPageLoadingState message="Loading URL details…" />;
  }

  if (!urlMapping) {
    return (
      <AccountPageMessageState
        title="URL Not Found"
        message="The requested URL mapping could not be found."
        detail={errorMessage}
      />
    );
  }

  return (
    <AccountPageLayout>
      <UrlDetailsHeader
        urlMapping={urlMapping}
        onBack={() => navigate(routes.urlMappings)}
        onDelete={() => setShowDeleteModal(true)}
        onEdit={handleToggleEdit}
        isEditing={isEditing}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <UrlInfoCard
          urlMapping={urlMapping}
          copiedValue={copiedValue}
          onCopy={handleCopyUrl}
          isEditing={isEditing}
          editValue={editValue}
          onEditChange={setEditValue}
          onEditSave={handleEditSave}
          editLoading={editLoading}
          editError={editError}
        />
        <UrlMetadataCard urlMapping={urlMapping} />
      </div>

      <LinkAnalytics urlHash={urlMapping.urlHash} />

      <ConfirmModal
        isOpen={showDeleteModal}
        title={urlDeleteMessages.confirmTitle}
        message={urlDeleteMessages.confirmMessage}
        confirmLabel="Delete"
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteModal(false)}
      />
    </AccountPageLayout>
  );
}

export default UrlMappingDetailsPage;
