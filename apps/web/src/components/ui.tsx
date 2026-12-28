import type { ButtonHTMLAttributes } from 'react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary';
};

export function Button({ variant = 'primary', ...props }: ButtonProps) {
  return <button type="button" className={`btn btn-${variant}`} {...props} />;
}

export function ErrorMessage({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div role="alert" className="my-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <p>{error.message}</p>
      {onRetry && (
        <button type="button" className="mt-1 underline" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
