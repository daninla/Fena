import { useEffect, useState } from 'react';

/**
 * Information only: it runs on the customer's clock. Whether payment is still
 * allowed is decided by the server.
 */
export function PaymentDeadline({ expiresAt }: { expiresAt: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.ceil((Date.parse(expiresAt) - now) / 1_000);
  if (seconds <= 0) return (
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
        The time to pay is over. Updating the order…
      </p>
    );

  const minutes = Math.floor(seconds / 60);
  return (
    <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 tabular-nums">
      {minutes}:{String(seconds % 60).padStart(2, '0')} left to pay
    </p>
  );
}
