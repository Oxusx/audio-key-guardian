import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import KeyGeneratorWithMerch from './KeyGeneratorWithMerch';

const mocks = vi.hoisted(() => ({ insert: vi.fn(), toast: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({
    insert: mocks.insert,
    select: () => ({ eq: () => ({ order: async () => ({ data: [], error: null }) }) }),
  }) },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.insert.mockResolvedValue({ error: null });
});
afterEach(cleanup);

it('allows an artist to generate a named key without any uploaded tracks', async () => {
  render(<KeyGeneratorWithMerch userId="owner" artistProfileId="profile" />);
  expect(screen.getByRole('button', { name: 'Generate Key' })).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'ONE FOR ALL' } });
  const started = Date.now();
  fireEvent.click(screen.getByRole('button', { name: 'Generate Key' }));
  await waitFor(() => expect(mocks.insert).toHaveBeenCalledTimes(1));
  const row = mocks.insert.mock.calls[0][0];
  expect(row).toMatchObject({ key_code: 'ONE FOR ALL', access_type: '24h', created_by: 'owner', artist_profile_id: 'profile' });
  expect(Date.parse(row.expires_at) - started).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000);
  expect(Date.parse(row.expires_at) - started).toBeLessThan(24 * 60 * 60 * 1000 + 1000);
  await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: 'Key generated', description: 'ONE FOR ALL' }));
});

it('does not replace a taken custom key with random letters', async () => {
  mocks.insert.mockResolvedValue({ error: { code: '23505' } });
  render(<KeyGeneratorWithMerch userId="owner" artistProfileId="profile" />);
  fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'ONE FOR ALL' } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate Key' }));
  await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Duplicate' })));
  expect(mocks.insert).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Generate Key' })).toBeEnabled();
});

it('blocks repeat clicks only while a key is being saved', async () => {
  let finish: (result: { error: null }) => void;
  mocks.insert.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(<KeyGeneratorWithMerch userId="owner" artistProfileId="profile" />);
  fireEvent.click(screen.getByRole('button', { name: 'Generate Key' }));
  expect(screen.getByRole('button', { name: 'Generating…' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Generating…' }));
  expect(mocks.insert).toHaveBeenCalledTimes(1);
  finish!({ error: null });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Generate Key' })).toBeEnabled());
});