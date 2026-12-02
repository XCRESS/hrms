import { lazy } from 'react';
import { getCurrentRole } from '@/lib/session';

const HrSettingsPage = lazy(() => import('../hr/SettingsPage'));
const EmployeeSettingsPage = lazy(() => import('../employee/EmployeeSettingsPage'));

/** One /settings URL for every role. HR's page queries admin-only endpoints, so employees must never mount it. */
export default function SettingsRoute() {
  const role = getCurrentRole();
  return role === 'admin' || role === 'hr' ? <HrSettingsPage /> : <EmployeeSettingsPage />;
}
