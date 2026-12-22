import { useEffect, useRef, useState } from 'react';
import { Gamepad2, Sparkles, X } from 'lucide-react';
import { useActiveFestival } from '@/hooks/useActiveFestival';
import { localDateKey, type ActiveFestival } from '@/lib/festivals';
import FestiveHub from './FestiveHub';
import { FestiveBackdrop, festiveButtonClass } from './decor';
import { FESTIVE_SKINS } from './skins';
import { useFestiveSky } from './sky';

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

const timeLeftUntil = (target: Date): TimeLeft => {
  const diff = Math.max(0, target.getTime() - new Date().getTime());
  return {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff / 3_600_000) % 24),
    minutes: Math.floor((diff / 60_000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
};

const TimeUnit = ({ val, label }: { val: number; label: string }) => (
  <div className="flex flex-col items-center">
    <div className="flex size-10 items-center justify-center rounded-lg border border-white/10 bg-black/25 shadow-inner md:size-12">
      <span className="font-mono text-lg font-bold text-festive-ink md:text-xl">{String(val).padStart(2, '0')}</span>
    </div>
    <span className="mt-1 text-[9px] font-bold tracking-widest text-festive-accent/70 md:text-[10px]">{label}</span>
  </div>
);

function FestiveBannerContent({ active, username }: { active: ActiveFestival; username: string }) {
  const { festival, anchorDate } = active;
  const { banner } = festival;
  const { sky, Garland, Emblem, BadgeIcon } = FESTIVE_SKINS[festival.key];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [year, month, day] = anchorDate.split('-').map(Number);
  const target = new Date(year, month - 1, day);
  const targetMs = target.getTime();
  const isUpcoming = localDateKey() < anchorDate;
  const wishes = [banner.greeting(username), ...festival.greetings];

  // Not persisted on purpose: the banner returns on every app open or refresh.
  const [dismissed, setDismissed] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [wishIndex, setWishIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(() => timeLeftUntil(target));

  useFestiveSky(canvasRef, sky);

  useEffect(() => {
    if (!isUpcoming) return;
    const timer = setInterval(() => setTimeLeft(timeLeftUntil(new Date(targetMs))), 1000);
    return () => clearInterval(timer);
  }, [isUpcoming, targetMs]);

  useEffect(() => {
    const timer = setInterval(() => setWishIndex((i) => (i + 1) % wishes.length), 8000);
    return () => clearInterval(timer);
  }, [wishes.length]);

  if (dismissed) return null;

  const dismiss = () => setDismissed(true);

  const playButton = (
    <button
      type="button"
      onClick={() => setHubOpen(true)}
      className={`${festiveButtonClass} w-full`}
    >
      <Gamepad2 className="size-4" aria-hidden="true" />
      {banner.cta}
    </button>
  );

  return (
    <div
      data-festive-theme={festival.theme}
      className="group relative mb-0 w-full overflow-hidden rounded-none border-y border-white/10 shadow-2xl sm:rounded-xl sm:border"
    >
      <FestiveBackdrop />

      <Garland />
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-[1] size-full" />

      <div className="relative z-10 flex flex-col items-center justify-between gap-6 px-6 pb-5 pt-8 backdrop-blur-[1px] md:flex-row">
        <div className="flex-1 space-y-3 text-center md:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-festive-primary/40 bg-festive-primary/10 px-3 py-1 shadow-lg shadow-black/20 backdrop-blur-md">
            <BadgeIcon className="size-3.5 animate-pulse text-festive-accent motion-reduce:animate-none" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-widest text-festive-ink">
              {isUpcoming ? 'Countdown' : banner.tagline}
            </span>
          </div>

          <div>
            <h2 className="text-3xl font-black leading-none tracking-tight drop-shadow-sm md:text-4xl">
              <span className="bg-gradient-to-r from-festive-highlight via-festive-accent to-festive-pop bg-clip-text text-transparent">
                {isUpcoming ? banner.name : banner.title}
              </span>
              <span className="ml-2 font-serif italic text-festive-primary">{year}</span>
            </h2>

            <div className="mt-2 flex min-h-[3.5rem] items-center justify-center md:min-h-[1.75rem] md:justify-start">
              <p
                key={wishIndex}
                aria-live="off"
                className="mx-auto max-w-[90%] animate-fade-in text-sm font-medium leading-snug text-festive-ink/90 md:mx-0 md:max-w-none md:text-base md:leading-normal"
              >
                {wishes[wishIndex]}
              </p>
            </div>
          </div>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-3 sm:w-auto">
          {isUpcoming ? (
            <div className="grid grid-cols-4 gap-2 rounded-xl border border-white/10 bg-white/5 p-3 shadow-xl backdrop-blur-md md:gap-4">
              <TimeUnit val={timeLeft.days} label="DAYS" />
              <TimeUnit val={timeLeft.hours} label="HRS" />
              <TimeUnit val={timeLeft.minutes} label="MIN" />
              <TimeUnit val={timeLeft.seconds} label="SEC" />
            </div>
          ) : (
            <div className="flex items-center gap-4 rounded-xl border border-festive-primary/30 bg-gradient-to-br from-festive-primary/15 via-white/5 to-festive-deep/15 px-6 py-4 shadow-[0_0_15px_color-mix(in_srgb,var(--festive-primary)_15%,transparent)] backdrop-blur-md transition-all group-hover:shadow-[0_0_25px_color-mix(in_srgb,var(--festive-primary)_25%,transparent)]">
              <Emblem />
              <div className="text-left">
                <div className="text-xs font-bold uppercase tracking-widest text-festive-ink/90">
                  {banner.name} {year}
                </div>
                <div className="flex items-center gap-1.5 text-lg font-bold text-white">
                  {banner.salutation}, {username}!
                  <Sparkles className="size-4 text-festive-accent" aria-hidden="true" />
                </div>
              </div>
            </div>
          )}
          {playButton}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 z-[2] h-1 bg-gradient-to-r from-festive-primary via-festive-gold to-festive-deep" />

      <button
        type="button"
        aria-label="Dismiss"
        onClick={dismiss}
        className="absolute right-3 top-7 z-20 rounded-full p-1.5 text-festive-ink/70 hover:text-festive-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-festive-accent"
      >
        <X className="size-4" aria-hidden="true" />
      </button>

      <FestiveHub open={hubOpen} onOpenChange={setHubOpen} active={active} username={username} />
    </div>
  );
}

export default function FestiveBanner({ username }: { username: string }) {
  const active = useActiveFestival();
  if (!active) return null;
  return <FestiveBannerContent key={active.instanceId} active={active} username={username} />;
}
