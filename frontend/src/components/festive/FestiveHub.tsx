import { useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ActiveFestival } from '@/lib/festivals';
import type { FestiveGameKey } from '@/types';
import BlockParty from './BlockParty';
import MithaiMatch from './MithaiMatch';
import { FestiveBackdrop } from './decor';
import { FESTIVE_SKINS } from './skins';

const GAMES: Record<FestiveGameKey, { label: string; render: (instanceId: string) => ReactNode }> = {
  'mithai-match': { label: 'Mithai Match', render: (instanceId) => <MithaiMatch instanceId={instanceId} /> },
  'block-party': { label: 'Block Party', render: (instanceId) => <BlockParty instanceId={instanceId} /> },
};

const tabTriggerClass =
  'rounded-md px-4 text-festive-ink/60 hover:text-festive-ink data-[state=active]:bg-white/10 data-[state=active]:font-semibold data-[state=active]:text-festive-accent data-[state=active]:shadow-none';

function Greeting({ active, username }: { active: ActiveFestival; username: string }) {
  const { greetings, banner, key } = active.festival;
  const { Emblem } = FESTIVE_SKINS[key];
  const [index, setIndex] = useState(() => Math.floor(Math.random() * greetings.length));
  const another = () => {
    if (greetings.length < 2) return;
    const step = 1 + Math.floor(Math.random() * (greetings.length - 1));
    setIndex((i) => (i + step) % greetings.length);
  };

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-4 text-center">
      <Emblem className="size-16" />
      <figure className="max-w-md rounded-2xl border border-festive-primary/30 bg-white/5 p-6 shadow-[0_0_30px_-10px_color-mix(in_srgb,var(--festive-primary)_50%,transparent)] backdrop-blur-md">
        <blockquote key={index} className="animate-fade-in font-serif text-xl italic leading-relaxed text-festive-ink md:text-2xl">
          “{greetings[index]}”
        </blockquote>
        <figcaption className="mt-4 text-sm text-festive-accent">
          {banner.salutation}, {username}
        </figcaption>
      </figure>
      <button
        type="button"
        onClick={another}
        className="inline-flex items-center gap-2 rounded-lg border border-festive-primary/40 bg-festive-primary/10 px-4 py-2 text-sm font-semibold text-festive-ink transition-colors hover:bg-festive-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-festive-accent"
      >
        <RefreshCw className="size-4" aria-hidden="true" /> Read another one
      </button>
    </div>
  );
}

interface FestiveHubProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  active: ActiveFestival;
  username: string;
}

export default function FestiveHub({ open, onOpenChange, active, username }: FestiveHubProps) {
  const { festival, instanceId } = active;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-festive-theme={festival.theme}
        className="flex flex-col gap-3 overflow-hidden border-white/10 bg-festive-surface p-3 text-festive-ink max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none max-sm:border-0 sm:h-[min(90dvh,820px)] sm:max-w-4xl sm:rounded-2xl sm:p-5 [&>button:last-child]:z-20 [&>button:last-child]:text-festive-ink/70 [@media(max-height:500px)]:h-dvh! [@media(max-height:500px)]:max-w-none! [@media(max-height:500px)]:gap-2! [@media(max-height:500px)]:rounded-none! [@media(max-height:500px)]:border-0! [@media(max-height:500px)]:p-2!"
      >
        <FestiveBackdrop calm />

        <DialogHeader className="relative z-10 pr-8 text-left [@media(max-height:500px)]:sr-only">
          <DialogTitle className="text-xl font-bold tracking-tight text-festive-highlight">{festival.banner.title}</DialogTitle>
          <DialogDescription className="sr-only">Festive games and greetings</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue={festival.games[0] ?? 'greeting'} className="relative z-10 flex min-h-0 flex-1 flex-col">
          <TabsList className="self-start border border-white/10 bg-white/[0.03]">
            {festival.games.map((game) => (
              <TabsTrigger key={game} value={game} className={tabTriggerClass}>
                {GAMES[game].label}
              </TabsTrigger>
            ))}
            <TabsTrigger value="greeting" className={tabTriggerClass}>
              Greeting
            </TabsTrigger>
          </TabsList>

          {festival.games.map((game) => (
            // forceMount keeps a game in progress alive while the Greeting tab is open.
            <TabsContent key={game} value={game} forceMount className="min-h-0 flex-1 data-[state=inactive]:hidden">
              {GAMES[game].render(instanceId)}
            </TabsContent>
          ))}
          <TabsContent value="greeting" className="min-h-0 flex-1">
            <Greeting active={active} username={username} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
