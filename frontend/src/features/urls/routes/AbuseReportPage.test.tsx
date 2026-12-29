import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { reportAbuse } from '@/features/urls/api/urlsApi';
import AbuseReportPage from './AbuseReportPage';

vi.mock('@/features/urls/api/urlsApi', () => ({ reportAbuse: vi.fn() }));

it('identifies invalid input and keeps a pending report intact until the server accepts it', async () => {
  type Reply = Awaited<ReturnType<typeof reportAbuse>>;
  let accept!: (value: Reply) => void;
  vi.mocked(reportAbuse).mockReturnValueOnce(
    new Promise<Reply>(resolve => {
      accept = resolve;
    })
  );
  const user = userEvent.setup();
  render(<AbuseReportPage />);
  const link = screen.getByLabelText('Short URL or code');
  const reason = screen.getByLabelText('Reason');
  const submit = screen.getByRole('button', { name: 'Submit report' });

  await user.click(submit);
  expect(await screen.findByRole('alert')).toHaveTextContent('Enter a short URL or code');
  expect(link).toHaveAccessibleDescription('Enter a short URL or code');
  expect(reportAbuse).not.toHaveBeenCalled();

  fireEvent.change(link, { target: { value: ' abc12345 ' } });
  fireEvent.change(reason, { target: { value: 'spam' } });
  await user.click(submit);
  expect(reportAbuse).toHaveBeenCalledWith({ shortUrlOrHash: 'abc12345', reason: 'spam' });
  expect(submit).toBeDisabled();
  expect(reason).toHaveAttribute('readonly');
  accept({ reportId: 'test', urlHash: 'abc12345' });
  expect(await screen.findByText('Report received for abc12345.')).toBeVisible();
  fireEvent.change(link, { target: { value: 'other' } });
  expect(screen.queryByText('Report received for abc12345.')).not.toBeInTheDocument();
});
