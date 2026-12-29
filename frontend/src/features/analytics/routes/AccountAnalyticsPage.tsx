import React from 'react';
import { AccountPageHeader, AccountPageLayout } from '@/app/layout/AccountPageLayout';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { useAnalytics } from '@/features/analytics/model/useAnalytics';
import { AnalyticsControls, AnalyticsResults } from '@/features/analytics/ui/AnalyticsReport';

const AccountAnalyticsPage: React.FC = () => {
  usePageTitle('Analytics');
  const analytics = useAnalytics();

  return (
    <AccountPageLayout contentClassName="mx-auto max-w-5xl">
      <AccountPageHeader
        title="Analytics"
        description="Traffic insights across all your links"
        actions={<AnalyticsControls analytics={analytics} />}
      />

      <p className="mb-4 -mt-4 text-[10px] text-[color:var(--text-muted)]">
        Bot traffic excluded from analytics
      </p>

      <AnalyticsResults analytics={analytics} />
    </AccountPageLayout>
  );
};

export default AccountAnalyticsPage;
