import { BarChart3 } from 'lucide-react';
import { ComingSoon } from '@/components/coming-soon';

export default function UsagePage() {
  return (
    <ComingSoon
      title="Usage"
      description="Token and request usage across your conversations."
      icon={BarChart3}
      note="Usage tracking lands in a later phase."
    />
  );
}
