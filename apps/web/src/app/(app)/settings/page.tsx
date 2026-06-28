import { Settings } from 'lucide-react';
import { ComingSoon } from '@/components/coming-soon';

export default function SettingsPage() {
  return (
    <ComingSoon
      title="Settings"
      description="Connect AI providers and choose your model."
      icon={Settings}
      note="Provider API keys and model selection land in a later phase."
    />
  );
}
