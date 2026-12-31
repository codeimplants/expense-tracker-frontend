import { KHATA_KINDS, type KhataKind } from '@app/contract';
import { useLocalSearchParams } from '@app/nav';
import { KhataForm } from '@/components/khata-form';

export default function NewKhata() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return <KhataForm back="/khata" {...(KHATA_KINDS.includes(kind as KhataKind) ? { kind: kind as KhataKind } : {})} />;
}
