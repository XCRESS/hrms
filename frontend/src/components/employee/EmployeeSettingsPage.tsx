import { useState } from 'react';
import { MonitorSmartphone, Palette } from 'lucide-react';
import SettingsLayout, { type SettingsNavItem } from '../hr/settings/SettingsLayout';
import AppearanceSettings from '../hr/settings/AppearanceSettings';
import ConnectedDevicesSettings from '../hr/settings/ConnectedDevicesSettings';

const EMPLOYEE_SECTIONS: SettingsNavItem[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'devices', label: 'Devices', icon: MonitorSmartphone },
];

const EmployeeSettingsPage = () => {
  const [activeSection, setActiveSection] = useState('appearance');

  return (
    <SettingsLayout sections={EMPLOYEE_SECTIONS} activeSection={activeSection} onSectionChange={setActiveSection}>
      {activeSection === 'devices' ? <ConnectedDevicesSettings /> : <AppearanceSettings />}
    </SettingsLayout>
  );
};

export default EmployeeSettingsPage;
