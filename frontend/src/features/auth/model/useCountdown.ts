import { useEffect, useState } from 'react';

export function useCountdown(initialSeconds = 0) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const [deadline, setDeadline] = useState(() => Date.now() + initialSeconds * 1000);
  const active = seconds > 0;

  useEffect(() => {
    if (!active) return;

    // Background tabs may miss ticks. Measure elapsed time from the deadline.
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    const timer = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active, deadline]);

  function restart(duration: number) {
    setDeadline(Date.now() + duration * 1000);
    setSeconds(duration);
  }

  return [seconds, restart] as const;
}
