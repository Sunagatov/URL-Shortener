import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { getVisiblePages } from '@/shared/lib/urlMappings';
import * as urlsApi from '@/shared/api/urlMappingsApi';
import UserUrlMappingsPage from '@/features/urls/routes/UserUrlMappingsPage';

vi.mock('@/shared/api/urlMappingsApi', () => ({
  getUserUrlsUpTo: vi.fn(),
  deleteUrl: vi.fn(),
}));

vi.mock('@/features/account/ui/layout/AccountSidebar', () => ({
  default: () => <aside>Side Panel</aside>,
}));

const mockGetUserUrls = vi.mocked(urlsApi.getUserUrlsUpTo);
const mockDeleteUrl = vi.mocked(urlsApi.deleteUrl);

const mapping = {
  urlHash: 'abc123',
  shortUrl: 'https://sho.rt/abc123',
  originalUrl: 'https://example.com/a-long-url',
  clickCount: 0,
  qrScanCount: 0,
  createdAt: '2024-01-01T00:00:00.000Z',
  expirationDate: '2024-02-01T00:00:00.000Z',
};

describe('getVisiblePages', () => {
  it('returns unique page windows near the start, middle, and end', () => {
    expect(getVisiblePages(0, 10)).toEqual([0, 1, 2, 3, 4]);
    expect(getVisiblePages(5, 10)).toEqual([3, 4, 5, 6, 7]);
    expect(getVisiblePages(9, 10)).toEqual([5, 6, 7, 8, 9]);
  });
});

describe('UserUrlMappings', () => {
  it('offers a retry instead of claiming that a failed load means no links', async () => {
    mockGetUserUrls
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce([mapping]);
    render(
      <MemoryRouter>
        <UserUrlMappingsPage />
      </MemoryRouter>
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Network Error');
    expect(screen.queryByText('No URLs yet')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTitle('Delete URL')).toBeInTheDocument();
  });

  it('removes successful bulk deletions and retries only failed mappings', async () => {
    mockGetUserUrls.mockResolvedValue([
      { ...mapping, urlHash: 'deleted', shortUrl: 'https://sho.rt/deleted' },
      { ...mapping, urlHash: 'retry', shortUrl: 'https://sho.rt/retry' },
    ]);
    mockDeleteUrl.mockImplementation(hash =>
      hash === 'deleted'
        ? Promise.resolve()
        : Promise.reject({
            response: { status: 503, data: { errorMessage: 'Temporary failure' } },
          })
    );
    render(
      <MemoryRouter>
        <UserUrlMappingsPage />
      </MemoryRouter>
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Select' }));
    await userEvent.click(screen.getByRole('button', { name: 'Select all' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete 2' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete 2' })
    );
    await waitFor(() => expect(screen.getByText('1 link')).toBeInTheDocument());
    expect(
      screen.queryByLabelText('Open short URL https://sho.rt/deleted')
    ).not.toBeInTheDocument();
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    mockDeleteUrl.mockResolvedValue(undefined);
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete 1' })
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(mockDeleteUrl.mock.calls.filter(([hash]) => hash === 'deleted')).toHaveLength(1);
    expect(mockDeleteUrl.mock.calls.filter(([hash]) => hash === 'retry')).toHaveLength(2);
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders expiration dates from expirationDate', async () => {
    mockGetUserUrls.mockResolvedValue([mapping]);

    render(
      <MemoryRouter>
        <UserUrlMappingsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Feb 1, 2024/i)).toBeInTheDocument();
  });

  it('shows click counts and an inline open-short-url action in the card header', async () => {
    mockGetUserUrls.mockResolvedValue([{ ...mapping, clickCount: 12 }]);

    render(
      <MemoryRouter>
        <UserUrlMappingsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('12 clicks')).toBeInTheDocument();
    expect(screen.getByLabelText('Open short URL https://sho.rt/abc123')).toHaveAttribute(
      'href',
      'https://sho.rt/abc123'
    );
  });

  it('backs up one client page after deleting the only item on the last page', async () => {
    mockGetUserUrls.mockResolvedValue(
      Array.from({ length: 7 }, (_, index) => ({
        ...mapping,
        urlHash: `hash-${index}`,
        shortUrl: `https://sho.rt/hash-${index}`,
      }))
    );
    mockDeleteUrl.mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <UserUrlMappingsPage />
      </MemoryRouter>
    );

    await userEvent.click(await screen.findByRole('button', { name: '2' }));
    expect(screen.getByText('7–7')).toBeInTheDocument();

    await userEvent.click(screen.getByTitle('Delete URL'));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' })
    );

    await waitFor(() => expect(mockDeleteUrl).toHaveBeenCalledWith('hash-6'));
    expect(screen.queryByRole('button', { name: '2' })).not.toBeInTheDocument();
  });

  it('shows the backend access-denied message when deletion is forbidden', async () => {
    mockGetUserUrls.mockResolvedValue([mapping]);
    mockDeleteUrl.mockRejectedValue({
      response: {
        status: 403,
        data: {
          errorMessage: 'You are not allowed to delete this URL mapping',
        },
      },
    });

    render(
      <MemoryRouter>
        <UserUrlMappingsPage />
      </MemoryRouter>
    );

    await userEvent.click(await screen.findByTitle('Delete URL'));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' })
    );

    expect(
      await screen.findByText('You are not allowed to delete this URL mapping')
    ).toBeInTheDocument();
  });

  it('opens a confirm modal before deleting a URL from the list', async () => {
    mockGetUserUrls.mockResolvedValue([mapping]);

    render(
      <MemoryRouter>
        <UserUrlMappingsPage />
      </MemoryRouter>
    );

    await userEvent.click(await screen.findByTitle('Delete URL'));

    expect(screen.getByText('Delete URL?')).toBeInTheDocument();
    expect(mockDeleteUrl).not.toHaveBeenCalled();
  });

  it('clears hidden selections after moving to a different page', async () => {
    mockGetUserUrls.mockResolvedValue([
      ...Array.from({ length: 6 }, (_, index) => ({
        ...mapping,
        urlHash: `hash-${index}`,
        shortUrl: `https://sho.rt/hash-${index}`,
      })),
      { ...mapping, urlHash: 'xyz789', shortUrl: 'https://sho.rt/xyz789' },
    ]);

    render(
      <MemoryRouter>
        <UserUrlMappingsPage />
      </MemoryRouter>
    );

    const [domainLabel] = await screen.findAllByText('example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Select' }));
    await userEvent.click(domainLabel);

    expect(screen.getByText('1 selected')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '2' }));

    expect(screen.getByText('7–7')).toBeInTheDocument();
    expect(screen.getByText('Select URLs')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });
});

it('keeps saved destinations private and excludes disabled links from actions and selection', async () => {
  mockGetUserUrls.mockResolvedValue([
    mapping,
    { ...mapping, disabled: true, urlHash: 'blocked', shortUrl: 'https://sho.rt/blocked' },
  ]);
  const { container } = render(
    <MemoryRouter>
      <UserUrlMappingsPage />
    </MemoryRouter>
  );
  expect(await screen.findByText('2 links')).toBeVisible();
  expect(container.querySelector('img[src*="example.com"]')).toBeNull();
  expect(screen.getByText('Disabled')).toBeVisible();
  expect(screen.getAllByLabelText('Delete URL')).toHaveLength(1);
  expect(container.querySelector('a[href="https://sho.rt/blocked"]')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Select' }));
  await userEvent.click(screen.getByRole('button', { name: 'Select all' }));
  expect(screen.getByText('1 selected')).toBeVisible();
});
