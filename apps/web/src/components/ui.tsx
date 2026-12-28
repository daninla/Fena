import type { ButtonHTMLAttributes } from 'react';

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="rounded bg-slate-900 px-3 py-2 text-white disabled:bg-slate-300"
      {...props}
    />
  );
}

export function ErrorMessage({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="my-3 rounded border border-red-300 bg-red-50 p-3 text-red-800">
      <p>{error.message}</p>
      {onRetry && (
        <button type="button" className="mt-1 underline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
