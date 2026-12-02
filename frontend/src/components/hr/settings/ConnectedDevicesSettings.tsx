import { formatDistanceToNow, format } from 'date-fns';
import { Monitor, Smartphone, Tablet, HelpCircle, LogOut, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { QueryErrorState } from '@/components/ui/QueryErrorState';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { useSessions, useRevokeSession, useRevokeOtherSessions, type DeviceSession } from '@/hooks/queries';
import { errorMessage } from '@/lib/errorMessage';

const DEVICE_ICONS: Record<DeviceSession['deviceType'], LucideIcon> = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
  unknown: HelpCircle,
};

const lastActive = (session: DeviceSession): string =>
  session.current ? 'Active now' : `Active ${formatDistanceToNow(new Date(session.lastSeenAt), { addSuffix: true })}`;

const ConnectedDevicesSettings = () => {
  const { data: sessions = [], isPending, isError, error, refetch } = useSessions();
  const revokeSession = useRevokeSession();
  const revokeOthers = useRevokeOtherSessions();
  const confirm = useConfirm();
  const { toast } = useToast();

  const others = sessions.filter((s) => !s.current);

  const handleRevoke = async (session: DeviceSession) => {
    const ok = await confirm({
      title: 'Sign out this device?',
      description: `${session.browser} on ${session.os} will need to sign in again.`,
      confirmText: 'Sign out',
      destructive: true,
    });
    if (!ok) return;
    try {
      await revokeSession.mutateAsync(session.id);
      toast({ variant: 'success', title: 'Device signed out' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Could not sign out device', description: errorMessage(err) });
    }
  };

  const handleRevokeOthers = async () => {
    const ok = await confirm({
      title: 'Sign out all other devices?',
      description: 'Every device except this one will need to sign in again.',
      confirmText: 'Sign out all',
      destructive: true,
    });
    if (!ok) return;
    try {
      const revoked = await revokeOthers.mutateAsync();
      toast({
        variant: 'success',
        title: 'Signed out of other devices',
        description: revoked === 1 ? '1 device was signed out.' : `${revoked} devices were signed out.`,
      });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Could not sign out devices', description: errorMessage(err) });
    }
  };

  return (
    <section className="space-y-6" aria-labelledby="devices-heading">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="devices-heading" className="text-2xl font-semibold text-foreground mb-1">
            Connected devices
          </h2>
          <p className="text-sm text-muted-foreground">
            Devices signed in to your account. Sign out any you don&apos;t recognise.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={handleRevokeOthers}
          disabled={others.length === 0 || revokeOthers.isPending}
          className="shrink-0"
        >
          <LogOut className="h-4 w-4" aria-hidden />
          {revokeOthers.isPending ? 'Signing out…' : 'Sign out all other devices'}
        </Button>
      </div>

      {isError ? (
        <QueryErrorState error={error} title="Couldn't load your devices" onRetry={() => void refetch()} />
      ) : isPending ? (
        <ul className="space-y-3" aria-busy="true" aria-label="Loading devices">
          {[0, 1].map((i) => (
            <li key={i} className="h-20 rounded-lg border border-border bg-muted/40 animate-pulse" />
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {sessions.map((session) => {
            const Icon = DEVICE_ICONS[session.deviceType] ?? HelpCircle;
            const revoking = revokeSession.isPending && revokeSession.variables === session.id;
            return (
              <li key={session.id} className="flex items-center gap-4 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Icon className="h-5 w-5" aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">
                      {session.browser} on {session.os}
                    </span>
                    {session.current && <Badge variant="primary">This device</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {lastActive(session)}
                    {session.ip && <> · {session.ip}</>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Signed in {format(new Date(session.createdAt), 'd MMM yyyy, h:mm a')}
                  </p>
                </div>
                {!session.current && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRevoke(session)}
                    disabled={revoking}
                    className="shrink-0 text-destructive hover:text-destructive"
                    aria-label={`Sign out ${session.browser} on ${session.os}`}
                  >
                    {revoking ? 'Signing out…' : 'Sign out'}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default ConnectedDevicesSettings;
