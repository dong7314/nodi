export function WorkspaceCacheFailure({ message }: { message: string }) {
  return (
    <main className="page-sync-conflict" role="alert">
      <strong>작업 공간을 안전하게 전환하지 못했어요</strong>
      <p>{message}</p>
      <button type="button" onClick={() => window.location.reload()}>
        다시 시도
      </button>
    </main>
  );
}
