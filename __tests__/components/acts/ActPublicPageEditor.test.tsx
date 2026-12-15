import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ActPublicPageEditor from '@/components/acts/ActPublicPageEditor';
import { createActPublicPageAction, getActPublicPageAction, saveActPublicPageProfileAction, setActPublicPageVisibilityAction } from '@/lib/api/actPublicPagesAction';
jest.mock('@/lib/api/actPublicPagesAction', () => ({ createActPublicPageAction: jest.fn(), getActPublicPageAction: jest.fn(), saveActPublicPageProfileAction: jest.fn(), setActPublicPageVisibilityAction: jest.fn() }));
const page = { act_id: 'a', slug: 'band', is_public: false, headline: 'Saved', body: 'Saved body' };
beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(window, 'confirm').mockReturnValue(false);
  jest.spyOn(window, 'alert').mockImplementation(() => {});
  jest.spyOn(window, 'prompt').mockReturnValue(null);
  jest.mocked(getActPublicPageAction).mockResolvedValue({ ok: true, page });
  jest.mocked(createActPublicPageAction).mockResolvedValue({ ok: true, page });
  jest.mocked(setActPublicPageVisibilityAction).mockResolvedValue({ ok: true, page: { ...page, is_public: true } });
  jest.mocked(saveActPublicPageProfileAction).mockResolvedValue({ ok: true, page });
});
afterEach(() => {
  expect(window.confirm).not.toHaveBeenCalled();
  expect(window.alert).not.toHaveBeenCalled();
  expect(window.prompt).not.toHaveBeenCalled();
  jest.restoreAllMocks();
});
async function open() {
  render(<ActPublicPageEditor actId="a" />);
  await screen.findByText('公開URL');
}
function edit() {
  fireEvent.change(screen.getByLabelText('見出し（任意）'), { target: { value: 'Draft' } });
  fireEvent.change(screen.getByLabelText('本文（任意）'), { target: { value: 'Draft body' } });
}
function expectDraft() {
  expect(screen.getByLabelText('見出し（任意）')).toHaveValue('Draft');
  expect(screen.getByLabelText('本文（任意）')).toHaveValue('Draft body');
}
it('shows private status, URL and copy without an open link or checkbox or duplicate heading', async () => {
  await open();
  expect(screen.getByText('非公開')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '公開する' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'コピー' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: '開く' })).not.toBeInTheDocument();
  expect(screen.getByText('公開すると、このURLで見られるようになります。')).toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(screen.queryByText('公開ページ', { exact: true })).not.toBeInTheDocument();
});
it('shows public status and can make the page private', async () => {
  jest.mocked(getActPublicPageAction).mockResolvedValue({ ok: true, page: { ...page, is_public: true } });
  jest.mocked(setActPublicPageVisibilityAction).mockResolvedValue({ ok: true, page });
  await open();
  expect(screen.getByText('公開中')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '開く' })).toHaveAttribute('target', '_blank');
  fireEvent.click(screen.getByRole('button', { name: '非公開に戻す' }));
  expect(await screen.findByText('非公開に戻しました。')).toHaveAttribute('role', 'status');
  expect(setActPublicPageVisibilityAction).toHaveBeenCalledWith({ actId: 'a', isPublic: false });
  expect(screen.queryByRole('link', { name: '開く' })).not.toBeInTheDocument();
});
it('keeps saved status until success, submits once, and preserves unsaved inputs', async () => {
  let finish!: (value: Awaited<ReturnType<typeof setActPublicPageVisibilityAction>>) => void;
  jest.mocked(setActPublicPageVisibilityAction).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  await open();
  edit();
  fireEvent.click(screen.getByRole('button', { name: '公開する' }));
  expect(screen.getByText('非公開')).toBeInTheDocument();
  const pending = screen.getByRole('button', { name: '公開中にしています…' });
  expect(pending).toBeDisabled();
  fireEvent.click(pending);
  expect(setActPublicPageVisibilityAction).toHaveBeenCalledTimes(1);
  expect(setActPublicPageVisibilityAction).toHaveBeenCalledWith({ actId: 'a', isPublic: true });
  expectDraft();
  await act(async () => finish({ ok: true, page: { ...page, is_public: true } }));
  expect(screen.getByText('公開中')).toBeInTheDocument();
  expect(screen.getByText('公開しました。')).toHaveAttribute('role', 'status');
  expectDraft();
  expect(saveActPublicPageProfileAction).not.toHaveBeenCalled();
});
it.each([false, true])('keeps private status and draft on failure (transport: %s)', async transport => {
  if (transport) jest.mocked(setActPublicPageVisibilityAction).mockRejectedValue(new Error('network'));
  else jest.mocked(setActPublicPageVisibilityAction).mockResolvedValue({ ok: false, error: '変更できません' });
  await open();
  edit();
  fireEvent.click(screen.getByRole('button', { name: '公開する' }));
  expect(await screen.findByRole('alert')).toHaveClass('text-red-700');
  expect(screen.getByText('非公開')).toBeInTheDocument();
  expectDraft();
  expect(saveActPublicPageProfileAction).not.toHaveBeenCalled();
});
it('saves only headline/body and keeps edits made during the request', async () => {
  let finish!: (value: Awaited<ReturnType<typeof saveActPublicPageProfileAction>>) => void;
  jest.mocked(saveActPublicPageProfileAction).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  await open();
  edit();
  fireEvent.click(screen.getByRole('button', { name: 'プロフィールを保存' }));
  expect(saveActPublicPageProfileAction).toHaveBeenCalledWith({ actId: 'a', headline: 'Draft', body: 'Draft body' });
  fireEvent.change(screen.getByLabelText('本文（任意）'), { target: { value: 'More edits' } });
  await act(async () => finish({ ok: true, page }));
  expect(screen.getByText('プロフィールを保存しました。')).toHaveAttribute('role', 'status');
  expect(screen.getByLabelText('本文（任意）')).toHaveValue('More edits');
  expect(setActPublicPageVisibilityAction).not.toHaveBeenCalled();
});
it('shows profile save errors inline', async () => {
  jest.mocked(saveActPublicPageProfileAction).mockResolvedValue({ ok: false, error: '保存できません' });
  await open();
  edit();
  fireEvent.click(screen.getByRole('button', { name: 'プロフィールを保存' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('保存できません');
  expectDraft();
});
it('validates creation, shows duplicate errors, and then creates privately', async () => {
  jest.mocked(getActPublicPageAction).mockResolvedValue({ ok: true, page: null });
  render(<ActPublicPageEditor actId="a" />);
  const input = await screen.findByLabelText('URLの末尾');
  const create = screen.getByRole('button', { name: '公開ページを作る' });
  fireEvent.change(input, { target: { value: '_bad' } });
  fireEvent.click(create);
  expect(screen.getByRole('alert')).toHaveTextContent('先頭は英数字');
  expect(createActPublicPageAction).not.toHaveBeenCalled();
  jest.mocked(createActPublicPageAction).mockResolvedValueOnce({ ok: false, error: 'このURLの末尾は既に使われています。' });
  fireEvent.change(input, { target: { value: ' Band ' } });
  fireEvent.click(create);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('このURLの末尾は既に使われています。'));
  fireEvent.click(create);
  expect(await screen.findByText('公開ページを作成しました。まだ非公開です。')).toHaveAttribute('role', 'status');
  expect(createActPublicPageAction).toHaveBeenLastCalledWith({ actId: 'a', slug: 'band' });
  expect(screen.getByText('非公開')).toBeInTheDocument();
});
it.each([false, true])('shows clipboard feedback inline (failure: %s)', async failure => {
  const writeText = failure ? jest.fn().mockRejectedValue(new Error('denied')) : jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  await open();
  fireEvent.click(screen.getByRole('button', { name: 'コピー' }));
  expect(await screen.findByRole(failure ? 'alert' : 'status')).toHaveTextContent(failure ? 'コピーできませんでした。URLを長押ししてコピーしてください。' : 'コピーしました。');
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/bands/band'));
});
it('does not treat a load failure as an uncreated page and supports retry', async () => {
  jest.mocked(getActPublicPageAction).mockResolvedValueOnce({ ok: false, error: '取得できません' });
  render(<ActPublicPageEditor actId="a" />);
  expect(await screen.findByRole('alert')).toHaveTextContent('取得できません');
  expect(screen.queryByRole('button', { name: '公開ページを作る' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '再読込' }));
  expect(await screen.findByText('非公開')).toBeInTheDocument();
});
it('reloads saved inputs on reset', async () => {
  await open();
  edit();
  fireEvent.click(screen.getByRole('button', { name: '入力を元に戻す' }));
  expect(await screen.findByLabelText('見出し（任意）')).toHaveValue('Saved');
  expect(screen.getByLabelText('本文（任意）')).toHaveValue('Saved body');
});
